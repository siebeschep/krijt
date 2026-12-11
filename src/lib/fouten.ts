// Zonder neveneffecten: ook bruikbaar in het platform (dat een eigen aanmelding heeft).

/** Gooit een nette fout als Supabase er één teruggeeft. */
export function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(vertaalFout(res.error.message))
  return res.data
}

export function vertaalFout(m: string) {
  if (/Invalid login credentials/i.test(m)) return 'E-mail of wachtwoord klopt niet.'
  if (/row-level security|permission denied/i.test(m)) return 'Je hebt hier geen toegang toe.'
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Geen verbinding. Controleer je internet.'
  return m
}
