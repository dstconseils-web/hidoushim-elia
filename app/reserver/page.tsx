import type { Metadata } from "next";
import BookingWidget from "./BookingWidget";
import { NOM_PROJET, NOM_PROJET_HEBREU } from "@/lib/rdv";

export const metadata: Metadata = {
  title: `${NOM_PROJET} — réserver une conversation`,
  description:
    "Je parle l'hébreu : 30 minutes de conversation en tête-à-tête avec un professeur. " +
    "Choisissez votre créneau, la confirmation est immédiate.",
};

export default function ReserverPage() {
  return (
    <>
      <div className="breadcrumb">
        <a href="/">Accueil</a>
        <span>›</span>
        Réserver
      </div>

      <header className="rdv-marque">
        <div className="rdv-marque-hebreu">{NOM_PROJET_HEBREU}</div>
        <h1 className="rdv-marque-nom">Réserver une conversation</h1>
        <p className="rdv-marque-baseline">
          Trente minutes de conversation, en tête-à-tête. Choisissez le jour et l'heure qui vous
          arrangent : la confirmation est immédiate.
        </p>
      </header>

      <BookingWidget />
    </>
  );
}
