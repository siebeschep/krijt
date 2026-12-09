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

## Twee gescheiden omgevingen

| | Demo | School (productie) |
|---|---|---|
| Website | krijt-school.netlify.app | krijt-app.netlify.app (nog te koppelen) |
| Database | Supabase-project `krijt` | Supabase-project `krijt-productie` |
| Gegevens | fictieve demo-school | leeg, enkel een eerste directie-account |
| Demo-knoppen | ja (`VITE_DEMO` niet gezet) | nee (`VITE_DEMO=0`) |

De demo-accounts bestaan alleen in de demo-database en kunnen dus nooit aan echte schooldata.
Het schema voor een nieuwe omgeving staat in `supabase/schema.sql`, de functie voor accountbeheer in `supabase/functions/gebruikers`.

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

Zonder instellingen gebruikt de app de demo-database. Voor een andere omgeving zet je `VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY` en `VITE_DEMO=0` in een `.env`-bestand of in de omgevingsvariabelen van Netlify (zie `.env.example`).

## Online zetten

Netlify bouwt automatisch bij elke push naar `main` (instellingen in `netlify.toml`).

## Toegankelijkheid en kwaliteit

- Toetsenbord: sneltoets Ctrl K (zoeken), 1–8 (menu), Esc sluit vensters en de focus keert terug.
- Labels, foutmeldingen en statusmeldingen worden door schermlezers voorgelezen; status nooit alleen met kleur.
- Afgeschermde portal: `noindex` en `robots.txt`.
