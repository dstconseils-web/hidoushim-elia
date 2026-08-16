/* Types et utilitaires côté navigateur pour la prise de rendez-vous.
   Les dates/heures circulent en heure locale du professeur ("2026-08-20",
   "18:30") : aucune conversion de fuseau côté client, donc aucun décalage
   surprise selon l'appareil de l'élève. */

export type Plage = { debut: string; fin: string };

export type Professeur = {
  nom: string;
  fonction: string;
  accroche: string;
  bio: string;
  lieu: string;
  tarif: string;
};

export type Reglages = {
  professeur: Professeur;
  dureeCreneau: number;
  fuseau: string;
  horizonJours: number;
  preavisHeures: number;
  semaine: Record<string, Plage[]>;
  joursFermes: string[];
  joursSpeciaux: Record<string, Plage[]>;
  emailNotification: string;
};

export type Jour = {
  date: string;
  jourSemaine: number;
  creneaux: string[];
  horsHorizon: boolean;
};

export type Calendrier = {
  from: string;
  to: string;
  jours: Jour[];
  aujourdhui: string;
  prochaineDispo: { date: string; heure: string } | null;
  reglages: Pick<
    Reglages,
    "professeur" | "dureeCreneau" | "fuseau" | "horizonJours" | "preavisHeures"
  >;
};

export type Reservation = {
  id: string;
  jeton: string;
  date: string;
  heure: string;
  duree: number;
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  niveau: string;
  message: string;
  creeLe: string;
};

/** " avec Sarah", ou rien tant que le professeur n'a pas renseigné son nom. */
export const avecProfesseur = (prof: Professeur) => (prof.nom ? ` avec ${prof.nom}` : "");

/** Nom du service de conversation. */
export const NOM_PROJET = "Je parle l'hébreu";
export const NOM_PROJET_HEBREU = "מדברים עברית";

export const NIVEAUX = ["Débutant", "Faux débutant", "Intermédiaire", "Avancé"];

export const JOURS_COURTS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
export const JOURS_LONGS = [
  "dimanche",
  "lundi",
  "mardi",
  "mercredi",
  "jeudi",
  "vendredi",
  "samedi",
];
const MOIS = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];
const MOIS_COURTS = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
];

export const capitaliser = (v: string) => v.charAt(0).toUpperCase() + v.slice(1);

/* Découpage purement textuel : "2026-08-20" → { annee, mois, jour }. */
function parts(date: string) {
  const [a, m, j] = date.split("-").map(Number);
  return { a, m, j };
}

export function jourSemaine(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

/** "lun. 17 août" */
export function dateCourte(date: string): string {
  const { m, j } = parts(date);
  return `${JOURS_COURTS[jourSemaine(date)]} ${j} ${MOIS_COURTS[m - 1]}`;
}

/** "Lundi 17 août 2026" */
export function dateLongue(date: string): string {
  const { a, m, j } = parts(date);
  return capitaliser(`${JOURS_LONGS[jourSemaine(date)]} ${j} ${MOIS[m - 1]} ${a}`);
}

/** "Août 2026" */
export function moisAnnee(date: string): string {
  const { a, m } = parts(date);
  return capitaliser(`${MOIS[m - 1]} ${a}`);
}

export function ajouterJours(date: string, n: number): string {
  return new Date(Date.parse(`${date}T12:00:00Z`) + n * 86400000)
    .toISOString()
    .slice(0, 10);
}

export function ajouterMinutes(heure: string, minutes: number): string {
  const [h, m] = heure.split(":").map(Number);
  const total = h * 60 + m + minutes;
  return `${String(Math.floor(total / 60) % 24).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Lundi de la semaine contenant `date`. */
export function debutSemaine(date: string): string {
  const d = jourSemaine(date);
  return ajouterJours(date, d === 0 ? -6 : 1 - d);
}

/* ── Appels API ────────────────────────────────────────────── */

export async function api<T>(url: string, options: RequestInit = {}): Promise<T> {
  let reponse: Response;
  try {
    reponse = await fetch(url, {
      ...options,
      headers: { "content-type": "application/json", ...(options.headers || {}) },
    });
  } catch {
    throw new Error(
      "Impossible de joindre le service de réservation. Vérifiez votre connexion."
    );
  }
  const texte = await reponse.text();
  let data: any = null;
  try {
    data = texte ? JSON.parse(texte) : null;
  } catch {
    throw new Error(
      "Le service de réservation n'a pas répondu correctement (fonctions Netlify absentes ?)."
    );
  }
  if (!reponse.ok) throw new Error(data?.erreur || `Erreur ${reponse.status}`);
  return data as T;
}

/* ── Fichier .ics (ajout au calendrier de l'élève) ─────────── */

/** Heure murale d'un fuseau → instant UTC, sans dépendance externe. */
function instantDepuisLocal(date: string, heure: string, fuseau: string): number {
  const naif = Date.parse(`${date}T${heure}:00Z`);
  let essai = naif;
  for (let i = 0; i < 2; i++) {
    const s = new Date(essai).toLocaleString("sv-SE", { timeZone: fuseau });
    essai += naif - Date.parse(`${s.slice(0, 10)}T${s.slice(11, 16)}:00Z`);
  }
  return essai;
}

const stampUTC = (ms: number) =>
  new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

export function fichierIcs(r: Reservation, prof: Professeur, fuseau: string): string {
  const debut = instantDepuisLocal(r.date, r.heure, fuseau);
  const fin = debut + r.duree * 60000;
  const echapper = (v: string) => v.replace(/([,;\\])/g, "\\$1").replace(/\n/g, "\\n");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Je parle l\'hebreu//RDV//FR",
    "BEGIN:VEVENT",
    `UID:${r.id}@cours-hebreu`,
    `DTSTAMP:${stampUTC(Date.parse(r.creeLe))}`,
    `DTSTART:${stampUTC(debut)}`,
    `DTEND:${stampUTC(fin)}`,
    `SUMMARY:${echapper(`${NOM_PROJET} — conversation en hébreu${avecProfesseur(prof)}`)}`,
    `DESCRIPTION:${echapper(`${r.duree} minutes de conversation. ${prof.lieu}`)}`,
    `LOCATION:${echapper(prof.lieu)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}

export function telechargerIcs(r: Reservation, prof: Professeur, fuseau: string) {
  const blob = new Blob([fichierIcs(r, prof, fuseau)], {
    type: "text/calendar;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `hebreu-${r.date}-${r.heure.replace(":", "h")}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
