"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendrier,
  Jour,
  NIVEAUX,
  Professeur,
  Reservation,
  ajouterJours,
  ajouterMinutes,
  api,
  avecProfesseur,
  dateCourte,
  dateLongue,
  debutSemaine,
  moisAnnee,
  telechargerIcs,
} from "@/lib/rdv";

const CRENEAUX_VISIBLES = 5;

type Etape = "choix" | "formulaire" | "confirme";

export default function BookingWidget() {
  const [depart, setDepart] = useState<string | null>(null);
  const [calendrier, setCalendrier] = useState<Calendrier | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [toutVoir, setToutVoir] = useState(false);

  const [etape, setEtape] = useState<Etape>("choix");
  const [choisi, setChoisi] = useState<{ date: string; heure: string } | null>(null);
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [professeur, setProfesseur] = useState<Professeur | null>(null);

  const charger = useCallback(async (from: string | null) => {
    setChargement(true);
    setErreur(null);
    try {
      const url = from ? `/api/availability?jours=7&from=${from}` : "/api/availability?jours=7";
      const data = await api<Calendrier>(url);
      setCalendrier(data);
      setDepart(data.from);
      setProfesseur(data.reglages.professeur);
    } catch (e: any) {
      setErreur(e.message);
    } finally {
      setChargement(false);
    }
  }, []);

  useEffect(() => {
    // Première semaine : à partir d'aujourd'hui, puis navigation par semaines pleines.
    charger(null);
  }, [charger]);

  const aujourdhui = calendrier?.aujourdhui ?? "";
  const peutReculer = Boolean(depart && aujourdhui && depart > aujourdhui);

  const naviguer = (sens: -1 | 1) => {
    if (!depart || !aujourdhui) return;
    const base = depart === aujourdhui ? debutSemaine(aujourdhui) : depart;
    const cible = ajouterJours(base, sens * 7);
    charger(cible < aujourdhui ? aujourdhui : cible);
  };

  const total = useMemo(
    () => calendrier?.jours.reduce((n, j) => n + j.creneaux.length, 0) ?? 0,
    [calendrier]
  );
  const tronque = useMemo(
    () => calendrier?.jours.some((j) => j.creneaux.length > CRENEAUX_VISIBLES) ?? false,
    [calendrier]
  );

  if (erreur) {
    return (
      <div className="rdv-card rdv-erreur">
        <strong>Le calendrier n'a pas pu être chargé.</strong>
        <p>{erreur}</p>
        <button className="rdv-btn rdv-btn-secondaire" onClick={() => charger(depart)}>
          Réessayer
        </button>
      </div>
    );
  }

  const prof = professeur;

  return (
    <div className="rdv">
      {prof && <FicheProfesseur prof={prof} duree={calendrier?.reglages.dureeCreneau ?? 30} />}

      {etape === "choix" && (
        <section className="rdv-card">
          <header className="rdv-cal-header">
            <button
              className="rdv-nav"
              onClick={() => naviguer(-1)}
              disabled={!peutReculer || chargement}
              aria-label="Semaine précédente"
            >
              ‹
            </button>
            <div className="rdv-cal-titre">
              {calendrier ? moisAnnee(calendrier.from) : "Chargement…"}
            </div>
            <button
              className="rdv-nav"
              onClick={() => naviguer(1)}
              disabled={chargement}
              aria-label="Semaine suivante"
            >
              ›
            </button>
          </header>

          {chargement && <div className="rdv-vide">Chargement des disponibilités…</div>}

          {!chargement && calendrier && (
            <>
              <div className="rdv-grille" role="group" aria-label="Créneaux disponibles">
                {calendrier.jours.map((jour) => (
                  <ColonneJour
                    key={jour.date}
                    jour={jour}
                    aujourdhui={calendrier.aujourdhui}
                    limite={toutVoir ? Infinity : CRENEAUX_VISIBLES}
                    onChoisir={(heure) => {
                      setChoisi({ date: jour.date, heure });
                      setEtape("formulaire");
                    }}
                  />
                ))}
              </div>

              {(tronque || toutVoir) && (
                <button className="rdv-plus" onClick={() => setToutVoir((v) => !v)}>
                  {toutVoir ? "Afficher moins d'horaires" : "Afficher plus d'horaires"}
                </button>
              )}

              {total === 0 && (
                <div className="rdv-vide">
                  <p>Aucune disponibilité cette semaine.</p>
                  {calendrier.prochaineDispo ? (
                    <button
                      className="rdv-btn rdv-btn-secondaire"
                      onClick={() => charger(calendrier.prochaineDispo!.date)}
                    >
                      Prochain rendez-vous : {dateCourte(calendrier.prochaineDispo.date)} à{" "}
                      {calendrier.prochaineDispo.heure}
                    </button>
                  ) : (
                    <p className="rdv-note">
                      Le calendrier n'est pas encore ouvert. Revenez d'ici quelques jours.
                    </p>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {etape === "formulaire" && choisi && prof && calendrier && (
        <Formulaire
          choisi={choisi}
          duree={calendrier.reglages.dureeCreneau}
          prof={prof}
          onRetour={() => {
            setChoisi(null);
            setEtape("choix");
          }}
          onSucces={(r) => {
            setReservation(r);
            setEtape("confirme");
          }}
          onCreneauPerdu={() => {
            setChoisi(null);
            setEtape("choix");
            charger(depart);
          }}
        />
      )}

      {etape === "confirme" && reservation && prof && (
        <Confirmation
          reservation={reservation}
          prof={prof}
          fuseau={calendrier?.reglages.fuseau ?? "Europe/Paris"}
          onNouveau={() => {
            setReservation(null);
            setChoisi(null);
            setEtape("choix");
            setDepart(null);
            charger(null);
          }}
        />
      )}
    </div>
  );
}

/* ── Fiche du professeur ───────────────────────────────────── */

function FicheProfesseur({ prof, duree }: { prof: Professeur; duree: number }) {
  // Tant que le professeur n'a pas renseigné son nom, la fiche reste anonyme :
  // la fonction sert de titre et l'avatar porte la lettre ayin, pour עברית.
  const initiales = prof.nom
    ? prof.nom
        .split(/\s+/)
        .map((m) => m[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "ע";

  return (
    <section className="rdv-card rdv-fiche">
      <div className="rdv-avatar" aria-hidden="true">
        {initiales}
      </div>
      <div className="rdv-fiche-texte">
        <h2 className="rdv-fiche-nom">{prof.nom || prof.fonction}</h2>
        {prof.nom && <div className="rdv-fiche-fonction">{prof.fonction}</div>}
        <p className="rdv-fiche-accroche">{prof.accroche}</p>
        <ul className="rdv-fiche-meta">
          <li>🕐 {duree} minutes</li>
          {prof.lieu && <li>📍 {prof.lieu}</li>}
          {prof.tarif && <li>💶 {prof.tarif}</li>}
        </ul>
        {prof.bio && <p className="rdv-fiche-bio">{prof.bio}</p>}
      </div>
    </section>
  );
}

/* ── Une colonne = un jour ─────────────────────────────────── */

function ColonneJour({
  jour,
  aujourdhui,
  limite,
  onChoisir,
}: {
  jour: Jour;
  aujourdhui: string;
  limite: number;
  onChoisir: (heure: string) => void;
}) {
  const visibles = jour.creneaux.slice(0, limite === Infinity ? undefined : limite);
  return (
    <div className={`rdv-col${jour.date === aujourdhui ? " rdv-col-today" : ""}`}>
      <div className="rdv-col-header">
        <span className="rdv-col-jour">{dateCourte(jour.date).split(" ")[0]}</span>
        <span className="rdv-col-date">{dateCourte(jour.date).split(" ").slice(1).join(" ")}</span>
      </div>
      <div className="rdv-col-creneaux">
        {visibles.length === 0 ? (
          <span className="rdv-tiret" aria-label="Aucun créneau">
            —
          </span>
        ) : (
          visibles.map((heure) => (
            <button key={heure} className="rdv-slot" onClick={() => onChoisir(heure)}>
              {heure}
            </button>
          ))
        )}
      </div>
    </div>
  );
}

/* ── Formulaire de réservation ─────────────────────────────── */

function Formulaire({
  choisi,
  duree,
  prof,
  onRetour,
  onSucces,
  onCreneauPerdu,
}: {
  choisi: { date: string; heure: string };
  duree: number;
  prof: Professeur;
  onRetour: () => void;
  onSucces: (r: Reservation) => void;
  onCreneauPerdu: () => void;
}) {
  const [form, setForm] = useState({
    prenom: "",
    nom: "",
    email: "",
    telephone: "",
    niveau: "",
    message: "",
  });
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [pris, setPris] = useState(false);

  const maj = (champ: string, valeur: string) => setForm((f) => ({ ...f, [champ]: valeur }));

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnvoi(true);
    setErreur(null);
    try {
      const data = await api<{ reservation: Reservation }>("/api/book", {
        method: "POST",
        body: JSON.stringify({ ...choisi, ...form }),
      });
      onSucces(data.reservation);
    } catch (e: any) {
      setErreur(e.message);
      if (/réservé|passé|disponibilités|avance/i.test(e.message)) setPris(true);
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <section className="rdv-card">
      <button className="rdv-retour" onClick={onRetour}>
        ‹ Choisir un autre créneau
      </button>

      <div className="rdv-recap">
        <div className="rdv-recap-ligne">
          <strong>{dateLongue(choisi.date)}</strong>
        </div>
        <div className="rdv-recap-ligne">
          {choisi.heure} – {ajouterMinutes(choisi.heure, duree)} · conversation de {duree} min
          {avecProfesseur(prof)}
        </div>
      </div>

      <form className="rdv-form" onSubmit={soumettre}>
        <div className="rdv-form-ligne">
          <label>
            Prénom *
            <input
              required
              value={form.prenom}
              onChange={(e) => maj("prenom", e.target.value)}
              autoComplete="given-name"
            />
          </label>
          <label>
            Nom *
            <input
              required
              value={form.nom}
              onChange={(e) => maj("nom", e.target.value)}
              autoComplete="family-name"
            />
          </label>
        </div>

        <div className="rdv-form-ligne">
          <label>
            Email *
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => maj("email", e.target.value)}
              autoComplete="email"
            />
          </label>
          <label>
            Téléphone
            <input
              type="tel"
              value={form.telephone}
              onChange={(e) => maj("telephone", e.target.value)}
              autoComplete="tel"
            />
          </label>
        </div>

        <label>
          Niveau en hébreu
          <select value={form.niveau} onChange={(e) => maj("niveau", e.target.value)}>
            <option value="">— Je ne sais pas —</option>
            {NIVEAUX.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>

        <label>
          Ce que vous aimeriez travailler (facultatif)
          <textarea
            rows={3}
            value={form.message}
            onChange={(e) => maj("message", e.target.value)}
            placeholder="Conversation du quotidien, lecture, préparation d'un texte…"
          />
        </label>

        {erreur && (
          <div className="rdv-alerte">
            {erreur}
            {pris && (
              <button type="button" className="rdv-lien" onClick={onCreneauPerdu}>
                Voir les créneaux à jour
              </button>
            )}
          </div>
        )}

        <button className="rdv-btn rdv-btn-primaire" type="submit" disabled={envoi}>
          {envoi ? "Réservation…" : "Confirmer le rendez-vous"}
        </button>
        <p className="rdv-note">
          Vos coordonnées servent uniquement à organiser ce rendez-vous. Vous pourrez l'annuler
          depuis le lien reçu à l'écran suivant.
        </p>
      </form>
    </section>
  );
}

/* ── Confirmation ──────────────────────────────────────────── */

function Confirmation({
  reservation,
  prof,
  fuseau,
  onNouveau,
}: {
  reservation: Reservation;
  prof: Professeur;
  fuseau: string;
  onNouveau: () => void;
}) {
  const lien =
    typeof window !== "undefined"
      ? `${window.location.origin}/rendez-vous/?id=${reservation.id}&jeton=${reservation.jeton}`
      : "";
  const [copie, setCopie] = useState(false);

  return (
    <section className="rdv-card rdv-confirme">
      <div className="rdv-check" aria-hidden="true">
        ✓
      </div>
      <h2 className="rdv-confirme-titre">C'est réservé.</h2>
      <p className="rdv-confirme-quand">
        {dateLongue(reservation.date)} à {reservation.heure}
        <br />
        <span className="rdv-note">
          {reservation.duree} minutes de conversation{avecProfesseur(prof)} · {prof.lieu}
        </span>
      </p>

      <div className="rdv-actions">
        <button
          className="rdv-btn rdv-btn-primaire"
          onClick={() => telechargerIcs(reservation, prof, fuseau)}
        >
          Ajouter à mon calendrier
        </button>
        <a className="rdv-btn rdv-btn-secondaire" href={lien}>
          Gérer ma réservation
        </a>
      </div>

      <div className="rdv-lien-boite">
        <p className="rdv-note">
          Conservez ce lien : il permet de retrouver ou d'annuler le rendez-vous.
        </p>
        <code className="rdv-lien-url">{lien}</code>
        <button
          className="rdv-lien"
          onClick={() => {
            navigator.clipboard?.writeText(lien);
            setCopie(true);
          }}
        >
          {copie ? "Lien copié ✓" : "Copier le lien"}
        </button>
      </div>

      <button className="rdv-lien" onClick={onNouveau}>
        Prendre un autre rendez-vous
      </button>
    </section>
  );
}
