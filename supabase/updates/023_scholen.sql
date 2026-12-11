-- 023 · Krijt voor meerdere scholen
-- Elke rij hoort bij één school. Iedereen ziet enkel zijn eigen school (restrictieve policy op elke tabel).
-- Daarbij: beheerrollen met rechten per onderdeel (bekijken of aanpassen), een platform-eigenaar en mededelingen.

/* ───────── 1. Scholen en platform-eigenaar ───────── */
create table if not exists public.scholen (
  id uuid primary key default gen_random_uuid(),
  naam text not null check (length(trim(naam)) between 2 and 120),
  afkorting text check (afkorting is null or length(trim(afkorting)) between 1 and 12),
  kleur text check (kleur is null or kleur ~ '^#[0-9a-fA-F]{6}$'),   -- leeg = de kleuren van Krijt
  logo text check (logo is null or length(logo) <= 400000),
  schooljaar text check (schooljaar is null or schooljaar ~ '^[0-9]{4}-[0-9]{4}$'),
  actief boolean not null default true,
  aangemaakt timestamptz not null default now()
);
alter table public.scholen enable row level security;

create table if not exists public.platform_eigenaars (
  user_id uuid primary key references auth.users(id) on delete cascade,
  aangemaakt timestamptz not null default now()
);
alter table public.platform_eigenaars enable row level security;
revoke all on public.platform_eigenaars from anon, authenticated;

create or replace function public.is_eigenaar() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.platform_eigenaars where user_id = (select auth.uid()))
$$;

-- Alle tabellen met schoolgegevens (meldingen, push en eigen voorkeuren horen bij één account en hebben geen school nodig)
create or replace function public.schooltabellen() returns text[] language sql immutable set search_path = '' as $$
  select array['activiteiten','afspraak_genodigden','afspraken','afwezigheden','agenda_items','berichten','evaluaties',
    'examenperiodes','examens','gebruikersnamen','item_status','klassen','klastitularissen','leerkrachten',
    'lesgroep_leerkrachten','lesgroepen','lesonderwerpen','lesuren','map_delen','mappen','materialen','ontvangers',
    'ouder_kind','pauzes','prikbord','profielen','rapport_commentaar','rapport_open','rapportperiodes','rooster',
    'rooster_leerkrachten','roosterwijzigingen','scores','studiesessies','toezichten','vakanties','vakken']
$$;

/* ───────── 2. Elke tabel krijgt een school; alles wat er al is hoort bij KvRi ───────── */
do $$
declare t text; v_school uuid;
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profielen' and column_name = 'school_id') then
    return;
  end if;
  insert into public.scholen (naam, afkorting, schooljaar)
  values ('Kardinaal van Roey instituut', 'KvRi', '2026-2027') returning id into v_school;
  foreach t in array public.schooltabellen() loop
    -- Een vaste standaardwaarde vult de bestaande rijen zonder dat er triggers (pushmeldingen) afgaan
    execute format('alter table public.%I add column school_id uuid not null default %L references public.scholen(id) on delete cascade', t, v_school);
    execute format('create index if not exists %I on public.%I (school_id)', t || '_school_idx', t);
  end loop;
end $$;

-- De school van wie aangemeld is (leeg als de school gepauzeerd is: dan is alles onzichtbaar)
create or replace function public.mijn_school() returns uuid
language sql stable security definer set search_path = '' as $$
  select p.school_id from public.profielen p join public.scholen s on s.id = p.school_id
   where p.id = (select auth.uid()) and s.actief
$$;
grant execute on function public.mijn_school() to anon, authenticated;

do $$
declare t text;
begin
  foreach t in array public.schooltabellen() loop
    execute format('alter table public.%I alter column school_id set default public.mijn_school()', t);
    execute format('drop policy if exists "eigen school" on public.%I', t);
    execute format('create policy "eigen school" on public.%I as restrictive for all to public
      using (school_id = (select public.mijn_school())) with check (school_id = (select public.mijn_school()))', t);
  end loop;
end $$;

-- Wat uniek moet zijn, is dat voortaan per school
alter table public.klassen drop constraint if exists klassen_naam_key;
drop index if exists public.klassen_naam_key;
alter table public.klassen add constraint klassen_naam_key unique (school_id, naam);
drop index if exists public.leerkrachten_email_uniek;
create unique index leerkrachten_email_uniek on public.leerkrachten (school_id, lower(email)) where email is not null and email <> '';
alter table public.lesuren drop constraint if exists lesuren_pkey;
alter table public.lesuren add primary key (school_id, nummer);
alter table public.pauzes drop constraint if exists pauzes_pkey;
alter table public.pauzes add primary key (school_id, na_lesuur);

-- Koppelingen tussen mensen blijven binnen één school
create or replace function privaat.zelfde_school_profiel() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.klas_id is not null and not exists (select 1 from public.klassen k where k.id = new.klas_id and k.school_id = new.school_id) then
    raise exception 'Deze klas hoort niet bij de school';
  end if;
  return new;
end $$;
drop trigger if exists zelfde_school on public.profielen;
create trigger zelfde_school before insert or update of klas_id, school_id on public.profielen for each row execute function privaat.zelfde_school_profiel();

create or replace function privaat.zelfde_school_ouder_kind() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.profielen p where p.id in (new.ouder_id, new.kind_id) and p.school_id = new.school_id) < 2 then
    raise exception 'Ouder en kind moeten bij dezelfde school horen';
  end if;
  return new;
end $$;
drop trigger if exists zelfde_school on public.ouder_kind;
create trigger zelfde_school before insert or update on public.ouder_kind for each row execute function privaat.zelfde_school_ouder_kind();

/* ───────── 3. Scholen lezen en instellen ───────── */
drop policy if exists "lezen" on public.scholen;
create policy "lezen" on public.scholen for select to authenticated using (id = (select public.mijn_school()) or (select public.is_eigenaar()));
drop policy if exists "eigenaar maakt" on public.scholen;
create policy "eigenaar maakt" on public.scholen for insert to authenticated with check ((select public.is_eigenaar()));
drop policy if exists "eigenaar wijzigt" on public.scholen;
create policy "eigenaar wijzigt" on public.scholen for update to authenticated using ((select public.is_eigenaar())) with check ((select public.is_eigenaar()));
revoke delete on public.scholen from anon, authenticated;

-- Naam, kleur en logo van de eigen school, ook als ze gepauzeerd is (om dat te kunnen tonen)
create or replace function public.mijn_school_info() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', s.id, 'naam', s.naam, 'afkorting', s.afkorting, 'kleur', s.kleur,
                            'logo', s.logo, 'schooljaar', s.schooljaar, 'actief', s.actief)
    from public.profielen p join public.scholen s on s.id = p.school_id where p.id = (select auth.uid())
$$;
revoke execute on function public.mijn_school_info() from public, anon;
grant execute on function public.mijn_school_info() to authenticated;

/* ───────── 4. Bestaande hulpfuncties enkel binnen de eigen school ───────── */
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profielen p join public.scholen s on s.id = p.school_id and s.actief
                  where p.id = (select auth.uid()) and p.rol = 'admin')
$$;

create or replace function public.mijn_rol() returns public.rol
language sql stable security definer set search_path = '' as $$
  select p.rol from public.profielen p join public.scholen s on s.id = p.school_id and s.actief where p.id = (select auth.uid())
$$;

create or replace function public.is_eigen_of_kind(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p = (select auth.uid())
      or exists (select 1 from public.ouder_kind where ouder_id = (select auth.uid()) and kind_id = p)
      or (public.is_admin() and exists (select 1 from public.profielen x where x.id = p and x.school_id = public.mijn_school()))
$$;

create or replace function public.geeft_les(lg uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (public.is_admin() and exists (select 1 from public.lesgroepen l where l.id = lg and l.school_id = public.mijn_school()))
      or exists (
        select 1 from public.lesgroep_leerkrachten ll join public.leerkrachten k on k.id = ll.leerkracht_id
         where ll.lesgroep_id = lg and k.profiel_id = (select auth.uid()))
      or exists (
        select 1 from public.rooster r join public.rooster_leerkrachten rl on rl.rooster_id = r.id
          join public.leerkrachten k on k.id = rl.leerkracht_id
         where r.lesgroep_id = lg and k.profiel_id = (select auth.uid()))
$$;

create or replace function public.beheert_vak(lg uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (public.is_admin() and exists (select 1 from public.lesgroepen l where l.id = lg and l.school_id = public.mijn_school()))
      or exists (
        select 1 from public.lesgroep_leerkrachten ll join public.leerkrachten k on k.id = ll.leerkracht_id
         where ll.lesgroep_id = lg and k.profiel_id = (select auth.uid()))
$$;

/* ───────── 5. Beheerrollen: per onderdeel bekijken of aanpassen ───────── */
create or replace function public.beheer_onderdelen() returns text[] language sql immutable set search_path = '' as $$
  select array['accounts','leerkrachten','rooster','klassen','rapporten','vakanties','activiteiten',
               'lesonderwerpen','prikbord','examens','afwezigheden']
$$;

create or replace function public.rechten_geldig(r jsonb) returns boolean language sql immutable set search_path = '' as $$
  select jsonb_typeof(r) = 'object' and not exists (
    select 1 from jsonb_each(r) e
     where not (e.key = any(public.beheer_onderdelen())) or e.value not in ('"bekijken"'::jsonb, '"aanpassen"'::jsonb))
$$;

create table if not exists public.beheerrollen (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null default public.mijn_school() references public.scholen(id) on delete cascade,
  naam text not null check (length(trim(naam)) between 1 and 60),
  omschrijving text check (omschrijving is null or length(omschrijving) <= 200),
  rechten jsonb not null default '{}'::jsonb check (public.rechten_geldig(rechten)),
  aangemaakt timestamptz not null default now(),
  unique (school_id, naam)
);
alter table public.beheerrollen enable row level security;

create table if not exists public.beheerrol_leden (
  rol_id uuid not null references public.beheerrollen(id) on delete cascade,
  profiel_id uuid not null references public.profielen(id) on delete cascade,
  school_id uuid not null default public.mijn_school() references public.scholen(id) on delete cascade,
  primary key (rol_id, profiel_id)
);
create index if not exists beheerrol_leden_profiel_idx on public.beheerrol_leden (profiel_id);
alter table public.beheerrol_leden enable row level security;
revoke all on public.beheerrollen, public.beheerrol_leden from anon;

create or replace function privaat.lid_controle() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.beheerrollen r where r.id = new.rol_id and r.school_id = new.school_id)
     or not exists (select 1 from public.profielen p where p.id = new.profiel_id and p.school_id = new.school_id
                     and p.rol in ('leerkracht', 'admin')) then
    raise exception 'Enkel personeel van dezelfde school kan deze rol krijgen';
  end if;
  return new;
end $$;
drop trigger if exists lid_controle on public.beheerrol_leden;
create trigger lid_controle before insert or update on public.beheerrol_leden for each row execute function privaat.lid_controle();

create or replace function privaat.netjes_beheerrollen() returns trigger language plpgsql security definer set search_path = '' as $$
begin new.naam := privaat.schoon(new.naam); new.omschrijving := nullif(privaat.schoon(new.omschrijving), ''); return new; end $$;
drop trigger if exists netjes on public.beheerrollen;
create trigger netjes before insert or update of naam, omschrijving on public.beheerrollen for each row execute function privaat.netjes_beheerrollen();

-- Mag ik dit onderdeel bekijken of aanpassen? De directie mag alles.
create or replace function public.mag(p_onderdeel text, p_niveau text default 'bekijken') returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.beheerrol_leden l join public.beheerrollen r on r.id = l.rol_id
     where l.profiel_id = (select auth.uid()) and r.school_id = public.mijn_school()
       and (r.rechten ->> p_onderdeel = 'aanpassen' or (p_niveau = 'bekijken' and r.rechten ->> p_onderdeel = 'bekijken')))
$$;

-- Al mijn rechten samen (voor de beheer-app); de directie krijgt ook 'rollen'
create or replace function public.mijn_rechten() returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when public.is_admin() then
      (select jsonb_object_agg(o, 'aanpassen'::text) from unnest(public.beheer_onderdelen() || array['rollen']) o)
    else coalesce((
      select jsonb_object_agg(x.k, x.niveau) from (
        select e.key as k, case when bool_or(e.value = 'aanpassen') then 'aanpassen' else 'bekijken' end as niveau
          from public.beheerrol_leden l join public.beheerrollen r on r.id = l.rol_id
          cross join lateral jsonb_each_text(r.rechten) e
         where l.profiel_id = (select auth.uid()) and r.school_id = public.mijn_school()
         group by e.key) x), '{}'::jsonb)
  end
$$;
revoke execute on function public.mag(text, text), public.mijn_rechten() from public, anon;
grant execute on function public.mag(text, text), public.mijn_rechten() to authenticated;

-- Rollen: de directie beheert ze, ieder ziet zijn eigen rollen, de platform-eigenaar kan overal helpen
drop policy if exists "eigen school" on public.beheerrollen;
create policy "eigen school" on public.beheerrollen as restrictive for all to public
  using (school_id = (select public.mijn_school()) or (select public.is_eigenaar()))
  with check (school_id = (select public.mijn_school()) or (select public.is_eigenaar()));
drop policy if exists "lezen" on public.beheerrollen;
create policy "lezen" on public.beheerrollen for select to authenticated using (
  (select public.is_admin()) or (select public.is_eigenaar())
  or exists (select 1 from public.beheerrol_leden l where l.rol_id = beheerrollen.id and l.profiel_id = (select auth.uid())));
drop policy if exists "beheren" on public.beheerrollen;
create policy "beheren" on public.beheerrollen for all to authenticated
  using ((select public.is_admin()) or (select public.is_eigenaar()))
  with check ((select public.is_admin()) or (select public.is_eigenaar()));

drop policy if exists "eigen school" on public.beheerrol_leden;
create policy "eigen school" on public.beheerrol_leden as restrictive for all to public
  using (school_id = (select public.mijn_school()) or (select public.is_eigenaar()))
  with check (school_id = (select public.mijn_school()) or (select public.is_eigenaar()));
drop policy if exists "lezen" on public.beheerrol_leden;
create policy "lezen" on public.beheerrol_leden for select to authenticated using (
  profiel_id = (select auth.uid()) or (select public.is_admin()) or (select public.is_eigenaar()));
drop policy if exists "beheren" on public.beheerrol_leden;
create policy "beheren" on public.beheerrol_leden for all to authenticated
  using ((select public.is_admin()) or (select public.is_eigenaar()))
  with check ((select public.is_admin()) or (select public.is_eigenaar()));

-- Wie een recht heeft, krijgt toegang tot de tabellen van dat onderdeel
do $$
declare r record;
begin
  for r in select * from (values
    ('accounts', 'ouder_kind', true), ('accounts', 'gebruikersnamen', false),
    ('leerkrachten', 'leerkrachten', true),
    ('rooster', 'rooster', true), ('rooster', 'rooster_leerkrachten', true), ('rooster', 'lesuren', true),
    ('rooster', 'pauzes', true), ('rooster', 'roosterwijzigingen', true),
    ('klassen', 'klassen', true), ('klassen', 'vakken', true), ('klassen', 'lesgroepen', true),
    ('klassen', 'lesgroep_leerkrachten', true), ('klassen', 'klastitularissen', true),
    ('rapporten', 'rapportperiodes', true), ('rapporten', 'rapport_open', true),
    ('rapporten', 'rapport_commentaar', false), ('rapporten', 'evaluaties', false), ('rapporten', 'scores', false),
    ('vakanties', 'vakanties', true), ('activiteiten', 'activiteiten', true),
    ('lesonderwerpen', 'lesonderwerpen', false), ('prikbord', 'prikbord', true),
    ('examens', 'examenperiodes', true), ('examens', 'examens', true), ('examens', 'toezichten', true),
    ('afwezigheden', 'afwezigheden', true)
  ) v(onderdeel, tabel, schrijven) loop
    execute format('drop policy if exists %I on public.%I', 'beheer bekijken: ' || r.onderdeel, r.tabel);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.mag(%L, ''bekijken'')))',
                   'beheer bekijken: ' || r.onderdeel, r.tabel, r.onderdeel);
    if r.schrijven then
      execute format('drop policy if exists %I on public.%I', 'beheer aanpassen: ' || r.onderdeel, r.tabel);
      execute format('create policy %I on public.%I for all to authenticated using ((select public.mag(%L, ''aanpassen''))) with check ((select public.mag(%L, ''aanpassen'')))',
                     'beheer aanpassen: ' || r.onderdeel, r.tabel, r.onderdeel, r.onderdeel);
    end if;
  end loop;
end $$;

drop policy if exists "eigen" on public.gebruikersnamen;
create policy "eigen" on public.gebruikersnamen for select to authenticated using (profiel_id = (select auth.uid()));

-- Attesten bij afwezigheden: ook wie afwezigheden mag bekijken
drop policy if exists "attest lezen" on storage.objects;
create policy "attest lezen" on storage.objects for select to authenticated using (
  bucket_id = 'attesten' and (
    public.is_eigen_of_kind(((storage.foldername(name))[1])::uuid)
    or (public.mag('afwezigheden', 'bekijken') and exists (
      select 1 from public.profielen p where p.id = ((storage.foldername(name))[1])::uuid and p.school_id = public.mijn_school()))));
drop policy if exists "attest wissen" on storage.objects;
create policy "attest wissen" on storage.objects for delete to authenticated using (
  bucket_id = 'attesten' and (
    owner_id = ((select auth.uid()))::text
    or (public.mag('afwezigheden', 'aanpassen') and exists (
      select 1 from public.profielen p where p.id = ((storage.foldername(name))[1])::uuid and p.school_id = public.mijn_school()))));
drop policy if exists "attest uploaden" on storage.objects;
create policy "attest uploaden" on storage.objects for insert to authenticated with check (
  bucket_id = 'attesten' and (
    (public.mijn_rol() = 'ouder' and public.is_eigen_of_kind(((storage.foldername(name))[1])::uuid))
    or (public.mag('afwezigheden', 'aanpassen') and exists (
      select 1 from public.profielen p where p.id = ((storage.foldername(name))[1])::uuid and p.school_id = public.mijn_school()))));

create or replace function public.rapport_zichtbaar(p_periode uuid, p_leerling uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select (public.mag('rapporten', 'bekijken') and exists (
            select 1 from public.profielen x where x.id = p_leerling and x.school_id = public.mijn_school()))
      or public.lk_van_leerling(p_leerling)
      or (public.is_eigen_of_kind(p_leerling) and exists (
            select 1 from public.rapport_open o join public.profielen p on p.klas_id = o.klas_id
             where o.periode_id = p_periode and p.id = p_leerling))
$$;

create or replace function public.examen_zichtbaar(p_periode uuid, p_lesgroep uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select ((public.mag('examens', 'bekijken') or public.mijn_rol() = 'leerkracht')
           and exists (select 1 from public.examenperiodes e where e.id = p_periode and e.school_id = public.mijn_school()))
      or (exists (select 1 from public.examenperiodes e where e.id = p_periode and e.gepubliceerd)
          and exists (select 1 from public.lesgroepen l join public.profielen p on p.klas_id = l.klas_id
                       where l.id = p_lesgroep and p.rol = 'leerling' and public.is_eigen_of_kind(p.id)))
$$;

/* ───────── 6. Accounts en leerkrachten: altijd binnen één school ───────── */
create or replace function public.nieuw_profiel() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_app_meta_data ? 'rol' and nullif(new.raw_app_meta_data->>'school_id', '') is not null then
    insert into public.profielen (id, voornaam, achternaam, rol, klas_id, school_id)
    values (
      new.id,
      coalesce(new.raw_user_meta_data->>'voornaam', split_part(new.email, '@', 1)),
      coalesce(new.raw_user_meta_data->>'achternaam', ''),
      (new.raw_app_meta_data->>'rol')::public.rol,
      nullif(new.raw_app_meta_data->>'klas_id', '')::uuid,
      (new.raw_app_meta_data->>'school_id')::uuid
    ) on conflict (id) do nothing;
  end if;
  return new;
end $$;

create or replace function public.koppel_leerkracht(p_profiel uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_email text; v_rol public.rol; v_voor text; v_achter text; v_lk uuid; v_school uuid;
begin
  select u.email, p.rol, p.voornaam, p.achternaam, p.school_id into v_email, v_rol, v_voor, v_achter, v_school
  from public.profielen p join auth.users u on u.id = p.id where p.id = p_profiel;
  if v_rol is null or v_rol not in ('leerkracht', 'admin') then return; end if;
  if exists (select 1 from public.leerkrachten where profiel_id = p_profiel) then return; end if;
  if v_email like '%@geen-mail.krijt.%' then v_email := null; end if;

  select id into v_lk from public.leerkrachten
   where school_id = v_school and profiel_id is null and v_email is not null and lower(email) = lower(v_email) limit 1;

  if v_lk is null then
    select min(id::text)::uuid into v_lk from public.leerkrachten
     where school_id = v_school and profiel_id is null
       and lower(trim(voornaam)) = lower(trim(v_voor)) and lower(trim(achternaam)) = lower(trim(v_achter))
    having count(*) = 1;
  end if;

  if v_lk is not null then
    update public.leerkrachten k set profiel_id = p_profiel,
      email = case when k.email is null and v_email is not null
                    and not exists (select 1 from public.leerkrachten o where o.school_id = v_school and lower(o.email) = lower(v_email))
                   then v_email else k.email end
     where k.id = v_lk;
  elsif v_rol = 'leerkracht' then
    insert into public.leerkrachten (voornaam, achternaam, email, profiel_id, school_id)
    values (v_voor, v_achter, v_email, p_profiel, v_school) on conflict do nothing;
  end if;
end $$;

create or replace function public.leerkracht_email_koppel() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.email := nullif(trim(coalesce(new.email, '')), '');
  if new.profiel_id is null and new.email is not null then
    select p.id into new.profiel_id
      from auth.users u join public.profielen p on p.id = u.id
     where lower(u.email) = lower(new.email) and p.rol in ('leerkracht', 'admin') and p.school_id = new.school_id
       and not exists (select 1 from public.leerkrachten k where k.profiel_id = p.id and k.id <> new.id)
     limit 1;
  end if;
  return new;
end $$;

drop function if exists public.leerkracht_emails();
create function public.leerkracht_emails() returns table (id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select k.id,
         case when k.profiel_id is null then k.email
              when u.email like '%@geen-mail.krijt.%' then null
              else u.email end
    from public.leerkrachten k
    left join auth.users u on u.id = k.profiel_id
   where k.school_id = public.mijn_school() and (public.mag('leerkrachten', 'bekijken') or public.mag('accounts', 'bekijken'))
$$;
revoke execute on function public.leerkracht_emails() from public, anon;
grant execute on function public.leerkracht_emails() to authenticated;

create or replace function public.voeg_leerkrachten_samen(p_van uuid, p_naar uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_van public.leerkrachten; v_naar public.leerkrachten; v_dienst boolean := coalesce((select auth.role()), '') = 'service_role';
begin
  if not (v_dienst or public.mag('leerkrachten', 'aanpassen') or public.mag('accounts', 'aanpassen')) then
    raise exception 'Je mag leerkrachten niet aanpassen';
  end if;
  if p_van = p_naar then return; end if;
  select * into v_van from public.leerkrachten where id = p_van for update;
  select * into v_naar from public.leerkrachten where id = p_naar for update;
  if v_van.id is null or v_naar.id is null or v_van.school_id <> v_naar.school_id
     or (not v_dienst and v_van.school_id is distinct from public.mijn_school()) then
    raise exception 'Leerkracht niet gevonden';
  end if;
  if v_van.profiel_id is not null and v_naar.profiel_id is not null then
    raise exception 'Beide leerkrachten hebben al een eigen account';
  end if;

  insert into public.lesgroep_leerkrachten (lesgroep_id, leerkracht_id, school_id)
    select lesgroep_id, p_naar, school_id from public.lesgroep_leerkrachten where leerkracht_id = p_van on conflict do nothing;
  insert into public.rooster_leerkrachten (rooster_id, leerkracht_id, school_id)
    select rooster_id, p_naar, school_id from public.rooster_leerkrachten where leerkracht_id = p_van on conflict do nothing;
  insert into public.klastitularissen (klas_id, leerkracht_id, school_id)
    select klas_id, p_naar, school_id from public.klastitularissen where leerkracht_id = p_van on conflict do nothing;
  update public.roosterwijzigingen set vervanger_id = p_naar where vervanger_id = p_van;

  delete from public.leerkrachten where id = p_van;
  update public.leerkrachten set
    profiel_id = coalesce(v_naar.profiel_id, v_van.profiel_id),
    email = coalesce(v_naar.email, v_van.email)
   where id = p_naar;
end $$;

create or replace function public.koppel_account_aan_leerkracht(p_profiel uuid, p_lk uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_huidig uuid; v_ander uuid; v_school uuid; v_dienst boolean := coalesce((select auth.role()), '') = 'service_role';
begin
  if not (v_dienst or public.mag('accounts', 'aanpassen') or public.mag('leerkrachten', 'aanpassen')) then
    raise exception 'Je mag accounts niet aanpassen';
  end if;
  select profiel_id, school_id into v_ander, v_school from public.leerkrachten where id = p_lk;
  if not found or (not v_dienst and v_school is distinct from public.mijn_school())
     or not exists (select 1 from public.profielen where id = p_profiel and school_id = v_school) then
    raise exception 'Leerkracht niet gevonden';
  end if;
  if v_ander = p_profiel then return; end if;
  if v_ander is not null then raise exception 'Deze leerkracht hoort al bij een ander account'; end if;
  select id into v_huidig from public.leerkrachten where profiel_id = p_profiel;
  if v_huidig is not null then
    perform public.voeg_leerkrachten_samen(v_huidig, p_lk);
  else
    update public.leerkrachten set profiel_id = p_profiel where id = p_lk;
  end if;
end $$;

create or replace function public.stuur_bericht(p_ontvangers uuid[], p_onderwerp text, p_inhoud text, p_antwoord_op uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid := gen_random_uuid(); v_draad uuid;
begin
  if public.mijn_rol() is null then raise exception 'Geen toegang'; end if;
  if p_antwoord_op is not null then
    if not (public.is_afzender(p_antwoord_op) or public.is_ontvanger(p_antwoord_op)) then
      raise exception 'Geen toegang tot dit bericht';
    end if;
    select draad_id into v_draad from public.berichten where id = p_antwoord_op;
  end if;
  if coalesce(array_length(p_ontvangers, 1), 0) = 0 then raise exception 'Kies minstens één ontvanger'; end if;
  insert into public.berichten (id, afzender_id, onderwerp, inhoud, antwoord_op, draad_id)
  values (v_id, (select auth.uid()), p_onderwerp, p_inhoud, p_antwoord_op, coalesce(v_draad, v_id));
  insert into public.ontvangers (bericht_id, ontvanger_id)
  select v_id, x from unnest(p_ontvangers) as x
   where x <> (select auth.uid()) and exists (select 1 from public.profielen where id = x and school_id = public.mijn_school())
  on conflict do nothing;
  return v_id;
end $$;

-- Uitnodigingen enkel binnen de eigen school
create or replace function privaat.afspraak_genodigden() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  with wie as (
    select p.id from public.profielen p
     where p.id <> new.eigenaar_id and p.school_id = new.school_id and (
           p.id = any(new.personen)
        or (p.rol = 'leerling' and p.klas_id = any(new.klassen))
        or (p.rol = 'leerling' and p.klas_id in (select l.klas_id from public.lesgroepen l where l.id = any(new.lesgroepen))))
  ), weg as (
    delete from public.afspraak_genodigden g where g.afspraak_id = new.id and g.profiel_id not in (select id from wie)
  )
  insert into public.afspraak_genodigden (afspraak_id, profiel_id, school_id)
  select new.id, id, new.school_id from wie on conflict do nothing;
  return null;
end $$;

-- Afwezigheid gemeld door een ouder: naar de directie en wie afwezigheden beheert, van die school
create or replace function privaat.beheerders_van(p_school uuid, p_onderdeel text) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(distinct p.id), '{}') from public.profielen p
   where p.school_id = p_school and (p.rol = 'admin' or exists (
     select 1 from public.beheerrol_leden l join public.beheerrollen r on r.id = l.rol_id
      where l.profiel_id = p.id and r.rechten ->> p_onderdeel = 'aanpassen'))
$$;

create or replace function privaat.na_afwezigheid() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select n.leerling_id, n.bron, n.school_id, min(n.datum) as van, max(n.datum) as tot, count(*) as aantal,
                  (array_agg(n.lesuur))[1] as uur, (array_agg(n.soort))[1] as soort
             from nieuw n group by n.leerling_id, n.bron, n.school_id loop
    if r.bron = 'ouder' then
      perform privaat.meld(privaat.beheerders_van(r.school_id, 'afwezigheden'), 'afwezigheden',
        privaat.zin('Afwezigheid gemeld', privaat.naam(r.leerling_id)),
        privaat.dag(r.van) || case when r.tot > r.van then ' t.e.m. ' || privaat.dag(r.tot) else '' end, '/beheer/afwezigheden');
    elsif r.bron = 'leerkracht' then
      perform privaat.meld(coalesce((select array_agg(ouder_id) from public.ouder_kind where kind_id = r.leerling_id), '{}'), 'afwezigheden',
        (select privaat.schoon(voornaam) from public.profielen where id = r.leerling_id) || case when r.soort = 'te_laat' then ' was te laat' else ' was afwezig' end,
        privaat.dag(r.van) || coalesce(', ' || r.uur || 'e uur', ''), '/afwezigheden');
    end if;
  end loop;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

/* ───────── 7. Mededelingen van het platform ───────── */
create table if not exists public.mededelingen (
  id uuid primary key default gen_random_uuid(),
  titel text not null check (length(trim(titel)) between 1 and 120),
  tekst text check (tekst is null or length(tekst) <= 1000),
  soort text not null default 'info' check (soort in ('info', 'let_op', 'storing')),
  doelgroep public.rol[],          -- leeg = iedereen
  scholen uuid[],                  -- leeg = alle scholen
  van timestamptz not null default now(),
  tot timestamptz,
  aangemaakt timestamptz not null default now(),
  check (tot is null or tot > van)
);
alter table public.mededelingen enable row level security;
revoke all on public.mededelingen from anon;
drop policy if exists "lezen" on public.mededelingen;
create policy "lezen" on public.mededelingen for select to authenticated using (
  (select public.is_eigenaar())
  or (van <= now() and (tot is null or tot > now())
      and (scholen is null or cardinality(scholen) = 0 or (select public.mijn_school()) = any(scholen))
      and (doelgroep is null or cardinality(doelgroep) = 0 or (select public.mijn_rol()) = any(doelgroep))));
drop policy if exists "eigenaar" on public.mededelingen;
create policy "eigenaar" on public.mededelingen for all to authenticated
  using ((select public.is_eigenaar())) with check ((select public.is_eigenaar()));

/* ───────── 8. Platform: cijfers, status, scholen en accounts (enkel voor de eigenaar) ───────── */
create or replace function public.platform_scholen() returns table (
  id uuid, naam text, afkorting text, kleur text, logo text, schooljaar text, actief boolean, aangemaakt timestamptz,
  leerlingen bigint, leerkrachten bigint, ouders bigint, directie bigint, actief_7d bigint, actief_30d bigint, laatst timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_eigenaar() then raise exception 'Enkel voor de beheerder van Krijt'; end if;
  return query
  select s.id, s.naam, s.afkorting, s.kleur, s.logo, s.schooljaar, s.actief, s.aangemaakt,
         count(*) filter (where p.rol = 'leerling'), count(*) filter (where p.rol = 'leerkracht'),
         count(*) filter (where p.rol = 'ouder'), count(*) filter (where p.rol = 'admin'),
         count(*) filter (where u.last_sign_in_at > now() - interval '7 days'),
         count(*) filter (where u.last_sign_in_at > now() - interval '30 days'),
         max(u.last_sign_in_at)
    from public.scholen s
    left join public.profielen p on p.school_id = s.id
    left join auth.users u on u.id = p.id
   group by s.id order by s.naam;
end $$;

create or replace function public.platform_cijfers(p_school uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not public.is_eigenaar() then raise exception 'Enkel voor de beheerder van Krijt'; end if;
  select jsonb_build_object(
    'accounts', (select count(*) from public.profielen where p_school is null or school_id = p_school),
    'actief_vandaag', (select count(*) from public.profielen p join auth.users u on u.id = p.id
                        where (p_school is null or p.school_id = p_school) and u.last_sign_in_at > now() - interval '1 day'),
    'actief_7d', (select count(*) from public.profielen p join auth.users u on u.id = p.id
                   where (p_school is null or p.school_id = p_school) and u.last_sign_in_at > now() - interval '7 days'),
    'actief_30d', (select count(*) from public.profielen p join auth.users u on u.id = p.id
                    where (p_school is null or p.school_id = p_school) and u.last_sign_in_at > now() - interval '30 days'),
    'nooit_aangemeld', (select count(*) from public.profielen p join auth.users u on u.id = p.id
                         where (p_school is null or p.school_id = p_school) and u.last_sign_in_at is null),
    'push', (select count(distinct a.profiel_id) from public.push_abonnementen a join public.profielen p on p.id = a.profiel_id
              where p_school is null or p.school_id = p_school),
    'items_7d', (select count(*) from public.agenda_items where (p_school is null or school_id = p_school) and created_at > now() - interval '7 days'),
    'berichten_7d', (select count(*) from public.berichten where (p_school is null or school_id = p_school) and created_at > now() - interval '7 days'),
    'scores_7d', (select count(*) from public.scores where (p_school is null or school_id = p_school) and updated_at > now() - interval '7 days'),
    'afwezigheden_7d', (select count(*) from public.afwezigheden where (p_school is null or school_id = p_school) and created_at > now() - interval '7 days'),
    'klassen', (select count(*) from public.klassen where p_school is null or school_id = p_school),
    'lesgroepen', (select count(*) from public.lesgroepen where p_school is null or school_id = p_school),
    'aanmeldingen_per_dag', (
      select coalesce(jsonb_agg(jsonb_build_object('dag', d::date, 'aantal', (
               select count(*) from public.profielen p join auth.users u on u.id = p.id
                where (p_school is null or p.school_id = p_school) and u.last_sign_in_at::date = d::date)) order by d), '[]'::jsonb)
        from generate_series(current_date - 13, current_date, interval '1 day') d)
  ) into v;
  return v;
end $$;

create or replace function public.platform_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v jsonb;
begin
  if not public.is_eigenaar() then raise exception 'Enkel voor de beheerder van Krijt'; end if;
  select jsonb_build_object(
    'databank_mb', round(pg_database_size(current_database()) / 1048576.0, 1),
    'accounts', (select count(*) from auth.users),
    'zonder_profiel', (select count(*) from auth.users u where not exists (select 1 from public.profielen p where p.id = u.id)
                         and not exists (select 1 from public.platform_eigenaars e where e.user_id = u.id)),
    'meldingen_24u', (select count(*) from public.meldingen_wachtrij where created_at > now() - interval '24 hours'),
    'meldingen_verstuurd_24u', (select count(*) from public.meldingen_wachtrij where created_at > now() - interval '24 hours' and verstuurd_op is not null),
    'meldingen_wachtend', (select count(*) from public.meldingen_wachtrij where verstuurd_op is null and created_at > now() - interval '7 days'),
    'meldingen_fouten_24u', (select count(*) from public.meldingen_wachtrij where created_at > now() - interval '24 hours'
                               and resultaat is not null and resultaat ~* 'fout|error|mislukt'),
    'laatste_fout', (select jsonb_build_object('wanneer', created_at, 'resultaat', left(resultaat, 200)) from public.meldingen_wachtrij
                      where resultaat is not null and resultaat ~* 'fout|error|mislukt' order by created_at desc limit 1),
    'laatste_melding', (select max(created_at) from public.meldingen_wachtrij),
    'push_abonnementen', (select count(*) from public.push_abonnementen),
    'tijd', now()
  ) into v;
  return v;
end $$;

-- Personeel van een school (directie en leerkrachten) met hun rollen, voor de platform-app
create or replace function public.platform_personeel(p_school uuid) returns table (
  id uuid, voornaam text, achternaam text, rol public.rol, email text, gebruikersnaam text,
  laatst timestamptz, geblokkeerd boolean, rollen uuid[])
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_eigenaar() then raise exception 'Enkel voor de beheerder van Krijt'; end if;
  return query
  select p.id, p.voornaam, p.achternaam, p.rol,
         case when u.email like '%@geen-mail.krijt.%' then null else u.email::text end,
         g.naam, u.last_sign_in_at, coalesce(u.banned_until > now(), false),
         coalesce((select array_agg(l.rol_id) from public.beheerrol_leden l where l.profiel_id = p.id), '{}')
    from public.profielen p join auth.users u on u.id = p.id
    left join public.gebruikersnamen g on g.profiel_id = p.id
   where p.school_id = p_school and p.rol in ('admin', 'leerkracht')
   order by p.rol, p.achternaam, p.voornaam;
end $$;

-- Nieuwe school, met de lesuren en pauzes van een bestaande school als vertrekpunt
create or replace function public.platform_school_maken(p_naam text, p_afkorting text, p_kleur text, p_schooljaar text, p_kopieer_van uuid default null)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not public.is_eigenaar() then raise exception 'Enkel voor de beheerder van Krijt'; end if;
  insert into public.scholen (naam, afkorting, kleur, schooljaar)
  values (trim(p_naam), nullif(trim(coalesce(p_afkorting, '')), ''), nullif(p_kleur, ''), nullif(trim(coalesce(p_schooljaar, '')), ''))
  returning id into v;
  if p_kopieer_van is not null then
    insert into public.lesuren (school_id, nummer, begin, einde) select v, nummer, begin, einde from public.lesuren where school_id = p_kopieer_van;
    insert into public.pauzes (school_id, na_lesuur, naam) select v, na_lesuur, naam from public.pauzes where school_id = p_kopieer_van;
  end if;
  return v;
end $$;

revoke execute on function public.platform_scholen(), public.platform_cijfers(uuid), public.platform_status(),
  public.platform_personeel(uuid), public.platform_school_maken(text, text, text, text, uuid), public.is_eigenaar() from public, anon;
grant execute on function public.platform_scholen(), public.platform_cijfers(uuid), public.platform_status(),
  public.platform_personeel(uuid), public.platform_school_maken(text, text, text, text, uuid), public.is_eigenaar() to authenticated;
