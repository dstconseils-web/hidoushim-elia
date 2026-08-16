# Hidoushim d'Elia

Site personnel d'Elia : publication de hidoushim classés par Parasha et par titre,
et **« Je parle l'hébreu »**, la prise de rendez-vous en ligne (façon Doctolib) pour
des conversations en hébreu de 30 minutes.

## Stack technique

- **Next.js 14** (App Router) — choisi pour sa génération statique native, le routing basé sur le système de fichiers, et l'excellent support TypeScript.
- **Markdown + gray-matter** — les hidoushim sont des fichiers `.md` avec front-matter YAML.
- **CSS pur** — pas de dépendance Tailwind, style sobre et lisible.
- **Export statique** — le site se compile en fichiers HTML statiques, déployables sur Vercel, Netlify, ou tout hébergement.
- **Netlify Functions + Netlify Blobs** — la partie réservation a besoin d'écrire quelque part : quatre petites fonctions serveur et un store clé/valeur fourni par Netlify, sans base de données à administrer.

## Structure du projet

```
hidoushim-site/
├── app/
│   ├── layout.tsx              # Layout global (nav + footer)
│   ├── globals.css             # Styles globaux
│   ├── page.tsx                # Accueil
│   ├── parasha/
│   │   ├── page.tsx            # Liste des 54 parachiot
│   │   └── [slug]/page.tsx     # Hidoushim d'une parsha
│   ├── titres/
│   │   └── page.tsx            # Tous les titres
│   ├── reserver/               # Prise de rendez-vous (élève)
│   ├── rendez-vous/            # Consultation / annulation d'un rendez-vous
│   ├── espace-prof/            # Espace professeur (planning + rendez-vous)
│   ├── hidoush/
│   │   └── [slug]/page.tsx     # Détail d'un hidoush
│   └── a-propos/
│       └── page.tsx            # Page à propos
├── content/
│   └── hidoushim/              # ← Elia dépose ses fichiers .md ici
│       ├── pourquoi-le-monde-commence-par-beth.md
│       ├── noah-patience-epreuve.md
│       └── sens-profond-epreuve-avraham.md
├── lib/
│   ├── parshiot.ts             # Liste des 54 parachiot
│   ├── hidoushim.ts            # Lecture et parsing des fichiers Markdown
│   ├── markdown.ts             # Conversion Markdown → HTML
│   └── rdv.ts                  # Types, dates et appels API de la réservation
├── netlify/
│   ├── functions/              # API : availability, book, booking, admin
│   └── shared/booking.mjs      # Logique métier (créneaux, stockage, règles)
├── tests/
│   └── booking.test.mjs        # Tests d'intégration de la réservation
├── package.json
├── tsconfig.json
└── next.config.js
```

## Routing

| URL | Page |
|-----|------|
| `/` | Accueil (intro + derniers hidoushim) |
| `/parasha` | Liste des 54 parachiot par Sefer |
| `/parasha/[slug]` | Hidoushim d'une parsha spécifique |
| `/titres` | Tous les hidoushim (tri par date ou alphabétique) |
| `/hidoush/[slug]` | Détail d'un hidoush |
| `/a-propos` | Mini-bio + disclaimer |
| `/reserver` | « Je parle l'hébreu » : calendrier des créneaux + réservation |
| `/rendez-vous?id=…&jeton=…` | L'élève consulte ou annule son rendez-vous |
| `/espace-prof` | Espace privé du professeur (mot de passe) |

## Comment publier un hidoush

1. Créer un fichier `.md` dans `content/hidoushim/`
2. Ajouter le front-matter :

```md
---
title: "Mon titre de hidoush"
slug: "mon-titre-de-hidoush"
parasha: "Berechit"
date: "2026-02-14"
tags: ["optionnel"]
---

Contenu du hidoush en Markdown...
```

3. Le champ `parasha` doit correspondre exactement à un nom de la liste (ex: "Berechit", "Noa'h", "Lekh Lekha"...).
4. Relancer `npm run build` ou, en dev, le rechargement est automatique.

## Installation et lancement

```bash
npm install
npm run dev      # Développement (http://localhost:3000)
npm run build    # Build statique
npm run start    # Servir le build
```

## Déploiement

Le site est configuré en `output: "export"` (fichiers statiques). Déployez le dossier `out/` sur Vercel, Netlify, GitHub Pages, ou tout hébergement statique.


---

# Je parle l'hébreu

Une conversation en hébreu de 30 minutes, réservable en ligne. Le professeur tient
son calendrier à jour depuis `/espace-prof`, et **toute modification est visible
immédiatement** par les visiteurs : même source de données des deux côtés.

## Comment ça marche

| Côté élève | Côté professeur |
|---|---|
| `/reserver` affiche la semaine, un jour par colonne, avec les créneaux encore libres | `/espace-prof` → **Mon planning** : les plages horaires de la semaine type |
| Un clic sur un horaire ouvre le formulaire (prénom, nom, email, niveau, objectif) | **Congés & exceptions** : fermer un jour, ou ouvrir des horaires particuliers à une date |
| La confirmation donne un lien personnel et un fichier `.ics` | **Rendez-vous** : la liste des réservations, avec annulation |
| Ce lien (`/rendez-vous?id=…&jeton=…`) permet d'annuler | **Ma fiche** : nom, présentation, lieu, tarif affichés aux élèves |

Règles appliquées côté serveur, jamais seulement dans le navigateur :

- un créneau déjà pris disparaît du calendrier ;
- deux réservations simultanées sur le même horaire : une seule passe, l'autre reçoit un message clair ;
- préavis minimum (12 h par défaut) et horizon de réservation (30 jours par défaut) configurables ;
- une annulation, par l'élève ou par le professeur, libère aussitôt le créneau.

Toutes les heures sont celles du professeur (`Europe/Paris` par défaut) : elles sont
stockées et affichées telles quelles, sans conversion selon l'appareil du visiteur.

## API

| Route | Rôle |
|---|---|
| `GET /api/availability?from=…&jours=7` | Créneaux libres, jour par jour, + fiche du professeur |
| `POST /api/book` | Réserve un créneau (409 s'il vient d'être pris) |
| `GET` / `POST /api/booking` | Consultation et annulation par l'élève (id + jeton) |
| `GET` / `POST /api/admin` | Espace professeur (en-tête `x-admin-key`) |

Les données vivent dans un store Netlify Blobs nommé `reservations` :
`settings.json` pour les réglages, `creneaux/<date>T<heure>/…` pour les rendez-vous,
`annulations/…` pour l'historique.

## Configuration Netlify

Dans **Site configuration → Environment variables** :

| Variable | Obligatoire | Rôle |
|---|---|---|
| `ADMIN_PASSWORD` | oui | Mot de passe de `/espace-prof`. Sans elle, l'espace professeur répond « non configuré ». |
| `RESEND_API_KEY` | non | Active l'email de notification à chaque réservation/annulation (compte [Resend](https://resend.com)). |
| `TEACHER_EMAIL` | non | Destinataire par défaut des notifications (sinon celui saisi dans **Ma fiche**). |
| `MAIL_FROM` | non | Expéditeur des emails, si un domaine est vérifié chez Resend. |

Netlify Blobs ne demande aucune configuration : le store est créé au premier usage.

## Développement local

```bash
npm install
npm test              # tests d'intégration de la réservation (node --test)
npx netlify dev       # site + fonctions + store local, sur http://localhost:8888
```

`npm run dev` lance uniquement Next.js : les pages s'affichent, mais les appels
`/api/*` échouent puisque les fonctions ne tournent pas. Pour tester la réservation
en local, il faut `netlify dev` (avec `ADMIN_PASSWORD` dans un fichier `.env`).
