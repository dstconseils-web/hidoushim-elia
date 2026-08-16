/* Tests d'intégration des fonctions de réservation.
   Lancement : npm test  (aucune dépendance en plus : node --test + le
   serveur Blobs local fourni par @netlify/blobs).

   Les tests s'exécutent dans l'ordre et partagent le même store, comme un
   vrai enchaînement : la prof ouvre son planning, un élève réserve, annule… */

import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { BlobsServer } from "@netlify/blobs/server";

const PORT = 8971;
const MOT_DE_PASSE = "mot-de-passe-de-test";
const BASE = "http://localhost/";

let serveur;
let dossier;
let availability;
let book;
let booking;
let admin;

before(async () => {
  dossier = mkdtempSync(join(tmpdir(), "blobs-rdv-"));
  serveur = new BlobsServer({ directory: dossier, token: "jeton-test", port: PORT });
  await serveur.start();

  // Ce que Netlify injecte en production pour que getStore() trouve le store.
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(
    JSON.stringify({
      edgeURL: `http://localhost:${PORT}`,
      uncachedEdgeURL: `http://localhost:${PORT}`,
      token: "jeton-test",
      siteID: "site-test",
      primaryRegion: "us-east-1",
    })
  ).toString("base64");
  process.env.ADMIN_PASSWORD = MOT_DE_PASSE;

  ({ default: availability } = await import("../netlify/functions/availability.mjs"));
  ({ default: book } = await import("../netlify/functions/book.mjs"));
  ({ default: booking } = await import("../netlify/functions/booking.mjs"));
  ({ default: admin } = await import("../netlify/functions/admin.mjs"));
});

after(async () => {
  await serveur.stop();
  rmSync(dossier, { recursive: true, force: true });
});

/* ── Petits utilitaires d'appel ────────────────────────────── */

const lire = async (promesse) => {
  const reponse = await promesse;
  return [reponse.status, await reponse.json()];
};

const appelerAdmin = (corps, cle = MOT_DE_PASSE) =>
  admin(
    new Request(`${BASE}api/admin`, {
      method: "POST",
      headers: { "x-admin-key": cle },
      body: JSON.stringify(corps),
    })
  );

const calendrier = () => lire(availability(new Request(`${BASE}api/availability?jours=7`)));

const reserver = (corps) =>
  book(new Request(`${BASE}api/book`, { method: "POST", body: JSON.stringify(corps) }));

const semaineOuverte = () => {
  const semaine = {};
  for (let d = 0; d <= 6; d++) semaine[d] = [{ debut: "09:00", fin: "12:00" }];
  return semaine;
};

let demain; // date du deuxième jour du calendrier
let rdv; // réservation créée par les tests

/* ── Tests ─────────────────────────────────────────────────── */

test("le calendrier public est servi avec les réglages par défaut", async () => {
  const [statut, cal] = await calendrier();
  assert.equal(statut, 200);
  assert.equal(cal.jours.length, 7);
  assert.equal(cal.reglages.dureeCreneau, 30);
  // Pas de nom imposé par défaut : la fiche reste anonyme tant que le
  // professeur ne l'a pas renseignée depuis son espace.
  assert.equal(cal.reglages.professeur.nom, "");
  assert.ok(cal.reglages.professeur.fonction);
});

test("l'espace professeur exige le bon mot de passe", async () => {
  const refuse = await admin(new Request(`${BASE}api/admin`, { headers: { "x-admin-key": "x" } }));
  assert.equal(refuse.status, 401);

  const ok = await admin(
    new Request(`${BASE}api/admin`, { headers: { "x-admin-key": MOT_DE_PASSE } })
  );
  assert.equal(ok.status, 200);
});

test("le planning enregistré par la prof apparaît côté élève", async () => {
  const [statut] = await lire(
    await appelerAdmin({
      action: "reglages",
      reglages: {
        semaine: semaineOuverte(),
        preavisHeures: 0,
        dureeCreneau: 30,
        horizonJours: 30,
      },
    })
  );
  assert.equal(statut, 200);

  const [, cal] = await calendrier();
  demain = cal.jours[1].date;
  assert.deepEqual(cal.jours[1].creneaux, [
    "09:00",
    "09:30",
    "10:00",
    "10:30",
    "11:00",
    "11:30",
  ]);
});

test("un élève réserve et le créneau disparaît du calendrier", async () => {
  const [statut, data] = await lire(
    await reserver({
      date: demain,
      heure: "09:30",
      prenom: "Sarah",
      nom: "Levy",
      email: "sarah@example.com",
      niveau: "Débutant",
      message: "Parler du quotidien",
    })
  );
  assert.equal(statut, 201);
  rdv = data.reservation;
  assert.equal(rdv.duree, 30);

  const [, cal] = await calendrier();
  assert.ok(!cal.jours[1].creneaux.includes("09:30"));
});

test("le même créneau ne peut pas être réservé deux fois", async () => {
  const reponse = await reserver({
    date: demain,
    heure: "09:30",
    prenom: "Autre",
    nom: "Élève",
    email: "autre@example.com",
  });
  assert.equal(reponse.status, 409);
});

test("deux demandes simultanées : une seule l'emporte", async () => {
  const demande = (prenom) =>
    reserver({ date: demain, heure: "10:00", prenom, nom: "Test", email: `${prenom}@ex.com` });
  const [a, b] = await Promise.all([demande("alice"), demande("bob")]);
  assert.deepEqual([a.status, b.status].sort(), [201, 409]);
});

test("les demandes invalides sont refusées", async () => {
  const base = { date: demain, prenom: "X", nom: "Y", email: "x@example.com" };

  const email = await reserver({ ...base, heure: "11:00", email: "pas-un-email" });
  assert.equal(email.status, 400);

  const horsPlanning = await reserver({ ...base, heure: "23:00" });
  assert.equal(horsPlanning.status, 409);

  const passe = await reserver({ ...base, date: "2020-01-06", heure: "09:00" });
  assert.equal(passe.status, 409);
});

test("l'élève retrouve son rendez-vous, mais seulement avec son jeton", async () => {
  const [statut, data] = await lire(
    await booking(new Request(`${BASE}api/booking?id=${rdv.id}&jeton=${rdv.jeton}`))
  );
  assert.equal(statut, 200);
  assert.equal(data.reservation.prenom, "Sarah");

  const faux = await booking(new Request(`${BASE}api/booking?id=${rdv.id}&jeton=faux`));
  assert.equal(faux.status, 403);
});

test("la prof voit le rendez-vous dans son espace", async () => {
  const [, vue] = await lire(
    await admin(new Request(`${BASE}api/admin`, { headers: { "x-admin-key": MOT_DE_PASSE } }))
  );
  assert.ok(vue.rendezVous.some((r) => r.id === rdv.id && r.email === "sarah@example.com"));
});

test("après annulation, le créneau redevient disponible", async () => {
  const [statut] = await lire(
    await booking(
      new Request(`${BASE}api/booking`, {
        method: "POST",
        body: JSON.stringify({ id: rdv.id, jeton: rdv.jeton, action: "annuler" }),
      })
    )
  );
  assert.equal(statut, 200);

  const [, cal] = await calendrier();
  assert.ok(cal.jours[1].creneaux.includes("09:30"));
});

test("un jour fermé disparaît, et la prochaine dispo est proposée", async () => {
  await appelerAdmin({ action: "bloquer", date: demain });
  const [, cal] = await calendrier();
  assert.equal(cal.jours[1].creneaux.length, 0);
  assert.ok(cal.prochaineDispo);

  await appelerAdmin({ action: "ouvrir", date: demain });
  const [, retabli] = await calendrier();
  assert.ok(retabli.jours[1].creneaux.length > 0);
});

test("une ouverture exceptionnelle remplace la semaine type", async () => {
  await appelerAdmin({
    action: "reglages",
    reglages: {
      semaine: semaineOuverte(),
      preavisHeures: 0,
      dureeCreneau: 30,
      joursSpeciaux: { [demain]: [{ debut: "20:00", fin: "21:00" }] },
    },
  });
  const [, cal] = await calendrier();
  assert.deepEqual(cal.jours[1].creneaux, ["20:00", "20:30"]);
});

test("le préavis minimum masque les créneaux trop proches", async () => {
  await appelerAdmin({
    action: "reglages",
    reglages: { semaine: semaineOuverte(), preavisHeures: 72, dureeCreneau: 30 },
  });
  const [, cal] = await calendrier();
  assert.equal(cal.jours[1].creneaux.length, 0, "demain doit être masqué");
  assert.ok(cal.jours[4].creneaux.length > 0, "dans 4 jours doit rester ouvert");
});
