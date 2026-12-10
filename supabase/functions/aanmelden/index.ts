// Krijt – aanmelden met een gebruikersnaam in plaats van een e-mailadres.
// Zoekt de account bij de gebruikersnaam en meldt aan met het wachtwoord. Het e-mailadres verlaat de server nooit.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const FOUT = "Gebruikersnaam of wachtwoord klopt niet.";
const wacht = (ms: number) => new Promise((r) => setTimeout(r, ms));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Enkel POST" }, 405);
  const start = Date.now();
  // Altijd ongeveer even lang antwoorden, zodat je niet kan afleiden of een gebruikersnaam bestaat
  const nee = async () => { await wacht(Math.max(0, 600 - (Date.now() - start))); return json({ error: FOUT }, 400); };
  try {
    const { gebruikersnaam, wachtwoord } = await req.json();
    const naam = String(gebruikersnaam ?? "").trim().toLowerCase();
    if (!naam || !wachtwoord || naam.length > 30) return nee();
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: rij } = await admin.from("gebruikersnamen").select("profiel_id").eq("naam", naam).maybeSingle();
    if (!rij) return nee();
    const { data: u } = await admin.auth.admin.getUserById(rij.profiel_id);
    if (!u?.user?.email) return nee();
    const anon = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await anon.auth.signInWithPassword({ email: u.user.email, password: String(wachtwoord) });
    if (error || !data.session) return nee();
    return json({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
  } catch {
    return nee();
  }
});
