"use client";

import { useEffect, useState } from "react";
import {
  JOURS_LONGS,
  Plage,
  Reglages,
  Reservation,
  ajouterMinutes,
  api,
  capitaliser,
  dateLongue,
} from "@/lib/rdv";

const ORDRE_JOURS = [1, 2, 3, 4, 5, 6, 0]; // lundi → dimanche
const CLE_SESSION = "rdv-admin-cle";

type Donnees = {
  reglages: Reglages;
  rendezVous: Reservation[];
  aujourdhui: string;
  emailConfigure: boolean;
};

type Onglet = "rdv" | "planning" | "exceptions" | "fiche";

export default function EspaceProf() {
  const [cle, setCle] = useState("");
  const [connecte, setConnecte] = useState(false);
  const [donnees, setDonnees] = useState<Donnees | null>(null);
  const [reglages, setReglages] = useState<Reglages | null>(null);
  const [onglet, setOnglet] = useState<Onglet>("rdv");
  const [erreur, setErreur] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [occupe, setOccupe] = useState(false);

  const charger = async (motDePasse: string) => {
    setOccupe(true);
    setErreur(null);
    try {
      const data = await api<Donnees>("/api/admin", { headers: { "x-admin-key": motDePasse } });
      setDonnees(data);
      setReglages(data.reglages);
      setConnecte(true);
      sessionStorage.setItem(CLE_SESSION, motDePasse);
    } catch (e: any) {
      setErreur(e.message);
      setConnecte(false);
      sessionStorage.removeItem(CLE_SESSION);
    } finally {
      setOccupe(false);
    }
  };

  useEffect(() => {
    const sauvegarde = sessionStorage.getItem(CLE_SESSION);
    if (sauvegarde) {
      setCle(sauvegarde);
      charger(sauvegarde);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const envoyer = async (corps: Record<string, unknown>, succes: string) => {
    setOccupe(true);
    setErreur(null);
    setInfo(null);
    try {
      await api("/api/admin", {
        method: "POST",
        headers: { "x-admin-key": cle },
        body: JSON.stringify(corps),
      });
      await charger(cle);
      setInfo(succes);
    } catch (e: any) {
      setErreur(e.message);
    } finally {
      setOccupe(false);
    }
  };

  if (!connecte) {
    return (
      <section className="rdv-card rdv-login">
        <h2 className="rdv-fiche-nom">Espace professeur</h2>
        <p className="rdv-note">
          Entrez le mot de passe défini dans la variable d'environnement <code>ADMIN_PASSWORD</code>.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            charger(cle);
          }}
        >
          <label>
            Mot de passe
            <input
              type="password"
              value={cle}
              onChange={(e) => setCle(e.target.value)}
              autoFocus
              autoComplete="current-password"
            />
          </label>
          {erreur && <div className="rdv-alerte">{erreur}</div>}
          <button className="rdv-btn rdv-btn-primaire" type="submit" disabled={occupe || !cle}>
            {occupe ? "Vérification…" : "Entrer"}
          </button>
        </form>
      </section>
    );
  }

  if (!donnees || !reglages) return <div className="rdv-card rdv-vide">Chargement…</div>;

  const aVenir = donnees.rendezVous.filter((r) => r.date >= donnees.aujourdhui);
  const passes = donnees.rendezVous.filter((r) => r.date < donnees.aujourdhui).reverse();

  return (
    <div className="rdv">
      <nav className="rdv-onglets">
        {(
          [
            ["rdv", `Rendez-vous (${aVenir.length})`],
            ["planning", "Mon planning"],
            ["exceptions", "Congés & exceptions"],
            ["fiche", "Ma fiche"],
          ] as [Onglet, string][]
        ).map(([id, libelle]) => (
          <button
            key={id}
            className={`rdv-onglet${onglet === id ? " actif" : ""}`}
            onClick={() => {
              setOnglet(id);
              setInfo(null);
            }}
          >
            {libelle}
          </button>
        ))}
      </nav>

      {erreur && <div className="rdv-alerte">{erreur}</div>}
      {info && <div className="rdv-succes">{info}</div>}

      {onglet === "rdv" && (
        <ListeRendezVous
          aVenir={aVenir}
          passes={passes}
          occupe={occupe}
          onAnnuler={(id) => envoyer({ action: "annuler", id }, "Rendez-vous annulé.")}
        />
      )}

      {onglet === "planning" && (
        <Planning
          reglages={reglages}
          setReglages={setReglages}
          occupe={occupe}
          onEnregistrer={() =>
            envoyer({ action: "reglages", reglages }, "Planning enregistré. Les élèves le voient déjà.")
          }
        />
      )}

      {onglet === "exceptions" && (
        <Exceptions
          reglages={reglages}
          setReglages={setReglages}
          occupe={occupe}
          onEnregistrer={() => envoyer({ action: "reglages", reglages }, "Exceptions enregistrées.")}
        />
      )}

      {onglet === "fiche" && (
        <Fiche
          reglages={reglages}
          setReglages={setReglages}
          emailConfigure={donnees.emailConfigure}
          occupe={occupe}
          onEnregistrer={() => envoyer({ action: "reglages", reglages }, "Fiche mise à jour.")}
        />
      )}
    </div>
  );
}

/* ── Onglet : rendez-vous ──────────────────────────────────── */

function ListeRendezVous({
  aVenir,
  passes,
  occupe,
  onAnnuler,
}: {
  aVenir: Reservation[];
  passes: Reservation[];
  occupe: boolean;
  onAnnuler: (id: string) => void;
}) {
  const [aConfirmer, setAConfirmer] = useState<string | null>(null);
  const [voirPasses, setVoirPasses] = useState(false);

  const ligne = (r: Reservation, passe: boolean) => (
    <li key={r.id} className={`rdv-item${passe ? " passe" : ""}`}>
      <div className="rdv-item-quand">
        <strong>{dateLongue(r.date)}</strong>
        <span>
          {r.heure} – {ajouterMinutes(r.heure, r.duree)}
        </span>
      </div>
      <div className="rdv-item-qui">
        <strong>
          {r.prenom} {r.nom}
        </strong>
        <a href={`mailto:${r.email}`}>{r.email}</a>
        {r.telephone && <span>{r.telephone}</span>}
        {r.niveau && <span className="parsha-tag">{r.niveau}</span>}
      </div>
      {r.message && <p className="rdv-item-message">« {r.message} »</p>}
      {!passe &&
        (aConfirmer === r.id ? (
          <div className="rdv-actions">
            <button
              className="rdv-btn rdv-btn-danger"
              disabled={occupe}
              onClick={() => onAnnuler(r.id)}
            >
              Confirmer l'annulation
            </button>
            <button className="rdv-lien" onClick={() => setAConfirmer(null)}>
              Garder
            </button>
          </div>
        ) : (
          <button className="rdv-lien" onClick={() => setAConfirmer(r.id)}>
            Annuler ce rendez-vous
          </button>
        ))}
    </li>
  );

  return (
    <section className="rdv-card">
      <h2 className="section-title">À venir</h2>
      {aVenir.length === 0 ? (
        <p className="rdv-vide">Aucun rendez-vous à venir.</p>
      ) : (
        <ul className="rdv-liste">{aVenir.map((r) => ligne(r, false))}</ul>
      )}

      {passes.length > 0 && (
        <>
          <button className="rdv-lien" onClick={() => setVoirPasses((v) => !v)}>
            {voirPasses ? "Masquer" : `Voir les ${passes.length} rendez-vous passés`}
          </button>
          {voirPasses && <ul className="rdv-liste">{passes.map((r) => ligne(r, true))}</ul>}
        </>
      )}
    </section>
  );
}

/* ── Onglet : planning hebdomadaire ────────────────────────── */

function EditeurPlages({
  plages,
  onChange,
}: {
  plages: Plage[];
  onChange: (p: Plage[]) => void;
}) {
  const modifier = (i: number, champ: keyof Plage, valeur: string) =>
    onChange(plages.map((p, k) => (k === i ? { ...p, [champ]: valeur } : p)));

  return (
    <div className="rdv-plages">
      {plages.map((plage, i) => (
        <div className="rdv-plage" key={i}>
          <input
            type="time"
            step={900}
            value={plage.debut}
            onChange={(e) => modifier(i, "debut", e.target.value)}
          />
          <span>→</span>
          <input
            type="time"
            step={900}
            value={plage.fin}
            onChange={(e) => modifier(i, "fin", e.target.value)}
          />
          <button
            className="rdv-supprimer"
            type="button"
            aria-label="Supprimer la plage"
            onClick={() => onChange(plages.filter((_, k) => k !== i))}
          >
            ×
          </button>
        </div>
      ))}
      <button
        className="rdv-lien"
        type="button"
        onClick={() => onChange([...plages, { debut: "18:00", fin: "20:00" }])}
      >
        + Ajouter une plage
      </button>
    </div>
  );
}

function Planning({
  reglages,
  setReglages,
  occupe,
  onEnregistrer,
}: {
  reglages: Reglages;
  setReglages: (r: Reglages) => void;
  occupe: boolean;
  onEnregistrer: () => void;
}) {
  const majJour = (jour: number, plages: Plage[]) =>
    setReglages({ ...reglages, semaine: { ...reglages.semaine, [jour]: plages } });

  return (
    <section className="rdv-card">
      <h2 className="section-title">Semaine type</h2>
      <p className="rdv-note">
        Les créneaux sont découpés automatiquement selon la durée choisie. Un jour sans plage
        n'apparaît pas dans le calendrier des élèves.
      </p>

      <div className="rdv-semaine">
        {ORDRE_JOURS.map((jour) => (
          <div className="rdv-jour-bloc" key={jour}>
            <div className="rdv-jour-nom">{capitaliser(JOURS_LONGS[jour])}</div>
            <EditeurPlages
              plages={reglages.semaine[jour] || []}
              onChange={(p) => majJour(jour, p)}
            />
          </div>
        ))}
      </div>

      <h2 className="section-title">Réglages</h2>
      <div className="rdv-form-ligne">
        <label>
          Durée d'un créneau (minutes)
          <input
            type="number"
            min={10}
            max={240}
            step={5}
            value={reglages.dureeCreneau}
            onChange={(e) =>
              setReglages({ ...reglages, dureeCreneau: Number(e.target.value) || 30 })
            }
          />
        </label>
        <label>
          Préavis minimum (heures)
          <input
            type="number"
            min={0}
            max={720}
            value={reglages.preavisHeures}
            onChange={(e) =>
              setReglages({ ...reglages, preavisHeures: Number(e.target.value) || 0 })
            }
          />
        </label>
        <label>
          Réservable jusqu'à (jours)
          <input
            type="number"
            min={1}
            max={180}
            value={reglages.horizonJours}
            onChange={(e) =>
              setReglages({ ...reglages, horizonJours: Number(e.target.value) || 30 })
            }
          />
        </label>
      </div>

      <button className="rdv-btn rdv-btn-primaire" onClick={onEnregistrer} disabled={occupe}>
        {occupe ? "Enregistrement…" : "Enregistrer le planning"}
      </button>
    </section>
  );
}

/* ── Onglet : congés et ouvertures exceptionnelles ─────────── */

function Exceptions({
  reglages,
  setReglages,
  occupe,
  onEnregistrer,
}: {
  reglages: Reglages;
  setReglages: (r: Reglages) => void;
  occupe: boolean;
  onEnregistrer: () => void;
}) {
  const [dateFermee, setDateFermee] = useState("");
  const [dateSpeciale, setDateSpeciale] = useState("");

  const ajouterFerme = () => {
    if (!dateFermee || reglages.joursFermes.includes(dateFermee)) return;
    setReglages({ ...reglages, joursFermes: [...reglages.joursFermes, dateFermee].sort() });
    setDateFermee("");
  };

  const ajouterSpecial = () => {
    if (!dateSpeciale || reglages.joursSpeciaux[dateSpeciale]) return;
    setReglages({
      ...reglages,
      joursSpeciaux: {
        ...reglages.joursSpeciaux,
        [dateSpeciale]: [{ debut: "10:00", fin: "12:00" }],
      },
    });
    setDateSpeciale("");
  };

  return (
    <section className="rdv-card">
      <h2 className="section-title">Jours fermés</h2>
      <p className="rdv-note">
        Congés, fêtes, imprévus : la journée disparaît du calendrier, même si la semaine type
        prévoit des plages.
      </p>
      <div className="rdv-ajout">
        <input type="date" value={dateFermee} onChange={(e) => setDateFermee(e.target.value)} />
        <button className="rdv-btn rdv-btn-secondaire" onClick={ajouterFerme} type="button">
          Fermer cette journée
        </button>
      </div>
      {reglages.joursFermes.length === 0 ? (
        <p className="rdv-vide">Aucun jour fermé.</p>
      ) : (
        <ul className="rdv-puces">
          {reglages.joursFermes.map((d) => (
            <li key={d}>
              <span>{dateLongue(d)}</span>
              <button
                className="rdv-supprimer"
                type="button"
                aria-label="Retirer"
                onClick={() =>
                  setReglages({
                    ...reglages,
                    joursFermes: reglages.joursFermes.filter((x) => x !== d),
                  })
                }
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}

      <h2 className="section-title">Ouvertures exceptionnelles</h2>
      <p className="rdv-note">
        Des horaires différents pour une date précise. Ils remplacent la semaine type ce jour-là.
      </p>
      <div className="rdv-ajout">
        <input type="date" value={dateSpeciale} onChange={(e) => setDateSpeciale(e.target.value)} />
        <button className="rdv-btn rdv-btn-secondaire" onClick={ajouterSpecial} type="button">
          Ajouter une date
        </button>
      </div>
      {Object.keys(reglages.joursSpeciaux).length === 0 ? (
        <p className="rdv-vide">Aucune ouverture exceptionnelle.</p>
      ) : (
        <div className="rdv-semaine">
          {Object.keys(reglages.joursSpeciaux)
            .sort()
            .map((date) => (
              <div className="rdv-jour-bloc" key={date}>
                <div className="rdv-jour-nom">
                  {dateLongue(date)}
                  <button
                    className="rdv-supprimer"
                    type="button"
                    aria-label="Retirer cette date"
                    onClick={() => {
                      const copie = { ...reglages.joursSpeciaux };
                      delete copie[date];
                      setReglages({ ...reglages, joursSpeciaux: copie });
                    }}
                  >
                    ×
                  </button>
                </div>
                <EditeurPlages
                  plages={reglages.joursSpeciaux[date]}
                  onChange={(p) =>
                    setReglages({
                      ...reglages,
                      joursSpeciaux: { ...reglages.joursSpeciaux, [date]: p },
                    })
                  }
                />
              </div>
            ))}
        </div>
      )}

      <button className="rdv-btn rdv-btn-primaire" onClick={onEnregistrer} disabled={occupe}>
        {occupe ? "Enregistrement…" : "Enregistrer les exceptions"}
      </button>
    </section>
  );
}

/* ── Onglet : fiche publique ───────────────────────────────── */

function Fiche({
  reglages,
  setReglages,
  emailConfigure,
  occupe,
  onEnregistrer,
}: {
  reglages: Reglages;
  setReglages: (r: Reglages) => void;
  emailConfigure: boolean;
  occupe: boolean;
  onEnregistrer: () => void;
}) {
  const maj = (champ: string, valeur: string) =>
    setReglages({ ...reglages, professeur: { ...reglages.professeur, [champ]: valeur } });

  return (
    <section className="rdv-card">
      <h2 className="section-title">Ce que voient les élèves</h2>
      <div className="rdv-form">
        <div className="rdv-form-ligne">
          <label>
            Nom affiché (facultatif)
            <input
              value={reglages.professeur.nom}
              onChange={(e) => maj("nom", e.target.value)}
              placeholder="Laissez vide pour rester anonyme"
            />
          </label>
          <label>
            Fonction
            <input
              value={reglages.professeur.fonction}
              onChange={(e) => maj("fonction", e.target.value)}
            />
          </label>
        </div>
        <label>
          Accroche
          <input
            value={reglages.professeur.accroche}
            onChange={(e) => maj("accroche", e.target.value)}
          />
        </label>
        <label>
          Présentation
          <textarea
            rows={4}
            value={reglages.professeur.bio}
            onChange={(e) => maj("bio", e.target.value)}
          />
        </label>
        <div className="rdv-form-ligne">
          <label>
            Lieu / modalité
            <input value={reglages.professeur.lieu} onChange={(e) => maj("lieu", e.target.value)} />
          </label>
          <label>
            Tarif (laisser vide si gratuit)
            <input
              value={reglages.professeur.tarif}
              onChange={(e) => maj("tarif", e.target.value)}
            />
          </label>
        </div>
        <label>
          Email de notification
          <input
            type="email"
            value={reglages.emailNotification}
            onChange={(e) => setReglages({ ...reglages, emailNotification: e.target.value })}
          />
        </label>
        <p className="rdv-note">
          {emailConfigure
            ? "Un email est envoyé à cette adresse à chaque réservation ou annulation."
            : "L'envoi d'emails est inactif : ajoutez la variable RESEND_API_KEY dans Netlify pour l'activer. Les rendez-vous restent visibles dans l'onglet « Rendez-vous »."}
        </p>
      </div>

      <button className="rdv-btn rdv-btn-primaire" onClick={onEnregistrer} disabled={occupe}>
        {occupe ? "Enregistrement…" : "Enregistrer la fiche"}
      </button>
    </section>
  );
}
