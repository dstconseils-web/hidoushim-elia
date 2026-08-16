import type { Metadata } from "next";
import EspaceProf from "./EspaceProf";

export const metadata: Metadata = {
  title: "Espace professeur",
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
        Vos disponibilités, vos congés et vos rendez-vous. Toute modification est visible
        immédiatement par les élèves.
      </p>
      <EspaceProf />
    </>
  );
}
