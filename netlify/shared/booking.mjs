/* ═══════════════════════════════════════════════════════════════
   Logique métier partagée par les Netlify Functions de réservation.

   Principe : tout est stocké en heure locale du professeur
   ("2026-08-20", "18:30"). On ne convertit en instant UTC que pour
   comparer avec "maintenant" ou produire un fichier .ics.
   ═══════════════════════════════════════════════════════════════ */

import { getStore } from "@netlify/blobs";

export const STORE_NAME = "reservations";
export const SETTINGS_KEY = "settings.json";
export const SLOT_PREFIX = "creneaux/";
export const ARCHIVE_PREFIX = "annulations/";

export const JOURS = [
  "dimanche",
  "lundi",
  "mardi",
  "mercredi",
  "jeudi",
  "vendredi",
  "samedi",
];

export const DEFAULT_SETTINGS = {
  professeur: {
    // Vide par défaut : le nom se renseigne depuis l'espace professeur.
    nom: "",
    fonction: "Professeur d'hébreu",
    accroche: "Conversation en hébreu — 30 minutes en tête-à-tête",
    bio:
      "On parle, simplement. Trente minutes d'hébreu vivant, à votre rythme : " +
      "vocabulaire du quotidien, prononciation, lecture, ou préparation d'un texte. " +
      "Débutant comme confirmé, on part d'où vous êtes.",
    lieu: "Visioconférence — le lien est envoyé par email avant le rendez-vous",
    tarif: "",
  },
  dureeCreneau: 30,
  fuseau: "Europe/Paris",
  horizonJours: 30,
  preavisHeures: 12,
  // 0 = dimanche … 6 = samedi. Pas de créneau vendredi soir / samedi.
  semaine: {
    0: [{ debut: "10:00", fin: "12:00" }],
    1: [{ debut: "18:00", fin: "20:00" }],
    2: [{ debut: "18:00", fin: "20:00" }],
    3: [{ debut: "18:00", fin: "20:00" }],
    4: [{ debut: "18:00", fin: "20:00" }],
    5: [],
    6: [],
  },
  // Jours fermés exceptionnellement : ["2026-09-21", …]
  joursFermes: [],
  // Ouvertures exceptionnelles : { "2026-09-24": [{ debut, fin }] } (remplace la semaine type)
  joursSpeciaux: {},
  emailNotification: "",
};

/* ── Accès au store ────────────────────────────────────────── */

export function store() {
  return getStore({ name: STORE_NAME, consistency: "strong" });
}

export async function readSettings() {
  try {
    const saved = await store().get(SETTINGS_KEY, { type: "json" });
    return mergeSettings(saved);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function mergeSettings(saved) {
  if (!saved || typeof saved !== "object") return { ...DEFAULT_SETTINGS };
  const semaine = {};
  for (let d = 0; d <= 6; d++) {
    const plages = saved.semaine?.[d] ?? saved.semaine?.[String(d)];
    semaine[d] = Array.isArray(plages)
      ? plages.filter(isPlage).map((p) => ({ debut: p.debut, fin: p.fin }))
      : DEFAULT_SETTINGS.semaine[d];
  }
  const joursSpeciaux = {};
  for (const [date, plages] of Object.entries(saved.joursSpeciaux || {})) {
    if (isDate(date) && Array.isArray(plages)) {
      joursSpeciaux[date] = plages.filter(isPlage).map((p) => ({ debut: p.debut, fin: p.fin }));
    }
  }
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    professeur: { ...DEFAULT_SETTINGS.professeur, ...(saved.professeur || {}) },
    dureeCreneau: clampInt(saved.dureeCreneau, 10, 240, DEFAULT_SETTINGS.dureeCreneau),
    horizonJours: clampInt(saved.horizonJours, 1, 180, DEFAULT_SETTINGS.horizonJours),
    preavisHeures: clampInt(saved.preavisHeures, 0, 720, DEFAULT_SETTINGS.preavisHeures),
    semaine,
    joursFermes: (saved.joursFermes || []).filter(isDate),
    joursSpeciaux,
    emailNotification: typeof saved.emailNotification === "string" ? saved.emailNotification : "",
  };
}

/** Vue publique des réglages : ce que le visiteur a le droit de voir. */
export function publicSettings(s) {
  return {
    professeur: s.professeur,
    dureeCreneau: s.dureeCreneau,
    fuseau: s.fuseau,
    preavisHeures: s.preavisHeures,
    horizonJours: s.horizonJours,
  };
}

/* ── Validation ────────────────────────────────────────────── */

export const isDate = (v) => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
export const isHeure = (v) => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
export const isPlage = (p) =>
  p && isHeure(p.debut) && isHeure(p.fin) && toMinutes(p.fin) > toMinutes(p.debut);

function clampInt(v, min, max, fallback) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

/* ── Heures et dates (chaînes) ─────────────────────────────── */

export const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

export const fromMinutes = (min) =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

export const addDays = (date, n) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

export const weekday = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();

/* ── Conversions fuseau ────────────────────────────────────── */

/** Instant (ms) → heure murale dans le fuseau donné. */
export function wallFromInstant(ms, tz) {
  // 'sv-SE' produit "YYYY-MM-DD HH:mm:ss", stable et trivial à découper.
  const s = new Date(ms).toLocaleString("sv-SE", { timeZone: tz });
  return { date: s.slice(0, 10), heure: s.slice(11, 16) };
}

/** Heure murale dans le fuseau donné → instant (ms). */
export function instantFromWall(date, heure, tz) {
  const naif = Date.parse(`${date}T${heure}:00Z`);
  let essai = naif;
  // Deux itérations suffisent, y compris les jours de changement d'heure.
  for (let i = 0; i < 2; i++) {
    const w = wallFromInstant(essai, tz);
    essai += naif - Date.parse(`${w.date}T${w.heure}:00Z`);
  }
  return essai;
}

/* ── Génération des créneaux ───────────────────────────────── */

/** Plages d'ouverture d'une date donnée (exception > semaine type). */
export function plagesDuJour(settings, date) {
  if (settings.joursFermes.includes(date)) return [];
  const exception = settings.joursSpeciaux[date];
  if (exception) return exception;
  return settings.semaine[weekday(date)] || [];
}

/** Découpe les plages d'une date en créneaux ["18:00", "18:30", …]. */
export function creneauxDuJour(settings, date) {
  const pas = settings.dureeCreneau;
  const heures = new Set();
  for (const plage of plagesDuJour(settings, date)) {
    for (let m = toMinutes(plage.debut); m + pas <= toMinutes(plage.fin); m += pas) {
      heures.add(fromMinutes(m));
    }
  }
  return [...heures].sort();
}

/* Une réservation vit sous `creneaux/<date>T<hhmm>/<horodatage>_<id>.json`.
   Un « dossier » par créneau permet de départager deux demandes simultanées
   sans écriture conditionnelle (voir reserverCreneau). Les clés évitent les
   deux-points, mal commodes dans un chemin. */

export const slotPrefix = (date, heure) => `${SLOT_PREFIX}${date}T${heure.replace(":", "")}/`;

export const slotKey = (date, heure, booking) =>
  `${slotPrefix(date, heure)}${booking.creeLe.replace(/[-:.]/g, "")}_${booking.id}.json`;

/** "creneaux/2026-08-20T1800/…" → "2026-08-20T18:00" */
const slotIdDepuisCle = (cle) => {
  const dossier = cle.slice(SLOT_PREFIX.length).split("/")[0];
  const [date, hhmm = ""] = dossier.split("T");
  return `${date}T${hhmm.slice(0, 2)}:${hhmm.slice(2, 4)}`;
};

/** Créneaux déjà pris entre deux dates (bornes incluses). */
export async function reservedSlots(from, to) {
  const { blobs } = await store().list({ prefix: SLOT_PREFIX });
  const pris = new Set();
  for (const b of blobs) {
    const id = slotIdDepuisCle(b.key);
    const [date] = id.split("T");
    if (date >= from && date <= to) pris.add(id);
  }
  return pris;
}

/**
 * Écrit la réservation puis vérifie qu'aucune demande antérieure n'a visé le
 * même créneau. Les clés étant ordonnées par (date de création, identifiant),
 * les deux concurrents désignent le même gagnant : le perdant se retire.
 * Renvoie true si le créneau est acquis.
 */
export async function reserverCreneau(booking) {
  const s = store();
  const cle = slotKey(booking.date, booking.heure, booking);
  await s.set(cle, JSON.stringify(booking));

  const { blobs } = await s.list({ prefix: slotPrefix(booking.date, booking.heure) });
  const gagnante = blobs.map((b) => b.key).sort()[0];
  if (gagnante && gagnante !== cle) {
    await s.delete(cle);
    return false;
  }
  return true;
}

/**
 * Calendrier public : pour chaque jour, les créneaux encore libres.
 * Exclut le passé et respecte le préavis minimum.
 */
export async function buildCalendar(settings, from, nbJours) {
  const tz = settings.fuseau;
  const limite = wallFromInstant(Date.now() + settings.preavisHeures * 3600000, tz);
  const dernierJour = addDays(todayLocal(tz), settings.horizonJours);
  const to = addDays(from, nbJours - 1);
  const pris = await reservedSlots(from, to);

  const jours = [];
  for (let i = 0; i < nbJours; i++) {
    const date = addDays(from, i);
    const tropLoin = date > dernierJour;
    const creneaux = tropLoin
      ? []
      : creneauxDuJour(settings, date).filter((heure) => {
          if (pris.has(`${date}T${heure}`)) return false;
          return date > limite.date || (date === limite.date && heure >= limite.heure);
        });
    jours.push({ date, jourSemaine: weekday(date), creneaux, horsHorizon: tropLoin });
  }
  return { from, to, jours, aujourdhui: todayLocal(tz) };
}

export const todayLocal = (tz) => wallFromInstant(Date.now(), tz).date;

/** Le créneau demandé est-il réservable ? Renvoie null si OK, sinon un message. */
export function verifierCreneau(settings, date, heure) {
  if (!isDate(date) || !isHeure(heure)) return "Créneau invalide.";
  const tz = settings.fuseau;
  const today = todayLocal(tz);
  if (date < today) return "Ce créneau est déjà passé.";
  if (date > addDays(today, settings.horizonJours))
    return "Ce créneau est trop éloigné dans le temps.";
  if (!creneauxDuJour(settings, date).includes(heure))
    return "Ce créneau ne fait pas partie des disponibilités.";
  const limite = wallFromInstant(Date.now() + settings.preavisHeures * 3600000, tz);
  if (date < limite.date || (date === limite.date && heure < limite.heure))
    return `Il faut réserver au moins ${settings.preavisHeures} h à l'avance.`;
  return null;
}

/* ── Réponses HTTP ─────────────────────────────────────────── */

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

export const erreur = (message, status = 400) => json({ erreur: message }, status);

/* ── Authentification professeur ───────────────────────────── */

/** Renvoie null si la requête est authentifiée, sinon une Response d'erreur. */
export function verifierAdmin(request) {
  const attendu = process.env.ADMIN_PASSWORD;
  if (!attendu) {
    return erreur(
      "L'espace professeur n'est pas configuré : définissez la variable d'environnement ADMIN_PASSWORD dans Netlify.",
      503
    );
  }
  const fourni =
    request.headers.get("x-admin-key") ||
    new URL(request.url).searchParams.get("cle") ||
    "";
  if (!egalConstant(fourni, attendu)) return erreur("Mot de passe incorrect.", 401);
  return null;
}

function egalConstant(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/* ── Divers ────────────────────────────────────────────────── */

export function nouvelId() {
  return crypto.randomUUID().replace(/-/g, "").slice(0, 12);
}

export const nettoyer = (v, max = 300) =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

export const emailValide = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

/** Ce qu'on renvoie à l'élève (sans données internes). */
export function bookingPublic(b) {
  return {
    id: b.id,
    jeton: b.jeton,
    date: b.date,
    heure: b.heure,
    duree: b.duree,
    prenom: b.prenom,
    nom: b.nom,
    email: b.email,
    telephone: b.telephone,
    niveau: b.niveau,
    message: b.message,
    creeLe: b.creeLe,
  };
}

/**
 * Notification email du professeur — activée seulement si RESEND_API_KEY
 * est configurée. Ne doit jamais faire échouer une réservation.
 */
export async function notifierProfesseur(settings, booking, annulation = false) {
  const cle = process.env.RESEND_API_KEY;
  const destinataire = settings.emailNotification || process.env.TEACHER_EMAIL;
  if (!cle || !destinataire) return;
  const quand = `${booking.date} à ${booking.heure}`;
  const sujet = annulation
    ? `Annulation — ${booking.prenom} ${booking.nom} (${quand})`
    : `Nouvelle réservation — ${booking.prenom} ${booking.nom} (${quand})`;
  const lignes = [
    `${annulation ? "Rendez-vous annulé" : "Nouveau rendez-vous"} : ${quand} (${booking.duree} min)`,
    `Élève : ${booking.prenom} ${booking.nom}`,
    `Email : ${booking.email}`,
    booking.telephone ? `Téléphone : ${booking.telephone}` : null,
    booking.niveau ? `Niveau : ${booking.niveau}` : null,
    booking.message ? `Message : ${booking.message}` : null,
  ].filter(Boolean);
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        authorization: `Bearer ${cle}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM || "onboarding@resend.dev",
        to: [destinataire],
        subject: sujet,
        text: lignes.join("\n"),
      }),
    });
  } catch {
    // Silencieux : la réservation reste valide même si l'email échoue.
  }
}
