import { BookOpenText, CalendarRange, ClipboardList, FileText, GraduationCap, LayoutDashboard, Megaphone, PartyPopper, School, ShieldCheck, Sun, UserX, Users, type LucideIcon } from 'lucide-react'
import type { Onderdeel } from '../lib/rechten'

export interface Sectie {
  pad: string
  label: string
  uitleg: string
  icoon: LucideIcon
  groep: 'Mensen' | 'School' | 'Onderwijs' | null
  /** welk recht je nodig hebt (null = iedereen met beheerrechten) */
  recht: Onderdeel | 'rollen' | null
}

export const SECTIES: Sectie[] = [
  { pad: '', label: 'Overzicht', uitleg: 'Wat er vandaag speelt en wat nog moet gebeuren.', icoon: LayoutDashboard, groep: null, recht: null },
  { pad: 'accounts', label: 'Accounts', uitleg: 'Accounts maken en aanpassen, rollen, klassen en startwachtwoorden.', icoon: Users, groep: 'Mensen', recht: 'accounts' },
  { pad: 'leerkrachten', label: 'Leerkrachten', uitleg: 'Wie welke vakken geeft, en de koppeling met hun account.', icoon: GraduationCap, groep: 'Mensen', recht: 'leerkrachten' },
  { pad: 'rollen', label: 'Rollen en rechten', uitleg: 'Wie wat mag bekijken of aanpassen in Krijt Beheer.', icoon: ShieldCheck, groep: 'Mensen', recht: 'rollen' },
  { pad: 'klassen', label: 'Klassen en vakken', uitleg: 'Klassen, vakken, lesgroepen en klastitularissen.', icoon: School, groep: 'School', recht: 'klassen' },
  { pad: 'rooster', label: 'Lessenrooster', uitleg: 'Weekrooster, roosterwijzigingen, lesuren en pauzes.', icoon: CalendarRange, groep: 'School', recht: 'rooster' },
  { pad: 'vakanties', label: 'Vakanties', uitleg: 'Vakanties en vrije dagen: dan is er geen les.', icoon: Sun, groep: 'School', recht: 'vakanties' },
  { pad: 'activiteiten', label: 'Activiteiten', uitleg: 'Uitstappen en activiteiten voor klassen, jaren of leerlingen.', icoon: PartyPopper, groep: 'School', recht: 'activiteiten' },
  { pad: 'prikbord', label: 'Prikbord', uitleg: 'Berichten voor leerlingen, ouders of leerkrachten.', icoon: Megaphone, groep: 'School', recht: 'prikbord' },
  { pad: 'examens', label: 'Examens', uitleg: 'Examenperiodes, het examenrooster en toezichten.', icoon: ClipboardList, groep: 'Onderwijs', recht: 'examens' },
  { pad: 'afwezigheden', label: 'Afwezigheden', uitleg: 'Meldingen wettigen en afwezigheden invoeren.', icoon: UserX, groep: 'Onderwijs', recht: 'afwezigheden' },
  { pad: 'rapporten', label: 'Rapporten', uitleg: 'Rapporten bekijken en openzetten, en rapportperiodes instellen.', icoon: FileText, groep: 'Onderwijs', recht: 'rapporten' },
  { pad: 'lesonderwerpen', label: 'Lesonderwerpen', uitleg: 'Wat er in de lessen gezien werd, per klas en vak.', icoon: BookOpenText, groep: 'Onderwijs', recht: 'lesonderwerpen' },
]

export const sectieVan = (pad: string) => SECTIES.find((s) => s.pad === pad.replace(/^\/+/, '').split('/')[0]) ?? SECTIES[0]
