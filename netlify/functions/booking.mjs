/* Espace élève — consulter ou annuler sa réservation.
   GET  /api/booking?id=…&jeton=…
   POST /api/booking  { id, jeton, action: "annuler" } */

import {
  ARCHIVE_PREFIX,
  SLOT_PREFIX,
  bookingPublic,
  erreur,
  json,
  nettoyer,
  notifierProfesseur,
  readSettings,
  store,
} from "../shared/booking.mjs";

export default async (request) => {
  const params = new URL(request.url).searchParams;
  let id = nettoyer(params.get("id"), 40);
  let jeton = nettoyer(params.get("jeton"), 40);
  let action = "";

  if (request.method === "POST") {
    try {
      const corps = await request.json();
      id = nettoyer(corps.id, 40) || id;
      jeton = nettoyer(corps.jeton, 40) || jeton;
      action = nettoyer(corps.action, 20);
    } catch {
      return erreur("Requête illisible.");
    }
  } else if (request.method !== "GET") {
    return erreur("Méthode non autorisée.", 405);
  }

  if (!id || !jeton) return erreur("Lien de réservation incomplet.");

  const trouve = await chercherParId(id);
  if (!trouve) return erreur("Cette réservation n'existe plus.", 404);
  if (trouve.booking.jeton !== jeton) return erreur("Lien de réservation invalide.", 403);

  const settings = await readSettings();

  if (action === "annuler") {
    const s = store();
    await s.setJSON(`${ARCHIVE_PREFIX}${id}.json`, {
      ...trouve.booking,
      annuleLe: new Date().toISOString(),
      annulePar: "eleve",
    });
    await s.delete(trouve.cle);
    await notifierProfesseur(settings, trouve.booking, true);
    return json({ annulee: true, reservation: bookingPublic(trouve.booking) });
  }

  return json({
    reservation: bookingPublic(trouve.booking),
    professeur: settings.professeur,
  });
};

async function chercherParId(id) {
  const s = store();
  const { blobs } = await s.list({ prefix: SLOT_PREFIX });
  for (const b of blobs) {
    const booking = await s.get(b.key, { type: "json" });
    if (booking && booking.id === id) return { cle: b.key, booking };
  }
  return null;
}

export const config = { path: "/api/booking" };
