import type { Metadata } from "next";
import BookingWidget from "./BookingWidget";

export const metadata: Metadata = {
  title: "Réserver une conversation en hébreu",
  description:
    "Choisissez un créneau de 30 minutes pour parler hébreu, en direct, avec un professeur.",
};

export default function ReserverPage() {
  return (
    <>
      <div className="breadcrumb">
        <a href="/">Accueil</a>
        <span>›</span>
        Réserver
      </div>
      <h1 className="page-title">Parler hébreu, 30 minutes</h1>
      <p className="page-subtitle">
        Choisissez le jour et l'heure qui vous arrangent. La confirmation est immédiate.
      </p>
      <BookingWidget />
    </>
  );
}
