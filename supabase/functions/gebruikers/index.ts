// Krijt – gebruikersbeheer. Voor de directie, wie het recht "accounts" heeft, en de beheerder van Krijt.
// Controleert zelf de aanmelding en werkt altijd binnen één school.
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
const FOUT_NAAM = "Een gebruikersnaam heeft 3 tot 30 tekens: kleine letters, cijfers, punt of streepje";
// Accounts zonder e-mailadres krijgen een intern adres dat nooit gebruikt wordt om te mailen.
const INTERN = ["geen-mail.krijt.invalid", "geen-mail.krijt.local"];
const isIntern = (e?: string | null) => !!e && INTERN.some((d) => e.endsWith("@" + d));
const VOOR_ALTIJD = "876000h";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Enkel POST" }, 405);
  try {
    const url = Deno.env.get("SUPABASE_URL")!;
    const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Niet aangemeld" }, 401);
    const { data: auth, error: authErr } = await admin.auth.getUser(token);
    if (authErr || !auth.user) return json({ error: "Niet aangemeld" }, 401);
    const ikId = auth.user.id;
    // Rechten nagaan met de eigen aanmelding, zodat de databank zelf beslist
    const ik = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const body = await req.json();
    const actie = String(body.actie ?? "");
    const niveau = actie === "emails" ? "bekijken" : "aanpassen";

    const [{ data: eigenaar }, { data: me }] = await Promise.all([
      ik.rpc("is_eigenaar"),
      admin.from("profielen").select("rol, school_id").eq("id", ikId).maybeSingle(),
    ]);

    // Het doel-account (bij wijzigen, wissen, blokkeren)
    const doelId: string | undefined = body.id;
    const { data: doel } = doelId
      ? await admin.from("profielen").select("rol, school_id").eq("id", doelId).maybeSingle()
      : { data: null };
    const { data: doelAuth } = doelId && !doel ? await admin.auth.admin.getUserById(doelId) : { data: null };
    const doelSchool: string | undefined = doel?.school_id ?? doelAuth?.user?.app_metadata?.school_id;

    let school: string;
    let directie: boolean; // mag directie-accounts maken en aanpassen
    if (eigenaar === true) {
      school = String(body.school_id ?? doelSchool ?? "");
      if (!school) return json({ error: "Kies een school" }, 400);
      const { data: s } = await admin.from("scholen").select("id").eq("id", school).maybeSingle();
      if (!s) return json({ error: "School niet gevonden" }, 404);
      directie = true;
    } else {
      const { data: mag } = await ik.rpc("mag", { p_onderdeel: "accounts", p_niveau: niveau });
      if (mag !== true || !me?.school_id) return json({ error: "Je mag accounts niet beheren" }, 403);
      school = me.school_id;
      directie = me.rol === "admin";
    }
    if (doelId && doelSchool !== school) return json({ error: "Account niet gevonden" }, 404);
    if (!directie && (doel?.rol === "admin" || body.rol === "admin")) {
      return json({ error: "Enkel de directie kan directie-accounts beheren" }, 403);
    }

    // Klas en kinderen moeten bij dezelfde school horen
    const klasOk = async (klas?: string) => {
      if (!klas) return true;
      const { data } = await admin.from("klassen").select("id").eq("id", klas).eq("school_id", school).maybeSingle();
      return !!data;
    };
    const kinderenOk = async (k: unknown) => {
      if (!Array.isArray(k) || !k.length) return true;
      const { count } = await admin.from("profielen").select("id", { count: "exact", head: true })
        .in("id", k as string[]).eq("school_id", school).eq("rol", "leerling");
      return count === new Set(k as string[]).size;
    };

    if (actie === "maak") {
      const { email, wachtwoord, voornaam, achternaam, rol, klas_id, kinderen, leerkracht_id } = body;
      const gnaam = String(body.gebruikersnaam ?? "").trim().toLowerCase();
      if (!voornaam) return json({ error: "Vul een voornaam in" }, 400);
      if (!email && !gnaam) return json({ error: "Vul een e-mailadres of een gebruikersnaam in" }, 400);
      if (email && !geldigEmail(String(email).trim())) return json({ error: "Dat is geen geldig e-mailadres" }, 400);
      if (gnaam && !GEBRUIKERSNAAM.test(gnaam)) return json({ error: FOUT_NAAM }, 400);
      if (gnaam) {
        const { data: bezet } = await admin.from("gebruikersnamen").select("profiel_id").eq("naam", gnaam).maybeSingle();
        if (bezet) return json({ error: "Deze gebruikersnaam is al bezet" }, 400);
      }
      if (!ROLLEN.includes(rol)) return json({ error: "Ongeldige rol" }, 400);
      if (!wachtwoord || String(wachtwoord).length < 8) return json({ error: "Wachtwoord: minstens 8 tekens" }, 400);
      const klas = rol === "leerling" && klas_id ? String(klas_id) : "";
      if (!(await klasOk(klas))) return json({ error: "Deze klas hoort niet bij de school" }, 400);
      if (rol === "ouder" && !(await kinderenOk(kinderen))) return json({ error: "Kies kinderen van deze school" }, 400);
      const maakMet = (adres: string) => admin.auth.admin.createUser({
        email: adres,
        password: wachtwoord,
        email_confirm: true,
        user_metadata: { voornaam, achternaam: achternaam ?? "", nieuw_wachtwoord: true },
        app_metadata: { rol, klas_id: klas, school_id: school, ...(email ? {} : { zonder_email: true }) },
      });
      let { data, error } = await maakMet(email ? String(email).trim().toLowerCase() : `${crypto.randomUUID()}@${INTERN[0]}`);
      if (error && !email && /invalid/i.test(error.message)) ({ data, error } = await maakMet(`${crypto.randomUUID()}@${INTERN[1]}`));
      if (error) return json({ error: error.message.includes("already") ? "Dit e-mailadres bestaat al" : error.message }, 400);
      const id = data.user!.id;
      const { error: pErr } = await admin.from("profielen").upsert(
        { id, voornaam, achternaam: achternaam ?? "", rol, klas_id: klas || null, school_id: school },
        { onConflict: "id", ignoreDuplicates: true },
      );
      if (pErr) {
        await admin.auth.admin.deleteUser(id);
        return json({ error: `Account kon niet volledig gemaakt worden: ${pErr.message}` }, 400);
      }
      if (gnaam) {
        const { error: gErr } = await admin.from("gebruikersnamen").insert({ profiel_id: id, naam: gnaam, school_id: school });
        if (gErr) {
          await admin.auth.admin.deleteUser(id);
          return json({ error: gErr.message.includes("duplicate") ? "Deze gebruikersnaam is al bezet" : gErr.message }, 400);
        }
      }
      if (rol === "ouder" && Array.isArray(kinderen) && kinderen.length) {
        await admin.from("ouder_kind").insert(kinderen.map((k: string) => ({ ouder_id: id, kind_id: k, school_id: school })));
      }
      if (rol === "leerkracht" && leerkracht_id) {
        const { error: kErr } = await admin.rpc("koppel_account_aan_leerkracht", { p_profiel: id, p_lk: leerkracht_id });
        if (kErr) return json({ id, waarschuwing: `Account gemaakt, maar koppelen aan de leerkracht lukte niet: ${kErr.message}` });
      }
      return json({ id });
    }

    if (actie === "wijzig") {
      const { id, voornaam, achternaam, rol, klas_id, wachtwoord, kinderen, email, leerkracht_id } = body;
      if (!id) return json({ error: "Geen gebruiker gekozen" }, 400);
      if (rol && !ROLLEN.includes(rol)) return json({ error: "Ongeldige rol" }, 400);
      if (id === ikId && rol && rol !== "admin" && me?.rol === "admin") return json({ error: "Je kan je eigen directierol niet afnemen" }, 400);
      const upd: Record<string, unknown> = {};
      if (typeof voornaam === "string" && voornaam.trim()) upd.voornaam = voornaam.trim();
      // Een lege achternaam mag: zo kan je bv. "ADMIN 0" hernoemen naar enkel "Directie"
      if (typeof achternaam === "string") upd.achternaam = achternaam.trim();
      if (rol) {
        upd.rol = rol;
        upd.klas_id = rol === "leerling" ? (klas_id || null) : null;
        if (!(await klasOk(upd.klas_id as string | undefined))) return json({ error: "Deze klas hoort niet bij de school" }, 400);
      }
      if (Array.isArray(kinderen) && !(await kinderenOk(kinderen))) return json({ error: "Kies kinderen van deze school" }, 400);
      const bestaand = !!doel;
      if (!bestaand && !(rol && voornaam)) return json({ error: "Kies een rol en vul de naam in" }, 400);
      const { data: huidig } = await admin.auth.admin.getUserById(id);
      const attrs: Record<string, unknown> = {};
      let meta: Record<string, unknown> = { ...(huidig?.user?.app_metadata ?? {}) };
      if (rol) meta = { ...meta, rol, klas_id: (upd.klas_id as string) ?? "", school_id: school };
      if (wachtwoord) {
        if (String(wachtwoord).length < 8) return json({ error: "Wachtwoord: minstens 8 tekens" }, 400);
        attrs.password = wachtwoord;
        // Nieuw startwachtwoord: bij de volgende aanmelding kiest de gebruiker zelf een wachtwoord.
        if (id !== ikId) attrs.user_metadata = { ...(huidig?.user?.user_metadata ?? {}), nieuw_wachtwoord: true };
      }
      if (email) {
        if (!geldigEmail(String(email).trim())) return json({ error: "Dat is geen geldig e-mailadres" }, 400);
        attrs.email = String(email).trim().toLowerCase();
        attrs.email_confirm = true;
        if (meta.zonder_email) meta = { ...meta, zonder_email: false };
      }
      if (email === "") {
        // E-mailadres weghalen: kan enkel als er een gebruikersnaam is om mee aan te melden.
        const nieuweNaam = typeof body.gebruikersnaam === "string" ? body.gebruikersnaam.trim().toLowerCase() : null;
        if (nieuweNaam && !GEBRUIKERSNAAM.test(nieuweNaam)) return json({ error: FOUT_NAAM }, 400);
        const { data: huidigeNaam } = await admin.from("gebruikersnamen").select("naam").eq("profiel_id", id).maybeSingle();
        if (!(nieuweNaam ?? huidigeNaam?.naam)) return json({ error: "Vul eerst een gebruikersnaam in: zonder e-mailadres meldt deze persoon daarmee aan" }, 400);
        if (!isIntern(huidig?.user?.email)) {
          attrs.email = `${crypto.randomUUID()}@${INTERN[0]}`;
          attrs.email_confirm = true;
          meta = { ...meta, zonder_email: true };
        }
      }
      if (rol || email !== undefined) attrs.app_metadata = meta;
      if (Object.keys(attrs).length) {
        let { error } = await admin.auth.admin.updateUserById(id, attrs);
        if (error && email === "" && /invalid/i.test(error.message)) ({ error } = await admin.auth.admin.updateUserById(id, { ...attrs, email: `${crypto.randomUUID()}@${INTERN[1]}` }));
        if (error) return json({ error: error.message.includes("already") ? "Dit e-mailadres is al in gebruik" : error.message }, 400);
      }
      if (!bestaand) {
        const { error } = await admin.from("profielen").upsert({ id, achternaam: "", ...upd, school_id: school }, { onConflict: "id" });
        if (error) return json({ error: error.message }, 400);
      } else if (Object.keys(upd).length) {
        const { error } = await admin.from("profielen").update(upd).eq("id", id);
        if (error) return json({ error: error.message }, 400);
      }
      if (typeof body.gebruikersnaam === "string") {
        const gnaam = body.gebruikersnaam.trim().toLowerCase();
        if (!gnaam) {
          if (meta.zonder_email && !email) return json({ error: "Deze account heeft geen e-mailadres: een gebruikersnaam is nodig om aan te melden" }, 400);
          await admin.from("gebruikersnamen").delete().eq("profiel_id", id);
        } else {
          if (!GEBRUIKERSNAAM.test(gnaam)) return json({ error: FOUT_NAAM }, 400);
          const { data: bezet } = await admin.from("gebruikersnamen").select("profiel_id").eq("naam", gnaam).maybeSingle();
          if (bezet && bezet.profiel_id !== id) return json({ error: "Deze gebruikersnaam is al bezet" }, 400);
          const { error } = await admin.from("gebruikersnamen").upsert(
            { profiel_id: id, naam: gnaam, school_id: school, updated_at: new Date().toISOString() }, { onConflict: "profiel_id" });
          if (error) return json({ error: error.message }, 400);
        }
      }
      if (leerkracht_id && (rol ?? doel?.rol ?? "leerkracht") === "leerkracht") {
        const { error } = await admin.rpc("koppel_account_aan_leerkracht", { p_profiel: id, p_lk: leerkracht_id });
        if (error) return json({ error: error.message }, 400);
      }
      if (Array.isArray(kinderen)) {
        await admin.from("ouder_kind").delete().eq("ouder_id", id);
        if (kinderen.length) await admin.from("ouder_kind").insert(kinderen.map((k: string) => ({ ouder_id: id, kind_id: k, school_id: school })));
      }
      return json({ ok: true });
    }

    if (actie === "wis") {
      if (!doelId) return json({ error: "Geen gebruiker gekozen" }, 400);
      if (doelId === ikId) return json({ error: "Je kan jezelf niet verwijderen" }, 400);
      const { error } = await admin.auth.admin.deleteUser(doelId);
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (actie === "blokkeer") {
      if (!doelId) return json({ error: "Geen gebruiker gekozen" }, 400);
      if (doelId === ikId) return json({ error: "Je kan jezelf niet blokkeren" }, 400);
      const { error } = await admin.auth.admin.updateUserById(doelId, { ban_duration: body.aan ? VOOR_ALTIJD : "none" });
      if (error) return json({ error: error.message }, 400);
      return json({ ok: true });
    }

    if (actie === "emails") {
      const users: { id: string; email?: string; created_at: string; last_sign_in_at?: string; banned_until?: string;
        user_metadata?: Record<string, unknown>; app_metadata?: Record<string, unknown> }[] = [];
      for (let page = 1; page <= 20; page++) {
        const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
        if (error) return json({ error: error.message }, 400);
        users.push(...data.users);
        if (data.users.length < 1000) break;
      }
      const { data: profielen } = await admin.from("profielen").select("id").eq("school_id", school);
      const vanSchool = new Set((profielen ?? []).map((p) => p.id as string));
      // Accounts van deze school, en accounts die voor deze school gemaakt werden maar nog geen profiel hebben
      const hier = users.filter((u) => vanSchool.has(u.id) || u.app_metadata?.school_id === school);
      const { data: namen } = await admin.from("gebruikersnamen").select("profiel_id,naam").eq("school_id", school);
      const gn = new Map((namen ?? []).map((r) => [r.profiel_id as string, r.naam as string]));
      const echt = (e?: string | null) => (isIntern(e) ? "" : e ?? "");
      const nu = Date.now();
      return json({
        emails: Object.fromEntries(hier.map((u) => [u.id, echt(u.email)])),
        gebruikersnamen: Object.fromEntries(gn),
        accounts: hier.map((u) => ({
          id: u.id, email: echt(u.email), gebruikersnaam: gn.get(u.id) ?? "", aangemaakt: u.created_at,
          laatst: u.last_sign_in_at ?? null,
          geblokkeerd: !!u.banned_until && new Date(u.banned_until).getTime() > nu,
          voornaam: u.user_metadata?.voornaam ?? "", achternaam: u.user_metadata?.achternaam ?? "",
          heeftRol: vanSchool.has(u.id), startwachtwoord: u.user_metadata?.nieuw_wachtwoord === true,
        })),
      });
    }

    return json({ error: "Onbekende actie" }, 400);
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});
