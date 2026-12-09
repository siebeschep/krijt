# Krijt

Een schoolplatform voor leerlingen, ouders, leerkrachten en directie: agenda, taken en toetsen, punten, berichten, cursusmateriaal en een slimme studieplanner.

## Wat zit erin

| Onderdeel | Leerling | Ouder | Leerkracht | Directie |
|---|---|---|---|---|
| Vandaag (lessen, wat komt eraan, punten, berichten, prikbord) | ✓ | ✓ per kind | ✓ | ✓ + cijfers |
| Agenda (weekrooster met taken, toetsen, meebrengen) | ✓ | ✓ | ✓ + toevoegen | ✓ per klas |
| Taken afvinken | ✓ | lezen | – | – |
| Punten | rapport per vak | rapport per kind | ingeven als spreadsheet | alle vakken |
| Berichten (draadjes, archief, groepen) | ✓ | ✓ | ✓ hele klas | ✓ iedereen |
| Vakken (bestanden, links, notities) | ✓ | ✓ | ✓ delen | ✓ |
| Studieplanner | ✓ | lezen | – | – |
| Beheer (accounts, klassen, vakken, prikbord) | – | – | – | ✓ |

Sneller dan Smartschool: zoeken en springen met **Ctrl K**, menu met toetsen **1–8**, punten ingeven met **Enter** naar de volgende leerling, en nieuwe taken krijgen automatisch de datum en het lesuur van de volgende les.

## Demo

Alle demo-accounts hebben wachtwoord `krijt2026`:

- `leerling@krijt.test` – Mila, 5WEWI
- `ouder@krijt.test` – Koen, ouder van Mila en Vic
- `leerkracht@krijt.test` – An De Smet, wiskunde
- `admin@krijt.test` – Pieter Mertens, directie

## Techniek

- React + Vite + TypeScript, Tailwind CSS, TanStack Query
- Supabase (project `krijt`, regio Parijs): Postgres met Row Level Security per rol, opslag voor bestanden, realtime voor nieuwe berichten
- Edge Function `gebruikers` voor accountbeheer door de directie

Alle toegangsregels zitten in de database: een leerling ziet enkel eigen punten en enkel vrijgegeven evaluaties, een ouder enkel die van de eigen kinderen, een leerkracht enkel de eigen lesgroepen.

## Lokaal draaien

```bash
npm install
npm run dev
```

De Supabase-URL en publishable key staan als standaard in `src/lib/supabase.ts`. Wil je een ander project gebruiken, zet dan `VITE_SUPABASE_URL` en `VITE_SUPABASE_KEY` in een `.env`-bestand (zie `.env.example`).

## Online zetten

Importeer deze repo op [vercel.com/new](https://vercel.com/new). Vercel herkent Vite automatisch; er zijn geen extra instellingen nodig. `vercel.json` zorgt dat alle pagina's werken bij herladen.
