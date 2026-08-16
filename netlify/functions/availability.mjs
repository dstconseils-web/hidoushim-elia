/* GET /api/availability?from=YYYY-MM-DD&jours=7
   Calendrier public : créneaux libres, jour par jour. */

import {
  buildCalendar,
  erreur,
  isDate,
  json,
  publicSettings,
  readSettings,
  todayLocal,
} from "../shared/booking.mjs";

export default async (request) => {
  try {
    const params = new URL(request.url).searchParams;
    const settings = await readSettings();
    const today = todayLocal(settings.fuseau);

    const demande = params.get("from");
    const from = isDate(demande) && demande > today ? demande : today;
    const nbJours = Math.min(31, Math.max(1, Number(params.get("jours")) || 7));

    const calendrier = await buildCalendar(settings, from, nbJours);
    const prochaine = await premiereDispo(settings, today);

    return json({ ...calendrier, prochaineDispo: prochaine, reglages: publicSettings(settings) });
  } catch (e) {
    return erreur(`Impossible de charger le calendrier : ${e.message}`, 500);
  }
};

/** Première date offrant au moins un créneau, dans la limite de l'horizon. */
async function premiereDispo(settings, today) {
  const { jours } = await buildCalendar(settings, today, settings.horizonJours + 1);
  const trouve = jours.find((j) => j.creneaux.length > 0);
  return trouve ? { date: trouve.date, heure: trouve.creneaux[0] } : null;
}

export const config = { path: "/api/availability" };
