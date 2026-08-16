import type { Metadata } from "next";
import EspaceProf from "./EspaceProf";
import { NOM_PROJET } from "@/lib/rdv";

export const metadata: Metadata = {
  title: `Espace professeur — ${NOM_PROJET}`,
  description: "Gestion du calendrier et des rendez-vous.",
  robots: { index: false, follow: false },
};

export default function EspaceProfPage() {
  return (
    <>
      <div className="breadcrumb">
        <a href="/">Accueil</a>
        <span>›</span>
        Espace professeur
      </div>
      <h1 className="page-title">Mon calendrier</h1>
      <p className="page-subtitle">
        {NOM_PROJET} — vos disponibilités, vos congés et vos rendez-vous. Toute modification est
        visible immédiatement par les élèves.
      </p>
      <EspaceProf />
    </>
  );
}
