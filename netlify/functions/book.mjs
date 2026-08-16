/* POST /api/book — réserve un créneau.
   Le créneau lui-même sert de clé de stockage : deux personnes ne peuvent
   pas prendre le même horaire (écriture conditionnelle onlyIfNew). */

import {
  bookingPublic,
  emailValide,
  erreur,
  json,
  nettoyer,
  notifierProfesseur,
  nouvelId,
  readSettings,
  reserverCreneau,
  verifierCreneau,
} from "../shared/booking.mjs";

const NIVEAUX = ["Débutant", "Faux débutant", "Intermédiaire", "Avancé"];

export default async (request) => {
  if (request.method !== "POST") return erreur("Méthode non autorisée.", 405);

  let corps;
  try {
    corps = await request.json();
  } catch {
    return erreur("Requête illisible.");
  }

  const settings = await readSettings();
  const date = nettoyer(corps.date, 10);
  const heure = nettoyer(corps.heure, 5);

  const probleme = verifierCreneau(settings, date, heure);
  if (probleme) return erreur(probleme, 409);

  const prenom = nettoyer(corps.prenom, 60);
  const nom = nettoyer(corps.nom, 60);
  const email = nettoyer(corps.email, 120).toLowerCase();
  if (!prenom) return erreur("Le prénom est obligatoire.");
  if (!nom) return erreur("Le nom est obligatoire.");
  if (!emailValide(email)) return erreur("L'adresse email n'est pas valide.");

  const booking = {
    id: nouvelId(),
    jeton: nouvelId(),
    date,
    heure,
    duree: settings.dureeCreneau,
    prenom,
    nom,
    email,
    telephone: nettoyer(corps.telephone, 30),
    niveau: NIVEAUX.includes(corps.niveau) ? corps.niveau : "",
    message: nettoyer(corps.message, 1000),
    creeLe: new Date().toISOString(),
  };

  const acquis = await reserverCreneau(booking);
  if (!acquis) {
    return erreur("Ce créneau vient d'être réservé par quelqu'un d'autre.", 409);
  }

  await notifierProfesseur(settings, booking);

  return json({ reservation: bookingPublic(booking), professeur: settings.professeur }, 201);
};

export const config = { path: "/api/book" };
