/* Espace professeur — protégé par l'en-tête x-admin-key (ADMIN_PASSWORD).

   GET  /api/admin                       → réglages + rendez-vous
   POST /api/admin { action: "reglages", reglages }   → enregistre le planning
   POST /api/admin { action: "annuler", id }          → annule un rendez-vous
   POST /api/admin { action: "bloquer", date }        → ferme une journée
   POST /api/admin { action: "ouvrir", date }         → rouvre une journée */

import {
  ARCHIVE_PREFIX,
  SETTINGS_KEY,
  SLOT_PREFIX,
  erreur,
  isDate,
  json,
  mergeSettings,
  nettoyer,
  notifierProfesseur,
  readSettings,
  store,
  todayLocal,
  verifierAdmin,
} from "../shared/booking.mjs";

export default async (request) => {
  const refus = verifierAdmin(request);
  if (refus) return refus;

  if (request.method === "GET") {
    const settings = await readSettings();
    return json({
      reglages: settings,
      rendezVous: await listerRendezVous(),
      aujourdhui: todayLocal(settings.fuseau),
      emailConfigure: Boolean(process.env.RESEND_API_KEY),
    });
  }

  if (request.method !== "POST") return erreur("Méthode non autorisée.", 405);

  let corps;
  try {
    corps = await request.json();
  } catch {
    return erreur("Requête illisible.");
  }

  const action = nettoyer(corps.action, 20);
  const s = store();

  if (action === "reglages") {
    const settings = mergeSettings(corps.reglages);
    await s.setJSON(SETTINGS_KEY, settings);
    return json({ reglages: settings });
  }

  if (action === "annuler") {
    const id = nettoyer(corps.id, 40);
    const { blobs } = await s.list({ prefix: SLOT_PREFIX });
    for (const b of blobs) {
      const booking = await s.get(b.key, { type: "json" });
      if (booking && booking.id === id) {
        await s.setJSON(`${ARCHIVE_PREFIX}${id}.json`, {
          ...booking,
          annuleLe: new Date().toISOString(),
          annulePar: "professeur",
        });
        await s.delete(b.key);
        await notifierProfesseur(await readSettings(), booking, true);
        return json({ annulee: true });
      }
    }
    return erreur("Rendez-vous introuvable.", 404);
  }

  if (action === "bloquer" || action === "ouvrir") {
    const date = nettoyer(corps.date, 10);
    if (!isDate(date)) return erreur("Date invalide.");
    const settings = await readSettings();
    const fermes = new Set(settings.joursFermes);
    if (action === "bloquer") fermes.add(date);
    else fermes.delete(date);
    settings.joursFermes = [...fermes].sort();
    await s.setJSON(SETTINGS_KEY, settings);
    return json({ reglages: settings });
  }

  return erreur("Action inconnue.");
};

async function listerRendezVous() {
  const s = store();
  const { blobs } = await s.list({ prefix: SLOT_PREFIX });
  const liste = [];
  for (const b of blobs) {
    const booking = await s.get(b.key, { type: "json" });
    if (booking) liste.push(booking);
  }
  liste.sort((a, b) => `${a.date}T${a.heure}`.localeCompare(`${b.date}T${b.heure}`));
  return liste;
}

export const config = { path: "/api/admin" };
