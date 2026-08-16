"use client";

import { useEffect, useState } from "react";
import {
  Professeur,
  Reservation,
  ajouterMinutes,
  api,
  avecProfesseur,
  dateLongue,
  telechargerIcs,
} from "@/lib/rdv";

export default function GestionRdv() {
  const [etat, setEtat] = useState<"chargement" | "ok" | "erreur" | "annule">("chargement");
  const [message, setMessage] = useState("");
  const [reservation, setReservation] = useState<Reservation | null>(null);
  const [prof, setProf] = useState<Professeur | null>(null);
  const [confirmation, setConfirmation] = useState(false);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    // Lecture directe de l'URL : compatible export statique, sans useSearchParams.
    const params = new URLSearchParams(window.location.search);
    const id = params.get("id");
    const jeton = params.get("jeton");
    if (!id || !jeton) {
      setEtat("erreur");
      setMessage("Ce lien est incomplet. Utilisez le lien reçu au moment de la réservation.");
      return;
    }
    api<{ reservation: Reservation; professeur: Professeur }>(
      `/api/booking?id=${encodeURIComponent(id)}&jeton=${encodeURIComponent(jeton)}`
    )
      .then((data) => {
        setReservation(data.reservation);
        setProf(data.professeur);
        setEtat("ok");
      })
      .catch((e) => {
        setEtat("erreur");
        setMessage(e.message);
      });
  }, []);

  const annuler = async () => {
    if (!reservation) return;
    setEnvoi(true);
    try {
      await api("/api/booking", {
        method: "POST",
        body: JSON.stringify({
          id: reservation.id,
          jeton: reservation.jeton,
          action: "annuler",
        }),
      });
      setEtat("annule");
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setEnvoi(false);
    }
  };

  if (etat === "chargement") {
    return <div className="rdv-card rdv-vide">Chargement de votre rendez-vous…</div>;
  }

  if (etat === "erreur") {
    return (
      <div className="rdv-card rdv-erreur">
        <strong>Rendez-vous introuvable.</strong>
        <p>{message}</p>
        <a className="rdv-btn rdv-btn-secondaire" href="/reserver/">
          Prendre un rendez-vous
        </a>
      </div>
    );
  }

  if (etat === "annule") {
    return (
      <div className="rdv-card rdv-confirme">
        <h2 className="rdv-confirme-titre">Rendez-vous annulé</h2>
        <p className="rdv-note">
          Le créneau est de nouveau disponible pour d'autres élèves. Le professeur est prévenu.
        </p>
        <a className="rdv-btn rdv-btn-primaire" href="/reserver/">
          Choisir un autre créneau
        </a>
      </div>
    );
  }

  if (!reservation || !prof) return null;

  return (
    <section className="rdv-card">
      <div className="rdv-recap">
        <div className="rdv-recap-ligne">
          <strong>{dateLongue(reservation.date)}</strong>
        </div>
        <div className="rdv-recap-ligne">
          {reservation.heure} – {ajouterMinutes(reservation.heure, reservation.duree)} ·{" "}
          {reservation.duree} minutes de conversation{avecProfesseur(prof)}
        </div>
        {prof.lieu && <div className="rdv-recap-ligne rdv-note">{prof.lieu}</div>}
      </div>

      <dl className="rdv-details">
        <div>
          <dt>Réservé au nom de</dt>
          <dd>
            {reservation.prenom} {reservation.nom}
          </dd>
        </div>
        <div>
          <dt>Email</dt>
          <dd>{reservation.email}</dd>
        </div>
        {reservation.telephone && (
          <div>
            <dt>Téléphone</dt>
            <dd>{reservation.telephone}</dd>
          </div>
        )}
        {reservation.niveau && (
          <div>
            <dt>Niveau</dt>
            <dd>{reservation.niveau}</dd>
          </div>
        )}
        {reservation.message && (
          <div>
            <dt>Objectif</dt>
            <dd>{reservation.message}</dd>
          </div>
        )}
      </dl>

      {message && <div className="rdv-alerte">{message}</div>}

      <div className="rdv-actions">
        <button
          className="rdv-btn rdv-btn-primaire"
          onClick={() => telechargerIcs(reservation, prof, "Europe/Paris")}
        >
          Ajouter à mon calendrier
        </button>
        {confirmation ? (
          <button className="rdv-btn rdv-btn-danger" onClick={annuler} disabled={envoi}>
            {envoi ? "Annulation…" : "Confirmer l'annulation"}
          </button>
        ) : (
          <button className="rdv-btn rdv-btn-secondaire" onClick={() => setConfirmation(true)}>
            Annuler ce rendez-vous
          </button>
        )}
      </div>
    </section>
  );
}
