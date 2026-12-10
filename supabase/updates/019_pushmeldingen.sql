-- Update 019: pushmeldingen op gsm en computer (Web Push)
-- Geheimen (VAPID-sleutels en het gedeelde geheim met de edge function) staan in een schema dat de API niet ziet.
create extension if not exists pg_net;
create schema if not exists privaat;
revoke all on schema privaat from public, anon, authenticated;

create table if not exists privaat.push_instellingen (
  id int primary key default 1 check (id = 1),
  functie_url text not null,
  geheim text not null default encode(extensions.gen_random_bytes(24), 'hex'),
  vapid_publiek text,
  vapid_prive text
);
-- (de functie_url wordt per project ingevuld bij het toepassen)

create table if not exists public.push_abonnementen (
  id uuid primary key default gen_random_uuid(),
  profiel_id uuid not null default auth.uid() references public.profielen(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  toestel text check (length(toestel) <= 200),
  created_at timestamptz not null default now()
);
create index if not exists push_abonnementen_profiel_idx on public.push_abonnementen(profiel_id);
alter table public.push_abonnementen enable row level security;
revoke all on public.push_abonnementen from anon;
drop policy if exists "eigen" on public.push_abonnementen;
create policy "eigen" on public.push_abonnementen for all to authenticated
  using (profiel_id = (select auth.uid())) with check (profiel_id = (select auth.uid()));

-- Welke soorten meldingen iemand NIET wil (standaard: alles aan)
create table if not exists public.meldingvoorkeuren (
  profiel_id uuid primary key default auth.uid() references public.profielen(id) on delete cascade,
  uit text[] not null default '{}'
);
alter table public.meldingvoorkeuren enable row level security;
revoke all on public.meldingvoorkeuren from anon;
drop policy if exists "eigen" on public.meldingvoorkeuren;
create policy "eigen" on public.meldingvoorkeuren for all to authenticated
  using (profiel_id = (select auth.uid())) with check (profiel_id = (select auth.uid()));

-- Wachtrij: enkel de server (edge function met service role) leest dit
create table if not exists public.meldingen_wachtrij (
  id bigserial primary key,
  ontvangers uuid[] not null,
  soort text not null,
  titel text not null,
  tekst text,
  url text,
  created_at timestamptz not null default now(),
  verstuurd_op timestamptz,
  resultaat text
);
alter table public.meldingen_wachtrij enable row level security;
revoke all on public.meldingen_wachtrij from anon, authenticated;

-- Voor de edge function (alleen service role)
create or replace function public.push_config() returns json
language sql stable security definer set search_path = '' as $$
  select json_build_object('geheim', geheim, 'publiek', vapid_publiek, 'prive', vapid_prive) from privaat.push_instellingen where id = 1
$$;
create or replace function public.push_zet_sleutels(p_publiek text, p_prive text) returns void
language sql security definer set search_path = '' as $$
  update privaat.push_instellingen set vapid_publiek = p_publiek, vapid_prive = p_prive where id = 1 and vapid_publiek is null
$$;
revoke execute on function public.push_config() from public, anon, authenticated;
revoke execute on function public.push_zet_sleutels(text, text) from public, anon, authenticated;
grant execute on function public.push_config() to service_role;
grant execute on function public.push_zet_sleutels(text, text) to service_role;

-- Publieke sleutel voor de browser
create or replace function public.push_publieke_sleutel() returns text
language sql stable security definer set search_path = '' as $$ select vapid_publiek from privaat.push_instellingen where id = 1 $$;
revoke execute on function public.push_publieke_sleutel() from public, anon;
grant execute on function public.push_publieke_sleutel() to authenticated;

/* ───────── Melding in de wachtrij zetten en de edge function wekken ───────── */
create or replace function privaat.meld(p_ontvangers uuid[], p_soort text, p_titel text, p_tekst text, p_url text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_aan uuid[];
  v_id bigint;
  v_cfg privaat.push_instellingen;
begin
  -- Enkel wie een toestel heeft aangemeld en deze soort niet uitzette; nooit de persoon die het zelf deed
  select array_agg(distinct a.profiel_id) into v_aan
    from public.push_abonnementen a
   where a.profiel_id = any(p_ontvangers)
     and a.profiel_id is distinct from auth.uid()
     and not exists (select 1 from public.meldingvoorkeuren v where v.profiel_id = a.profiel_id and p_soort = any(v.uit));
  if v_aan is null then return; end if;
  select * into v_cfg from privaat.push_instellingen where id = 1;
  if v_cfg is null then return; end if;
  insert into public.meldingen_wachtrij (ontvangers, soort, titel, tekst, url) values (v_aan, p_soort, left(p_titel, 120), left(p_tekst, 300), p_url) returning id into v_id;
  perform net.http_post(
    url := v_cfg.functie_url,
    body := jsonb_build_object('id', v_id),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-krijt-geheim', v_cfg.geheim)
  );
exception when others then
  -- Een melding mag nooit een actie in de app laten mislukken
  raise warning 'melding niet verstuurd: %', sqlerrm;
end $$;
revoke execute on function privaat.meld(uuid[], text, text, text, text) from public, anon, authenticated;

create or replace function privaat.dag(d date) returns text language sql immutable set search_path = '' as $$
  select (array['maandag','dinsdag','woensdag','donderdag','vrijdag','zaterdag','zondag'])[extract(isodow from d)::int]
         || ' ' || extract(day from d)::int || '/' || extract(month from d)::int
$$;
-- Leerlingen van een klas + hun ouders
create or replace function privaat.klas_en_ouders(p_klas uuid) returns uuid[] language sql stable set search_path = '' as $$
  select coalesce(array_agg(distinct x), '{}') from (
    select p.id as x from public.profielen p where p.klas_id = p_klas and p.rol = 'leerling'
    union select ok.ouder_id from public.ouder_kind ok join public.profielen p on p.id = ok.kind_id where p.klas_id = p_klas and p.rol = 'leerling'
  ) t
$$;
create or replace function privaat.leerling_en_ouders(p_leerling uuid) returns uuid[] language sql stable set search_path = '' as $$
  select array[p_leerling] || coalesce((select array_agg(ouder_id) from public.ouder_kind where kind_id = p_leerling), '{}')
$$;
create or replace function privaat.lk_van_lesgroep(p_lesgroep uuid) returns uuid[] language sql stable set search_path = '' as $$
  select coalesce(array_agg(distinct k.profiel_id) filter (where k.profiel_id is not null), '{}')
    from public.lesgroep_leerkrachten ll join public.leerkrachten k on k.id = ll.leerkracht_id where ll.lesgroep_id = p_lesgroep
$$;
create or replace function privaat.vak_van(p_lesgroep uuid) returns text language sql stable set search_path = '' as $$
  select v.naam from public.lesgroepen l join public.vakken v on v.id = l.vak_id where l.id = p_lesgroep
$$;

/* ───────── Berichten ───────── */
create or replace function privaat.na_ontvangers() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select n.bericht_id, array_agg(n.ontvanger_id) as aan from nieuw n group by n.bericht_id loop
    perform privaat.meld(r.aan, 'berichten',
      (select 'Bericht van ' || p.voornaam || ' ' || p.achternaam from public.berichten b join public.profielen p on p.id = b.afzender_id where b.id = r.bericht_id),
      (select b.onderwerp from public.berichten b where b.id = r.bericht_id),
      (select '/berichten/' || b.draad_id from public.berichten b where b.id = r.bericht_id));
  end loop;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;
drop trigger if exists push_berichten on public.ontvangers;
create trigger push_berichten after insert on public.ontvangers referencing new table as nieuw for each statement execute function privaat.na_ontvangers();

/* ───────── Resultaten ───────── */
create or replace function privaat.na_evaluatie() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if new.gepubliceerd and not coalesce(old.gepubliceerd, false) then
    for r in select s.leerling_id from public.scores s where s.evaluatie_id = new.id and s.score is not null loop
      perform privaat.meld(privaat.leerling_en_ouders(r.leerling_id), 'resultaten', 'Nieuw resultaat · ' || coalesce(privaat.vak_van(new.lesgroep_id), ''), new.titel, '/resultaten');
    end loop;
  end if;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;
drop trigger if exists push_evaluatie on public.evaluaties;
create trigger push_evaluatie after update of gepubliceerd on public.evaluaties for each row execute function privaat.na_evaluatie();

create or replace function privaat.na_score() returns trigger language plpgsql security definer set search_path = '' as $$
declare e record;
begin
  if new.score is null or (tg_op = 'UPDATE' and old.score is not distinct from new.score) then return null; end if;
  select * into e from public.evaluaties where id = new.evaluatie_id;
  if e is null or not e.gepubliceerd then return null; end if;
  perform privaat.meld(privaat.leerling_en_ouders(new.leerling_id), 'resultaten',
    case when tg_op = 'UPDATE' and old.score is not null then 'Resultaat aangepast · ' else 'Nieuw resultaat · ' end || coalesce(privaat.vak_van(e.lesgroep_id), ''), e.titel, '/resultaten');
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;
drop trigger if exists push_score on public.scores;
create trigger push_score after insert or update of score on public.scores for each row execute function privaat.na_score();

/* ───────── Roosterwijzigingen (vandaag t.e.m. 2 weken vooruit) ───────── */
create or replace function privaat.na_roosterwijziging() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; v_tekst text;
begin
  for r in
    select n.lesgroep_id, count(*) as aantal, min(n.datum) as eerste,
           (array_agg(n.soort::text order by n.datum, n.lesuur))[1] as soort,
           (array_agg(n.lesuur order by n.datum, n.lesuur))[1] as uur,
           (array_agg(n.koppel order by n.datum, n.lesuur))[1] as koppel,
           (array_agg(n.opmerking order by n.datum, n.lesuur))[1] as opmerking,
           array_agg(distinct k.profiel_id) filter (where k.profiel_id is not null) as vervangers,
           l.klas_id
      from nieuw n join public.lesgroepen l on l.id = n.lesgroep_id
      left join public.leerkrachten k on k.id = n.vervanger_id
     where n.datum between current_date and current_date + 14
       and not (n.soort = 'vervalt' and n.koppel is not null)  -- bij verplaatsen: één melding (de nieuwe les)
     group by n.lesgroep_id, l.klas_id
  loop
    v_tekst := case
      when r.aantal > 1 then r.aantal || ' lessen gewijzigd vanaf ' || privaat.dag(r.eerste)
      when r.koppel is not null then 'Verplaatst naar ' || privaat.dag(r.eerste) || ', ' || r.uur || 'e uur'
      when r.soort = 'vervalt' then privaat.dag(r.eerste) || ', ' || r.uur || 'e uur valt weg'
      when r.soort = 'extra' then 'Extra les ' || privaat.dag(r.eerste) || ', ' || r.uur || 'e uur'
      else privaat.dag(r.eerste) || ', ' || r.uur || 'e uur gewijzigd' end
      || case when r.aantal = 1 and r.opmerking is not null and r.koppel is null then ' · ' || left(r.opmerking, 80) else '' end;
    perform privaat.meld(privaat.klas_en_ouders(r.klas_id) || privaat.lk_van_lesgroep(r.lesgroep_id) || coalesce(r.vervangers, '{}'),
      'rooster', 'Roosterwijziging · ' || coalesce(privaat.vak_van(r.lesgroep_id), ''), v_tekst, '/agenda');
  end loop;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;
drop trigger if exists push_rooster on public.roosterwijzigingen;
create trigger push_rooster after insert on public.roosterwijzigingen referencing new table as nieuw for each statement execute function privaat.na_roosterwijziging();

/* ───────── Nieuwe taken en toetsen ───────── */
create or replace function privaat.na_item() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.type = 'info' or new.datum < current_date then return null; end if;
  perform privaat.meld(privaat.klas_en_ouders((select klas_id from public.lesgroepen where id = new.lesgroep_id)), 'taken',
    case new.type when 'toets' then 'Nieuwe toets · ' when 'meebrengen' then 'Meebrengen · ' else 'Nieuwe taak · ' end || coalesce(privaat.vak_van(new.lesgroep_id), ''),
    new.titel || ' · ' || privaat.dag(new.datum), case when new.type = 'toets' then '/taken' else '/taken' end);
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;
drop trigger if exists push_item on public.agenda_items;
create trigger push_item after insert on public.agenda_items for each row execute function privaat.na_item();

/* ───────── Rapport open ───────── */
create or replace function privaat.na_rapport_open() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform privaat.meld(privaat.klas_en_ouders(new.klas_id), 'rapport', 'Je rapport staat klaar',
    (select naam from public.rapportperiodes where id = new.periode_id), '/rapport');
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;
drop trigger if exists push_rapport on public.rapport_open;
create trigger push_rapport after insert on public.rapport_open for each row execute function privaat.na_rapport_open();

/* ───────── Afwezigheden ───────── */
create or replace function privaat.na_afwezigheid() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select n.leerling_id, n.bron, min(n.datum) as van, max(n.datum) as tot, count(*) as aantal,
                  (array_agg(n.lesuur))[1] as uur, (array_agg(n.soort))[1] as soort
             from nieuw n group by n.leerling_id, n.bron loop
    if r.bron = 'ouder' then
      -- Ziekmelding door een ouder → directie
      perform privaat.meld((select coalesce(array_agg(id), '{}') from public.profielen where rol = 'admin'), 'afwezigheden',
        'Afwezigheid gemeld · ' || (select voornaam || ' ' || achternaam from public.profielen where id = r.leerling_id),
        privaat.dag(r.van) || case when r.tot > r.van then ' t.e.m. ' || privaat.dag(r.tot) else '' end, '/afwezigheden');
    elsif r.bron = 'leerkracht' then
      -- In de les genoteerd → ouders
      perform privaat.meld(coalesce((select array_agg(ouder_id) from public.ouder_kind where kind_id = r.leerling_id), '{}'), 'afwezigheden',
        (select voornaam from public.profielen where id = r.leerling_id) || case when r.soort = 'te_laat' then ' was te laat' else ' was afwezig' end,
        privaat.dag(r.van) || coalesce(', ' || r.uur || 'e uur', ''), '/afwezigheden');
    end if;
  end loop;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;
drop trigger if exists push_afwezigheid on public.afwezigheden;
create trigger push_afwezigheid after insert on public.afwezigheden referencing new table as nieuw for each statement execute function privaat.na_afwezigheid();

/* ───────── Examens ───────── */
create or replace function privaat.na_examenperiode() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if new.gepubliceerd and not coalesce(old.gepubliceerd, false) then
    for r in select distinct l.klas_id from public.examens e join public.lesgroepen l on l.id = e.lesgroep_id where e.periode_id = new.id loop
      perform privaat.meld(privaat.klas_en_ouders(r.klas_id), 'examens', 'Examenrooster staat online', new.naam, '/examens');
    end loop;
  end if;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;
drop trigger if exists push_examenperiode on public.examenperiodes;
create trigger push_examenperiode after update of gepubliceerd on public.examenperiodes for each row execute function privaat.na_examenperiode();

create or replace function privaat.na_toezicht() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.leerkracht_id is null or (tg_op = 'UPDATE' and old.leerkracht_id is not distinct from new.leerkracht_id) then return null; end if;
  perform privaat.meld(coalesce((select array[profiel_id] from public.leerkrachten where id = new.leerkracht_id and profiel_id is not null), '{}'), 'examens',
    'Nieuw toezicht', privaat.dag(new.datum) || ', ' || to_char(new.begin_tijd, 'HH24:MI') || '–' || to_char(new.eind_tijd, 'HH24:MI') || coalesce(' · ' || new.lokaal, ''), '/examens');
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;
drop trigger if exists push_toezicht on public.toezichten;
create trigger push_toezicht after insert or update of leerkracht_id on public.toezichten for each row execute function privaat.na_toezicht();

-- Meerdere accounts op hetzelfde toestel (bv. leerling en ouder in aparte tabbladen) mogen elk meldingen krijgen
alter table public.push_abonnementen drop constraint if exists push_abonnementen_endpoint_key;
create unique index if not exists push_abonnementen_uniek on public.push_abonnementen(profiel_id, endpoint);
