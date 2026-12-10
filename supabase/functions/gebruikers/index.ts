// Krijt – gebruikersbeheer (enkel voor de directie). Controleert zelf de aanmelding.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const ROLLEN = ["leerling", "leerkracht", "ouder", "admin"];
const geldigEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const GEBRUIKERSNAAM = /^[a-z0-9][a-z0-9._-]{2,29}$/;
// Accounts zonder e-mailadres krijgen een intern adres dat nooit gebruikt wordt om te mailen.
const INTERN = ["geen-mail.krijt.invalid", "geen-mail.krijt.local"];
const isIntern = (e?: string | null) => !!e && INTERN.some((d) => e.endsWith("@" + d));

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Enkel POST" }, 405);
  try {
    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Niet aangemeld" }, 401);
    const { data: auth, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !auth.user) return json({ error: "Niet aangemeld" }, 401);
    const { data: me } = await admin.from("profielen").select("rol").eq("id", auth.user.id).maybeSingle();
    if (me?.rol !== "admin") return json({ error: "Enkel voor de directie" }, 403);

    const body = await req.json();

    if (body.actie === "maak") {
      const { email, wachtwoord, voornaam, achternaam, rol, klas_id, kinderen, leerkracht_id } = body;
      const gnaam = String(body.gebruikersnaam ?? "").trim().toLowerCase();
      if (!voornaam) return json({ error: "Vul een voornaam in" }, 400);
      if (!email && !gnaam) return json({ error: "Vul een e-mailadres of een gebruikersnaam in" }, 400);
      if (email && !geldigEmail(String(email).trim())) return json({ error: "Dat is geen geldig e-mailadres" }, 400);
      if (gnaam && !GEBRUIKERSNAAM.test(gnaam)) return json({ error: "Een gebruikersnaam heeft 3 tot 30 tekens: kleine letters, cijfers, punt of streepje" }, 400);
      if (gnaam) {
        const { data: bezet } = await admin.from("gebruikersnamen").select("profiel_id").eq("naam", gnaam).maybeSingle();
        if (bezet) return json({ error: "Deze gebruikersnaam is al bezet" }, 400);
      }
      if (!ROLLEN.includes(rol)) return json({ error: "Ongeldige rol" }, 400);
      if (!wachtwoord || String(wachtwoord).length < 8) return json({ error: "Wachtwoord: minstens 8 tekens" }, 400);
      const maakMet = (adres: string) => admin.auth.admin.createUser({
        email: adres,
        password: wachtwoord,
        email_confirm: true,
        user_metadata: { voornaam, achternaam: achternaam ?? "", nieuw_wachtwoord: true },
        app_metadata: { rol, klas_id: rol === "leerling" && klas_id ? klas_id : "", ...(email ? {} : { zonder_email: true }) },
      });
      let { data, error } = await maakMet(email ? String(email).trim().toLowerCase() : `${crypto.randomUUID()}@${INTERN[0]}`);
      if (error && !email && /invalid/i.test(error.message)) ({ data, error } = await maakMet(`${crypto.randomUUID()}@${INTERN[1]}`));
      if (error) return json({ error: error.message.includes("already") ? "Dit e-mailadres bestaat al" : error.message }, 400);
      // Profiel meteen zelf aanmaken (de rol wordt pas na het aanmaken van het account opgeslagen).
      const { error: pErr } = await admin.from("profielen").upsert(
        { id: data.user!.id, voornaam, achternaam: achternaam ?? "", rol, klas_id: rol === "leerling" && klas_id ? klas_id : null },
        { onConflict: "id", ignoreDuplicates: true },
      );
      if (pErr) {
        await admin.auth.admin.deleteUser(data.user!.id);
        return json({ error: `Account kon niet volledig gemaakt worden: ${pErr.message}` }, 400);
      }
      if (gnaam) {
        const { error: gErr } = await admin.from("gebruikersnamen").insert({ profiel_id: data.user!.id, naam: gnaam });
        if (gErr) {
          await admin.auth.admin.deleteUser(data.user!.id);
          return json({ error: gErr.message.includes("duplicate") ? "Deze gebruikersnaam is al bezet" : gErr.message }, 400);
        }
      }
      if (rol === "ouder" && Array.isArray(kinderen) && kinderen.length) {
        await admin.from("ouder_kind").insert(kinderen.map((k: string) => ({ ouder_id: data.user!.id, kind_id: k })));
      }
      if (rol === "leerkracht" && leerkracht_id) {
        const { error: kErr } = await admin.rpc("koppel_account_aan_leerkracht", { p_profiel: data.user!.id, p_lk: leerkracht_id });
        if (kErr) return json({ id: data.user!.id, waarschuwing: `Account gemaakt, maar koppelen aan de leerkracht lukte niet: ${kErr.message}` });
      }
      return json({ id: data.user!.id });
    }

    if (body.actie === "wijzig") {
      const { id, voornaam, achternaam, rol, klas_id, wachtwoord, kinderen, email, leerkracht_id } = body;
      if (!id) return json({ error: "Geen gebruiker gekozen" }, 400);
      if (rol && !ROLLEN.includes(rol)) return json({ error: "Ongeldige rol" }, 400);
      if (id === auth.user.id && rol && rol !== "admin") return json({ error: "Je kan je eigen directierol niet afnemen" }, 400);
      const upd: Record<string, unknown> = {};
      if (voornaam) upd.voornaam = voornaam;
      if (achternaam) upd.achternaam = achternaam;
      if (rol) { upd.rol = rol; upd.klas_id = rol === "leerling" ? (klas_id || null) : null; }
      const { data: bestaand } = await admin.from("profielen").select("id").eq("id", id).maybeSingle();
      if (!bestaand && !(rol && voornaam)) return json({ error: "Kies een rol en vul de naam in" }, 400);
      const attrs: Record<string, unknown> = {};
      if (rol) attrs.app_metadata = { rol, klas_id: (upd.klas_id as string) ?? "" };
      if (wachtwoord) {
        if (String(wachtwoord).length < 8) return json({ error: "Wachtwoord: minstens 8 tekens" }, 400);
        attrs.password = wachtwoord;
        // Nieuw startwachtwoord: bij de volgende aanmelding kiest de gebruiker zelf een wachtwoord.
        if (id !== auth.user.id) {
          const { data: huidig } = await admin.auth.admin.getUserById(id);
          attrs.user_metadata = { ...(huidig?.user?.user_metadata ?? {}), nieuw_wachtwoord: true };
        }
      }
      if (email) {
        if (!geldigEmail(String(email).trim())) return json({ error: "Dat is geen geldig e-mailadres" }, 400);
        attrs.email = String(email).trim().toLowerCase();
        attrs.email_confirm = true;
        const { data: huidig } = await admin.auth.admin.getUserById(id);
        if (huidig?.user?.app_metadata?.zonder_email) attrs.app_metadata = { ...(huidig.user.app_metadata ?? {}), ...((attrs.app_metadata as object) ?? {}), zonder_email: false };
      }
      if (email === "") {
        // E-mailadres weghalen: kan enkel als er een gebruikersnaam is om mee aan te melden.
        const nieuweNaam = typeof body.gebruikersnaam === "string" ? body.gebruikersnaam.trim().toLowerCase() : null;
        if (nieuweNaam && !GEBRUIKERSNAAM.test(nieuweNaam)) return json({ error: "Een gebruikersnaam heeft 3 tot 30 tekens: kleine letters, cijfers, punt of streepje" }, 400);
        const { data: huidigeNaam } = await admin.from("gebruikersnamen").select("naam").eq("profiel_id", id).maybeSingle();
        if (!(nieuweNaam ?? huidigeNaam?.naam)) return json({ error: "Vul eerst een gebruikersnaam in: zonder e-mailadres meldt deze persoon daarmee aan" }, 400);
        const { data: huidig } = await admin.auth.admin.getUserById(id);
        if (!isIntern(huidig?.user?.email)) {
          attrs.email = `${crypto.randomUUID()}@${INTERN[0]}`;
          attrs.email_confirm = true;
          attrs.app_metadata = { ...(huidig?.user?.app_metadata ?? {}), ...((attrs.app_metadata as object) ?? {}), zonder_email: true };
        }
      }
      if (Object.keys(attrs).length) {
        let { error } = await admin.auth.admin.updateUserById(id, attrs);
        if (error && email === "" && /invalid/i.test(error.message)) ({ error } = await admin.auth.admin.updateUserById(id, { ...attrs, email: `${crypto.randomUUID()}@${INTERN[1]}` }));
        if (error) return json({ error: error.message.includes("already") ? "Dit e-mailadres is al in gebruik" : error.message }, 400);
      }
      if (!bestaand) {
        const { error } = await admin.from("profielen").upsert({ id, achternaam: "", ...upd }, { onConflict: "id" });
        if (error) return json({ error: error.message }, 400);
      } else if (Object.keys(upd).length) {
        const { error } = await admin.from("profielen").update(upd).eq("id", id);
        if (error) return json({ error: error.message }, 400);
      }
      if (typeof body.gebruikersnaam === "string") {
        const gnaam = body.gebruikersnaam.trim().toLowerCase();
        const { data: huidig } = await admin.auth.admin.getUserById(id);
        if (!gnaam) {
          if (huidig?.user?.app_metadata?.zonder_email && !email) return json({ error: "Deze account heeft geen e-mailadres: een gebruikersnaam is nodig om aan te melden" }, 400);
          await admin.from("gebruikersnamen").delete().eq("profiel_id", id);
        } else {
          if (!GEBRUIKERSNAAM.test(gnaam)) return json({ error: "Een gebruikersnaam heeft 3 tot 30 tekens: kleine letters, cijfers, punt of streepje" }, 400);
          const { data: bezet } = await admin.from("gebruikersnamen").select("profiel_id").eq("naam", gnaam).maybeSingle();
          if (bezet && bezet.profiel_id !== id) return json({ error: "Deze gebruikersnaam is al bezet" }, 400);
          const { error } = await admin.from("gebruikersnamen").upsert({ profiel_id: id, naam: gnaam, updated_at: new Date().toISOString() }, { onConflict: "profiel_id" });
          if (error) return json({ error: error.message }, 400);
        }
      }
      if (leerkracht_id && (rol ?? "leerkracht") === "leerkracht") {
        const { error } = await admin.rpc("koppel_account_aan_leerkracht", { p_profiel: id, p_lk: leerkracht_id });
        if (error) return json({ error: error.message }, 400);
      }
      if (Array.isArray(kinderen)) {
        await admin.from("ouder_kind").delete().eq("ouder_id", id);
        if (kinderen.length) await admin.from("ouder_kind").insert(kinderen.map((k: string) => ({ ouder_id: id, kind_id: k })));
      }
      return json({ ok: true });
    }

    if (body.actie === "wis") {
      if (!body.id) return json({ error: "Geen gebruiker gekozen" }, 400);
      if (body.id === auth.user.id) return json({ error: "Je kan jezelf niet verwijderen" }, 400);
      const { error } = await admin.auth.admin.deleteUser(body.id);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (body.actie === "emails") {
      const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
      if (error) return json({ error: error.message }, 400);
      const { data: namen } = await admin.from("gebruikersnamen").select("profiel_id,naam");
      const gn = new Map((namen ?? []).map((r) => [r.profiel_id as string, r.naam as string]));
      const echt = (e?: string | null) => (isIntern(e) ? "" : e ?? "");
      return json({
        emails: Object.fromEntries(data.users.map((u) => [u.id, echt(u.email)])),
        gebruikersnamen: Object.fromEntries(gn),
        accounts: data.users.map((u) => ({
          id: u.id, email: echt(u.email), gebruikersnaam: gn.get(u.id) ?? "", aangemaakt: u.created_at,
          voornaam: u.user_metadata?.voornaam ?? "", achternaam: u.user_metadata?.achternaam ?? "",
          heeftRol: !!u.app_metadata?.rol, startwachtwoord: u.user_metadata?.nieuw_wachtwoord === true,
        })),
      });
    }

    return json({ error: "Onbekende actie" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
