// Onderdelen en rechten van het beheer (zonder neveneffecten, ook voor het platform)
export type Niveau = 'bekijken' | 'aanpassen'
export type Onderdeel = 'accounts' | 'leerkrachten' | 'rooster' | 'klassen' | 'rapporten' | 'vakanties' | 'activiteiten'
  | 'lesonderwerpen' | 'prikbord' | 'examens' | 'afwezigheden'
export type Rechten = Partial<Record<Onderdeel | 'rollen', Niveau>>

/** Onderdelen van het beheer, in de volgorde van de beheer-app */
export const ONDERDELEN: { id: Onderdeel; label: string; uitleg: string }[] = [
  { id: 'accounts', label: 'Accounts', uitleg: 'Accounts maken, rollen en klassen instellen, startwachtwoorden' },
  { id: 'leerkrachten', label: 'Leerkrachten', uitleg: 'Leerkrachten, hun vakken en accounts' },
  { id: 'klassen', label: 'Klassen en vakken', uitleg: 'Klassen, vakken, lesgroepen en klastitularissen' },
  { id: 'rooster', label: 'Lessenrooster', uitleg: 'Weekrooster, lesuren, pauzes en roosterwijzigingen' },
  { id: 'vakanties', label: 'Vakanties', uitleg: 'Vakanties en vrije dagen' },
  { id: 'activiteiten', label: 'Activiteiten', uitleg: 'Uitstappen en activiteiten' },
  { id: 'prikbord', label: 'Prikbord', uitleg: 'Berichten op het prikbord' },
  { id: 'examens', label: 'Examens', uitleg: 'Examenperiodes, examenrooster en toezichten' },
  { id: 'afwezigheden', label: 'Afwezigheden', uitleg: 'Afwezigheden invoeren en wettigen' },
  { id: 'rapporten', label: 'Rapporten', uitleg: 'Rapportperiodes, rapporten bekijken en openzetten' },
  { id: 'lesonderwerpen', label: 'Lesonderwerpen', uitleg: 'Overzicht van wat er in de lessen gezien werd' },
]

