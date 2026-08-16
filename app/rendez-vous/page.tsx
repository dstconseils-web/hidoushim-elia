import type { Metadata } from "next";
import GestionRdv from "./GestionRdv";
import { NOM_PROJET } from "@/lib/rdv";

export const metadata: Metadata = {
  title: `Mon rendez-vous — ${NOM_PROJET}`,
  description: "Consulter ou annuler une conversation en hébreu réservée.",
};

export default function RendezVousPage() {
  return (
    <>
      <div className="breadcrumb">
        <a href="/">Accueil</a>
        <span>›</span>
        Mon rendez-vous
      </div>
      <h1 className="page-title">Mon rendez-vous</h1>
      <p className="page-subtitle">{NOM_PROJET} — récapitulatif et annulation.</p>
      <GestionRdv />
    </>
  );
}
