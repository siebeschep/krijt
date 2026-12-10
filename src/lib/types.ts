export type Rol = 'leerling' | 'leerkracht' | 'ouder' | 'admin'
export type ItemType = 'taak' | 'toets' | 'meebrengen' | 'info'

export interface Profiel {
  id: string
  voornaam: string
  achternaam: string
  rol: Rol
  klas_id: string | null
  kleur: string
  studie_voorkeur: Record<string, number>
}
export interface Klas { id: string; naam: string; richting: string | null }
export interface Vak { id: string; naam: string; kort: string; kleur: string; /** zoals bewaard (kleur past zich aan in donkere modus) */ kleur_echt?: string }
export interface Lesgroep { id: string; vak_id: string; klas_id: string }
/** Leerkracht met of zonder account (profiel_id = gekoppeld account). */
export interface Leerkracht { id: string; voornaam: string; achternaam: string; profiel_id: string | null }
export interface RoosterSlot { id: string; lesgroep_id: string; weekdag: number; lesuur: number; lokaal: string | null }
export interface Lesuur { nummer: number; begin: string; einde: string }
export type WijzigingSoort = 'vervalt' | 'wijziging' | 'extra'
export interface Roosterwijziging {
  id: string
  datum: string
  lesgroep_id: string
  lesuur: number
  soort: WijzigingSoort
  lokaal: string | null
  vervanger_id: string | null
  opmerking: string | null
  /** wijzigingen die samen (voor een periode) zijn ingepland */
  reeks?: string | null
  /** een verplaatste les: 'vervalt' en 'extra' met dezelfde koppel */
  koppel?: string | null
  /** niet in de databank: de les valt weg door deze activiteit */
  activiteit_id?: string
}

/** Waarover een les gaat, door de leerkracht ingevuld. */
export interface Lesonderwerp {
  id: string
  lesgroep_id: string
  datum: string
  lesuur: number
  onderwerp: string
}

export interface AgendaItem {
  id: string
  lesgroep_id: string
  type: ItemType
  titel: string
  beschrijving: string | null
  datum: string
  lesuur: number | null
  studietijd: number | null
  auteur_id: string | null
  created_at: string
}
export interface ItemStatus { item_id: string; leerling_id: string; klaar: boolean }

export interface Score { evaluatie_id: string; leerling_id: string; score: number | null; opmerking: string | null }
export interface Evaluatie {
  id: string
  lesgroep_id: string
  titel: string
  datum: string
  max_score: number
  periode: string
  gepubliceerd: boolean
  /** DW = dagelijks werk, PW = proefwerk (examen) */
  /** DW = dagelijks werk, PW = proefwerk, FO = formatief (telt niet mee) */
  soort?: 'DW' | 'PW' | 'FO'
  /** commentaar voor de hele klas */
  commentaar?: string | null
  scores: Score[]
}

export interface Rapportperiode {
  id: string
  naam: string
  schooljaar: string
  van: string
  tot: string
  met_pw: boolean
  dw_gewicht: number
  jaartotaal: boolean
  volgorde: number
}

export interface Afwezigheid {
  id: string
  leerling_id: string
  datum: string
  lesuur: number | null
  soort: 'afwezig' | 'te_laat'
  reden: 'ziek' | 'doktersattest' | 'familiaal' | 'andere' | null
  status: 'gemeld' | 'gewettigd' | 'ongewettigd'
  bron: 'leerkracht' | 'ouder' | 'directie'
  opmerking: string | null
  bijlage: string | null
  gemeld_door: string | null
  created_at: string
}

export interface Bericht {
  id: string
  afzender_id: string
  onderwerp: string
  inhoud: string
  antwoord_op: string | null
  draad_id: string
  created_at: string
}
export interface InboxRij {
  bericht_id: string
  gelezen_op: string | null
  gearchiveerd: boolean
  bericht: Bericht
}

export interface Materiaal {
  id: string
  lesgroep_id: string
  map: string
  titel: string
  type: 'bestand' | 'link' | 'notitie'
  url: string | null
  pad: string | null
  inhoud: string | null
  auteur_id: string | null
  created_at: string
  map_id: string | null
  les_datum: string | null
  les_uur: number | null
  grootte: number | null
  mime: string | null
  /** niet zichtbaar voor leerlingen en ouders */
  verborgen?: boolean
  volgorde?: number | null
}
export interface Prikbordpost {
  id: string
  titel: string
  inhoud: string
  doelgroep: Rol[]
  vastgepind: boolean
  auteur_id: string | null
  created_at: string
}
export interface Studiesessie {
  id: string
  leerling_id: string
  item_id: string | null
  datum: string
  minuten: number
  klaar: boolean
  /** zelf ingepland of aangepast: blijft staan bij opnieuw plannen */
  handmatig?: boolean
  titel?: string | null
  lesgroep_id?: string | null
}

export interface Map {
  id: string
  lesgroep_id: string
  ouder_id: string | null
  naam: string
  created_at: string
  verborgen?: boolean
  volgorde?: number | null
}

/** Activiteit tijdens het schooljaar voor een deel van de school (uitstap, sportdag, stage…). */
export interface Activiteit {
  id: string
  naam: string
  van: string
  tot: string
  /** 'HH:MM:SS' of null voor de hele dag */
  begin_tijd: string | null
  eind_tijd: string | null
  plaats: string | null
  uitleg: string | null
  klassen: string[]
  jaren: string[]
  leerlingen: string[]
  /** begeleidende leerkrachten (leerkracht-ids) */
  leerkrachten: string[]
}

/* ───────── Examens ───────── */
export interface Examenperiode { id: string; naam: string; van: string; tot: string; gepubliceerd: boolean; lessen_verbergen: boolean; studietijd: number }
export interface Pauze { van: string; minuten: number }
export interface Examen { id: string; periode_id: string; lesgroep_id: string; datum: string; begin_tijd: string; eind_tijd: string; lokaal: string | null; opmerking: string | null; studietijd: number | null; pauzes?: Pauze[] | null }
export interface Toezicht { id: string; periode_id: string; datum: string; begin_tijd: string; eind_tijd: string; lokaal: string | null; leerkracht_id: string | null; opmerking: string | null }

export interface Vakantie {
  id: string
  naam: string
  van: string
  tot: string
  /** enkel op de eerste dag: pas vrij vanaf dit lesuur (null = hele dag) */
  vanaf_lesuur?: number | null
}

export type Herhaal = 'nooit' | 'dag' | 'week' | '2weken' | 'maand'
export type Antwoord = 'open' | 'ja' | 'nee'
export interface Afspraak {
  id: string
  eigenaar_id: string
  titel: string
  datum: string
  begin_tijd: string | null
  eind_tijd: string | null
  plaats: string | null
  notitie: string | null
  herhaal: Herhaal
  herhaal_tot: string | null
  klassen: string[]
  lesgroepen: string[]
  personen: string[]
}
export interface Genodigde { afspraak_id: string; profiel_id: string; antwoord: Antwoord }
