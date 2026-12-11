-- Krijt – volledig databaseschema voor een NIEUWE, lege omgeving (zonder demogegevens).
-- Voer dit één keer uit in de SQL-editor van een nieuw Supabase-project.

create type public.rol as enum ('leerling','leerkracht','ouder','admin');
create type public.item_type as enum ('taak','toets','meebrengen','info');
create type public.materiaal_type as enum ('bestand','link','notitie');
create type public.wijziging_soort as enum ('vervalt','wijziging','extra');

create table public.klassen (
  id uuid primary key default gen_random_uuid(),
  naam text not null unique,
  richting text,
  created_at timestamptz not null default now()
);

create table public.profielen (
  id uuid primary key references auth.users(id) on delete cascade,
  voornaam text not null,
  achternaam text not null,
  rol public.rol not null,
  klas_id uuid references public.klassen(id) on delete set null,
  kleur text not null default '#0f5c4d',
  studie_voorkeur jsonb not null default '{"1":90,"2":90,"3":120,"4":90,"5":60,"6":180,"0":150}',
  created_at timestamptz not null default now()
);
create index on public.profielen(klas_id);

create table public.ouder_kind (
  ouder_id uuid not null references public.profielen(id) on delete cascade,
  kind_id uuid not null references public.profielen(id) on delete cascade,
  primary key (ouder_id, kind_id)
);
create index on public.ouder_kind(kind_id);

create table public.vakken (
  id uuid primary key default gen_random_uuid(),
  naam text not null unique,
  kort text not null,
  kleur text not null default '#0e6b5c'
);

create table public.lesgroepen (
  id uuid primary key default gen_random_uuid(),
  vak_id uuid not null references public.vakken(id) on delete cascade,
  klas_id uuid not null references public.klassen(id) on delete cascade,
  leerkracht_id uuid references public.profielen(id) on delete set null,
  unique (vak_id, klas_id)
);
create index on public.lesgroepen(klas_id);
create index on public.lesgroepen(leerkracht_id);

create table public.lesuren (
  nummer smallint primary key check (nummer between 1 and 12),
  begin time not null,
  einde time not null,
  check (einde > begin)
);
insert into public.lesuren values
 (1,'08:25','09:15'),(2,'09:15','10:05'),(3,'10:20','11:10'),(4,'11:10','12:00'),
 (5,'12:55','13:45'),(6,'13:45','14:35'),(7,'14:45','15:35'),(8,'15:35','16:25');

create table public.rooster (
  id uuid primary key default gen_random_uuid(),
  lesgroep_id uuid not null references public.lesgroepen(id) on delete cascade,
  weekdag smallint not null check (weekdag between 1 and 5),
  lesuur smallint not null constraint rooster_lesuur_check check (lesuur between 1 and 12),
  lokaal text
);
create index on public.rooster(lesgroep_id);

create table public.roosterwijzigingen (
  id uuid primary key default gen_random_uuid(),
  datum date not null,
  lesgroep_id uuid not null references public.lesgroepen(id) on delete cascade,
  lesuur smallint not null check (lesuur between 1 and 12),
  soort public.wijziging_soort not null,
  lokaal text,
  vervanger_id uuid references public.profielen(id) on delete set null,
  opmerking text check (length(opmerking) <= 300),
  auteur_id uuid references public.profielen(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  unique (datum, lesgroep_id, lesuur)
);
create index on public.roosterwijzigingen(datum);
create index on public.roosterwijzigingen(lesgroep_id);
create index on public.roosterwijzigingen(vervanger_id);
create index on public.roosterwijzigingen(auteur_id);

create table public.agenda_items (
  id uuid primary key default gen_random_uuid(),
  lesgroep_id uuid not null references public.lesgroepen(id) on delete cascade,
  type public.item_type not null,
  titel text not null check (length(titel) between 1 and 200),
  beschrijving text,
  datum date not null,
  lesuur smallint constraint agenda_items_lesuur_check check (lesuur between 1 and 12),
  studietijd integer check (studietijd between 0 and 2000),
  auteur_id uuid references public.profielen(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.agenda_items(lesgroep_id, datum);
create index on public.agenda_items(datum);
create index on public.agenda_items(auteur_id);

create table public.item_status (
  item_id uuid not null references public.agenda_items(id) on delete cascade,
  leerling_id uuid not null references public.profielen(id) on delete cascade default auth.uid(),
  klaar boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (item_id, leerling_id)
);
create index on public.item_status(leerling_id);

create table public.evaluaties (
  id uuid primary key default gen_random_uuid(),
  lesgroep_id uuid not null references public.lesgroepen(id) on delete cascade,
  titel text not null check (length(titel) between 1 and 200),
  datum date not null default current_date,
  max_score numeric not null default 20 check (max_score > 0),
  periode text not null default 'DW1',
  gepubliceerd boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.evaluaties(lesgroep_id);

create table public.scores (
  evaluatie_id uuid not null references public.evaluaties(id) on delete cascade,
  leerling_id uuid not null references public.profielen(id) on delete cascade,
  score numeric check (score >= 0),
  opmerking text,
  updated_at timestamptz not null default now(),
  primary key (evaluatie_id, leerling_id)
);
create index on public.scores(leerling_id);

create table public.berichten (
  id uuid primary key default gen_random_uuid(),
  afzender_id uuid not null references public.profielen(id) on delete cascade,
  onderwerp text not null check (length(onderwerp) between 1 and 200),
  inhoud text not null check (length(inhoud) between 1 and 20000),
  antwoord_op uuid references public.berichten(id) on delete set null,
  draad_id uuid not null,
  created_at timestamptz not null default now()
);
create index on public.berichten(afzender_id);
create index on public.berichten(draad_id);
create index on public.berichten(antwoord_op);

create table public.ontvangers (
  bericht_id uuid not null references public.berichten(id) on delete cascade,
  ontvanger_id uuid not null references public.profielen(id) on delete cascade,
  gelezen_op timestamptz,
  gearchiveerd boolean not null default false,
  primary key (bericht_id, ontvanger_id)
);
create index on public.ontvangers(ontvanger_id);

create table public.materialen (
  id uuid primary key default gen_random_uuid(),
  lesgroep_id uuid not null references public.lesgroepen(id) on delete cascade,
  map text not null default 'Algemeen',
  titel text not null check (length(titel) between 1 and 200),
  type public.materiaal_type not null,
  url text,
  pad text,
  inhoud text,
  auteur_id uuid references public.profielen(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.materialen(lesgroep_id);
create index on public.materialen(auteur_id);

create table public.prikbord (
  id uuid primary key default gen_random_uuid(),
  titel text not null,
  inhoud text not null,
  doelgroep public.rol[] not null default '{leerling,leerkracht,ouder,admin}',
  vastgepind boolean not null default false,
  auteur_id uuid references public.profielen(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.prikbord(auteur_id);

create table public.studiesessies (
  id uuid primary key default gen_random_uuid(),
  leerling_id uuid not null references public.profielen(id) on delete cascade default auth.uid(),
  item_id uuid references public.agenda_items(id) on delete cascade,
  datum date not null,
  minuten integer not null check (minuten between 5 and 600),
  klaar boolean not null default false
);
create index on public.studiesessies(leerling_id, datum);
create index on public.studiesessies(item_id);

-- ===== Hulpfuncties =====
create or replace function public.mijn_rol() returns public.rol
language sql stable security definer set search_path = '' as $$
  select rol from public.profielen where id = (select auth.uid())
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select rol = 'admin' from public.profielen where id = (select auth.uid())), false)
$$;

create or replace function public.geeft_les(lg uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.lesgroepen where id = lg and leerkracht_id = (select auth.uid()))
$$;

create or replace function public.mijn_klassen() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select klas_id from public.profielen where id = (select auth.uid()) and klas_id is not null
  union
  select p.klas_id from public.ouder_kind ok join public.profielen p on p.id = ok.kind_id
   where ok.ouder_id = (select auth.uid()) and p.klas_id is not null
$$;

create or replace function public.lesgroep_zichtbaar(lg uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.geeft_les(lg) or exists (
    select 1 from public.lesgroepen l where l.id = lg and l.klas_id in (select public.mijn_klassen()))
$$;

create or replace function public.is_eigen_of_kind(p uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p = (select auth.uid())
      or exists (select 1 from public.ouder_kind where ouder_id = (select auth.uid()) and kind_id = p)
      or public.is_admin()
$$;

create or replace function public.is_afzender(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.berichten where id = b and afzender_id = (select auth.uid()))
$$;

create or replace function public.is_ontvanger(b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.ontvangers where bericht_id = b and ontvanger_id = (select auth.uid()))
$$;

create or replace function public.mag_draad_zien(d uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.berichten b
    where b.draad_id = d and (b.afzender_id = (select auth.uid())
       or exists (select 1 from public.ontvangers o where o.bericht_id = b.id and o.ontvanger_id = (select auth.uid()))))
$$;

create or replace function public.pad_lesgroep(p text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return split_part(p, '/', 1)::uuid;
exception when others then
  return null;
end $$;

-- Bericht versturen (atomair)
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
   where x <> (select auth.uid()) and exists (select 1 from public.profielen where id = x)
  on conflict do nothing;
  return v_id;
end $$;

-- Nieuw profiel bij nieuwe gebruiker (rol enkel via app_metadata = door de directie)
create or replace function public.nieuw_profiel() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_app_meta_data ? 'rol' then
    insert into public.profielen (id, voornaam, achternaam, rol, klas_id)
    values (
      new.id,
      coalesce(new.raw_user_meta_data->>'voornaam', split_part(new.email, '@', 1)),
      coalesce(new.raw_user_meta_data->>'achternaam', ''),
      (new.raw_app_meta_data->>'rol')::public.rol,
      nullif(new.raw_app_meta_data->>'klas_id', '')::uuid
    ) on conflict (id) do nothing;
  end if;
  return new;
end $$;
create trigger op_nieuwe_gebruiker after insert on auth.users
  for each row execute function public.nieuw_profiel();

-- Rechten op functies: niet publiek, wel voor aangemelde gebruikers (nodig voor RLS)
revoke execute on function public.nieuw_profiel() from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array['public.mijn_rol()','public.is_admin()','public.geeft_les(uuid)','public.mijn_klassen()','public.lesgroep_zichtbaar(uuid)',
    'public.is_eigen_of_kind(uuid)','public.is_afzender(uuid)','public.is_ontvanger(uuid)','public.mag_draad_zien(uuid)',
    'public.stuur_bericht(uuid[], text, text, uuid)','public.pad_lesgroep(text)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
alter default privileges in schema public revoke execute on functions from public, anon;

-- ===== Row Level Security =====
alter table public.klassen enable row level security;
alter table public.profielen enable row level security;
alter table public.ouder_kind enable row level security;
alter table public.vakken enable row level security;
alter table public.lesgroepen enable row level security;
alter table public.lesuren enable row level security;
alter table public.rooster enable row level security;
alter table public.roosterwijzigingen enable row level security;
alter table public.agenda_items enable row level security;
alter table public.item_status enable row level security;
alter table public.evaluaties enable row level security;
alter table public.scores enable row level security;
alter table public.berichten enable row level security;
alter table public.ontvangers enable row level security;
alter table public.materialen enable row level security;
alter table public.prikbord enable row level security;
alter table public.studiesessies enable row level security;

create policy "lezen" on public.klassen for select to authenticated using (public.mijn_rol() is not null);
create policy "admin" on public.klassen for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "lezen" on public.vakken for select to authenticated using (public.mijn_rol() is not null);
create policy "admin" on public.vakken for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "lezen" on public.lesgroepen for select to authenticated using (public.mijn_rol() is not null);
create policy "admin" on public.lesgroepen for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "lezen" on public.lesuren for select to authenticated using (public.mijn_rol() is not null);
create policy "admin" on public.lesuren for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "lezen" on public.rooster for select to authenticated using (public.mijn_rol() is not null);
create policy "admin" on public.rooster for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "lezen" on public.roosterwijzigingen for select to authenticated using (public.mijn_rol() is not null);
create policy "admin" on public.roosterwijzigingen for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "lezen" on public.profielen for select to authenticated using (public.mijn_rol() is not null);
create policy "eigen profiel" on public.profielen for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke update on public.profielen from authenticated;
grant update (voornaam, achternaam, kleur, studie_voorkeur) on public.profielen to authenticated;
revoke insert, delete on public.profielen from authenticated;

create policy "lezen" on public.ouder_kind for select to authenticated using (
  ouder_id = (select auth.uid()) or kind_id = (select auth.uid())
  or public.mijn_rol() in ('leerkracht','admin'));
create policy "admin" on public.ouder_kind for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "lezen" on public.agenda_items for select to authenticated using (public.lesgroep_zichtbaar(lesgroep_id));
create policy "leerkracht maakt" on public.agenda_items for insert to authenticated with check (public.geeft_les(lesgroep_id));
create policy "leerkracht wijzigt" on public.agenda_items for update to authenticated using (public.geeft_les(lesgroep_id)) with check (public.geeft_les(lesgroep_id));
create policy "leerkracht wist" on public.agenda_items for delete to authenticated using (public.geeft_les(lesgroep_id));

create policy "lezen" on public.item_status for select to authenticated using (
  public.is_eigen_of_kind(leerling_id)
  or exists (select 1 from public.agenda_items a where a.id = item_id and public.geeft_les(a.lesgroep_id)));
create policy "eigen status" on public.item_status for insert to authenticated with check (leerling_id = (select auth.uid()));
create policy "eigen status wijzigen" on public.item_status for update to authenticated using (leerling_id = (select auth.uid())) with check (leerling_id = (select auth.uid()));
create policy "eigen status wissen" on public.item_status for delete to authenticated using (leerling_id = (select auth.uid()));

create policy "lezen" on public.evaluaties for select to authenticated using (
  public.geeft_les(lesgroep_id) or (gepubliceerd and public.lesgroep_zichtbaar(lesgroep_id)));
create policy "leerkracht maakt" on public.evaluaties for insert to authenticated with check (public.geeft_les(lesgroep_id));
create policy "leerkracht wijzigt" on public.evaluaties for update to authenticated using (public.geeft_les(lesgroep_id)) with check (public.geeft_les(lesgroep_id));
create policy "leerkracht wist" on public.evaluaties for delete to authenticated using (public.geeft_les(lesgroep_id));

create policy "lezen" on public.scores for select to authenticated using (
  exists (select 1 from public.evaluaties e where e.id = evaluatie_id
          and (public.geeft_les(e.lesgroep_id) or (e.gepubliceerd and public.is_eigen_of_kind(leerling_id)))));
create policy "leerkracht maakt" on public.scores for insert to authenticated with check (
  exists (select 1 from public.evaluaties e where e.id = evaluatie_id and public.geeft_les(e.lesgroep_id)));
create policy "leerkracht wijzigt" on public.scores for update to authenticated using (
  exists (select 1 from public.evaluaties e where e.id = evaluatie_id and public.geeft_les(e.lesgroep_id)))
  with check (exists (select 1 from public.evaluaties e where e.id = evaluatie_id and public.geeft_les(e.lesgroep_id)));
create policy "leerkracht wist" on public.scores for delete to authenticated using (
  exists (select 1 from public.evaluaties e where e.id = evaluatie_id and public.geeft_les(e.lesgroep_id)));

create policy "lezen" on public.berichten for select to authenticated using (
  afzender_id = (select auth.uid()) or public.is_ontvanger(id) or public.mag_draad_zien(draad_id));
create policy "lezen" on public.ontvangers for select to authenticated using (
  ontvanger_id = (select auth.uid()) or public.is_afzender(bericht_id));
create policy "eigen markeren" on public.ontvangers for update to authenticated
  using (ontvanger_id = (select auth.uid())) with check (ontvanger_id = (select auth.uid()));
revoke insert, update, delete on public.berichten from authenticated;
revoke insert, update, delete on public.ontvangers from authenticated;
grant update (gelezen_op, gearchiveerd) on public.ontvangers to authenticated;

create policy "lezen" on public.materialen for select to authenticated using (public.lesgroep_zichtbaar(lesgroep_id));
create policy "leerkracht maakt" on public.materialen for insert to authenticated with check (public.geeft_les(lesgroep_id));
create policy "leerkracht wijzigt" on public.materialen for update to authenticated using (public.geeft_les(lesgroep_id)) with check (public.geeft_les(lesgroep_id));
create policy "leerkracht wist" on public.materialen for delete to authenticated using (public.geeft_les(lesgroep_id));

create policy "lezen" on public.prikbord for select to authenticated using (
  public.is_admin() or public.mijn_rol() = any (doelgroep));
create policy "admin" on public.prikbord for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy "lezen" on public.studiesessies for select to authenticated using (public.is_eigen_of_kind(leerling_id));
create policy "eigen maken" on public.studiesessies for insert to authenticated with check (leerling_id = (select auth.uid()));
create policy "eigen wijzigen" on public.studiesessies for update to authenticated using (leerling_id = (select auth.uid())) with check (leerling_id = (select auth.uid()));
create policy "eigen wissen" on public.studiesessies for delete to authenticated using (leerling_id = (select auth.uid()));

-- ===== Bestanden =====
insert into storage.buckets (id, name, public, file_size_limit)
values ('materialen', 'materialen', false, 52428800)
on conflict (id) do nothing;
create policy "materiaal lezen" on storage.objects for select to authenticated
  using (bucket_id = 'materialen' and public.lesgroep_zichtbaar(public.pad_lesgroep(name)));
create policy "materiaal uploaden" on storage.objects for insert to authenticated
  with check (bucket_id = 'materialen' and public.geeft_les(public.pad_lesgroep(name)));
create policy "materiaal wissen" on storage.objects for delete to authenticated
  using (bucket_id = 'materialen' and public.geeft_les(public.pad_lesgroep(name)));

-- ===== Realtime voor nieuwe berichten =====
alter publication supabase_realtime add table public.ontvangers;


-- ───────── Update 002: leerkrachten met of zonder account ─────────

create table public.leerkrachten (
  id uuid primary key default gen_random_uuid(),
  voornaam text not null check (length(voornaam) between 1 and 100),
  achternaam text not null default '',
  email text,
  profiel_id uuid unique references public.profielen(id) on delete set null,
  created_at timestamptz not null default now()
);
create unique index leerkrachten_email_uniek on public.leerkrachten (lower(email)) where email is not null and email <> '';

create table public.lesgroep_leerkrachten (
  lesgroep_id uuid not null references public.lesgroepen(id) on delete cascade,
  leerkracht_id uuid not null references public.leerkrachten(id) on delete cascade,
  primary key (lesgroep_id, leerkracht_id)
);
create index on public.lesgroep_leerkrachten(leerkracht_id);

-- Afwijkende leerkrachten voor één lesuur van het weekrooster (leeg = zoals bij het vak)
create table public.rooster_leerkrachten (
  rooster_id uuid not null references public.rooster(id) on delete cascade,
  leerkracht_id uuid not null references public.leerkrachten(id) on delete cascade,
  primary key (rooster_id, leerkracht_id)
);
create index on public.rooster_leerkrachten(leerkracht_id);

-- Bestaande koppelingen overnemen
insert into public.leerkrachten (voornaam, achternaam, email, profiel_id)
select p.voornaam, p.achternaam, u.email, p.id
from public.profielen p join auth.users u on u.id = p.id
where p.rol = 'leerkracht' or p.id in (select leerkracht_id from public.lesgroepen where leerkracht_id is not null);

insert into public.lesgroep_leerkrachten (lesgroep_id, leerkracht_id)
select l.id, k.id from public.lesgroepen l join public.leerkrachten k on k.profiel_id = l.leerkracht_id;

-- Vervanger verwijst voortaan naar een leerkracht (ook zonder account)
alter table public.roosterwijzigingen add column vervanger uuid references public.leerkrachten(id) on delete set null;
update public.roosterwijzigingen w set vervanger = k.id from public.leerkrachten k where k.profiel_id = w.vervanger_id;
alter table public.roosterwijzigingen drop column vervanger_id;
alter table public.roosterwijzigingen rename column vervanger to vervanger_id;
create index on public.roosterwijzigingen(vervanger_id);

-- Rechten: wie geeft les in een lesgroep?
create or replace function public.mijn_leerkracht() returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.leerkrachten where profiel_id = (select auth.uid())
$$;

create or replace function public.geeft_les(lg uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin()
    or exists (
      select 1 from public.lesgroep_leerkrachten ll join public.leerkrachten k on k.id = ll.leerkracht_id
      where ll.lesgroep_id = lg and k.profiel_id = (select auth.uid()))
    or exists (
      select 1 from public.rooster r
        join public.rooster_leerkrachten rl on rl.rooster_id = r.id
        join public.leerkrachten k on k.id = rl.leerkracht_id
      where r.lesgroep_id = lg and k.profiel_id = (select auth.uid()))
$$;

alter table public.lesgroepen drop column leerkracht_id;

-- Automatisch koppelen: een account met hetzelfde e-mailadres als een leerkracht
create or replace function public.koppel_leerkracht(p_profiel uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_email text; v_rol public.rol; v_voor text; v_achter text;
begin
  select u.email, p.rol, p.voornaam, p.achternaam into v_email, v_rol, v_voor, v_achter
  from public.profielen p join auth.users u on u.id = p.id where p.id = p_profiel;
  if v_rol is null or v_rol not in ('leerkracht', 'admin') then return; end if;
  if exists (select 1 from public.leerkrachten where profiel_id = p_profiel) then return; end if;
  update public.leerkrachten set profiel_id = p_profiel
   where profiel_id is null and v_email is not null and lower(email) = lower(v_email);
  if not found and v_rol = 'leerkracht' then
    insert into public.leerkrachten (voornaam, achternaam, email, profiel_id)
    values (v_voor, v_achter, v_email, p_profiel) on conflict do nothing;
  end if;
end $$;

create or replace function public.na_profiel() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.koppel_leerkracht(new.id);
  return new;
end $$;
create trigger koppel_na_profiel after insert or update of rol on public.profielen
  for each row execute function public.na_profiel();

create or replace function public.leerkracht_email_koppel() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.email := nullif(trim(coalesce(new.email, '')), '');
  if new.profiel_id is null and new.email is not null then
    select p.id into new.profiel_id
      from auth.users u join public.profielen p on p.id = u.id
     where lower(u.email) = lower(new.email) and p.rol in ('leerkracht', 'admin')
       and not exists (select 1 from public.leerkrachten k where k.profiel_id = p.id and k.id <> new.id)
     limit 1;
  end if;
  return new;
end $$;
create trigger leerkracht_koppel before insert or update of email on public.leerkrachten
  for each row execute function public.leerkracht_email_koppel();

-- E-mailadressen van leerkrachten zijn enkel zichtbaar voor de directie
create or replace function public.leerkracht_emails() returns table (id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select id, email from public.leerkrachten where public.is_admin()
$$;

revoke execute on function public.koppel_leerkracht(uuid) from public, anon, authenticated;
revoke execute on function public.na_profiel() from public, anon, authenticated;
revoke execute on function public.leerkracht_email_koppel() from public, anon, authenticated;
revoke execute on function public.mijn_leerkracht() from public, anon;
revoke execute on function public.leerkracht_emails() from public, anon;
revoke execute on function public.geeft_les(uuid) from public, anon;
grant execute on function public.mijn_leerkracht() to authenticated;
grant execute on function public.leerkracht_emails() to authenticated;
grant execute on function public.geeft_les(uuid) to authenticated;

alter table public.leerkrachten enable row level security;
alter table public.lesgroep_leerkrachten enable row level security;
alter table public.rooster_leerkrachten enable row level security;
revoke all on public.leerkrachten, public.lesgroep_leerkrachten, public.rooster_leerkrachten from anon;
revoke select on public.leerkrachten from authenticated;
grant select (id, voornaam, achternaam, profiel_id, created_at) on public.leerkrachten to authenticated;
create policy "lezen" on public.leerkrachten for select to authenticated using (public.mijn_rol() is not null);
create policy "admin" on public.leerkrachten for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "lezen" on public.lesgroep_leerkrachten for select to authenticated using (public.mijn_rol() is not null);
create policy "admin" on public.lesgroep_leerkrachten for all to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "lezen" on public.rooster_leerkrachten for select to authenticated using (public.mijn_rol() is not null);
create policy "admin" on public.rooster_leerkrachten for all to authenticated using (public.is_admin()) with check (public.is_admin());


-- ───────── Update 003: koppelen zonder dubbels + samenvoegen ─────────

-- Koppel een (nieuw) account aan een bestaande leerkracht: eerst op e-mail, dan op naam.
-- Enkel als er niets past en de rol 'leerkracht' is, komt er een nieuwe leerkracht bij.
create or replace function public.koppel_leerkracht(p_profiel uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_email text; v_rol public.rol; v_voor text; v_achter text; v_lk uuid;
begin
  select u.email, p.rol, p.voornaam, p.achternaam into v_email, v_rol, v_voor, v_achter
  from public.profielen p join auth.users u on u.id = p.id where p.id = p_profiel;
  if v_rol is null or v_rol not in ('leerkracht', 'admin') then return; end if;
  if exists (select 1 from public.leerkrachten where profiel_id = p_profiel) then return; end if;

  select id into v_lk from public.leerkrachten
   where profiel_id is null and v_email is not null and lower(email) = lower(v_email) limit 1;

  if v_lk is null then
    select min(id::text)::uuid into v_lk from public.leerkrachten
     where profiel_id is null
       and lower(trim(voornaam)) = lower(trim(v_voor)) and lower(trim(achternaam)) = lower(trim(v_achter))
    having count(*) = 1;
  end if;

  if v_lk is not null then
    update public.leerkrachten k set profiel_id = p_profiel,
      email = case when k.email is null and v_email is not null
                    and not exists (select 1 from public.leerkrachten o where lower(o.email) = lower(v_email))
                   then v_email else k.email end
     where k.id = v_lk;
  elsif v_rol = 'leerkracht' then
    insert into public.leerkrachten (voornaam, achternaam, email, profiel_id)
    values (v_voor, v_achter, v_email, p_profiel) on conflict do nothing;
  end if;
end $$;

-- Twee leerkrachten samenvoegen: vakken, lesuren, vervangingen en account gaan naar p_naar.
create or replace function public.voeg_leerkrachten_samen(p_van uuid, p_naar uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_van public.leerkrachten; v_naar public.leerkrachten;
begin
  if not (public.is_admin() or coalesce((select auth.role()), '') = 'service_role') then
    raise exception 'Enkel voor de directie';
  end if;
  if p_van = p_naar then return; end if;
  select * into v_van from public.leerkrachten where id = p_van for update;
  select * into v_naar from public.leerkrachten where id = p_naar for update;
  if v_van.id is null or v_naar.id is null then raise exception 'Leerkracht niet gevonden'; end if;
  if v_van.profiel_id is not null and v_naar.profiel_id is not null then
    raise exception 'Beide leerkrachten hebben al een eigen account';
  end if;

  insert into public.lesgroep_leerkrachten (lesgroep_id, leerkracht_id)
    select lesgroep_id, p_naar from public.lesgroep_leerkrachten where leerkracht_id = p_van on conflict do nothing;
  insert into public.rooster_leerkrachten (rooster_id, leerkracht_id)
    select rooster_id, p_naar from public.rooster_leerkrachten where leerkracht_id = p_van on conflict do nothing;
  update public.roosterwijzigingen set vervanger_id = p_naar where vervanger_id = p_van;

  delete from public.leerkrachten where id = p_van;
  update public.leerkrachten set
    profiel_id = coalesce(v_naar.profiel_id, v_van.profiel_id),
    email = coalesce(v_naar.email, v_van.email)
   where id = p_naar;
end $$;

-- Account expliciet aan een leerkracht koppelen (gebruikt bij 'Nieuwe gebruiker' en 'Bewerken').
create or replace function public.koppel_account_aan_leerkracht(p_profiel uuid, p_lk uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_huidig uuid; v_ander uuid;
begin
  if not (public.is_admin() or coalesce((select auth.role()), '') = 'service_role') then
    raise exception 'Enkel voor de directie';
  end if;
  select profiel_id into v_ander from public.leerkrachten where id = p_lk;
  if not found then raise exception 'Leerkracht niet gevonden'; end if;
  if v_ander = p_profiel then return; end if;
  if v_ander is not null then raise exception 'Deze leerkracht hoort al bij een ander account'; end if;
  select id into v_huidig from public.leerkrachten where profiel_id = p_profiel;
  if v_huidig is not null then
    perform public.voeg_leerkrachten_samen(v_huidig, p_lk);
  else
    update public.leerkrachten set profiel_id = p_profiel where id = p_lk;
  end if;
end $$;

revoke execute on function public.koppel_leerkracht(uuid) from public, anon, authenticated;
revoke execute on function public.voeg_leerkrachten_samen(uuid, uuid) from public, anon;
revoke execute on function public.koppel_account_aan_leerkracht(uuid, uuid) from public, anon;
grant execute on function public.voeg_leerkrachten_samen(uuid, uuid) to authenticated, service_role;
grant execute on function public.koppel_account_aan_leerkracht(uuid, uuid) to authenticated, service_role;


-- ───────── Update 004: mappen en materiaal bij een les ─────────

create table public.mappen (
  id uuid primary key default gen_random_uuid(),
  lesgroep_id uuid not null references public.lesgroepen(id) on delete cascade,
  ouder_id uuid references public.mappen(id) on delete cascade,
  naam text not null check (length(trim(naam)) between 1 and 100),
  created_at timestamptz not null default now()
);
create index on public.mappen(lesgroep_id);
create index on public.mappen(ouder_id);

alter table public.materialen
  add column map_id uuid references public.mappen(id) on delete cascade,
  add column les_datum date,
  add column les_uur smallint check (les_uur between 0 and 20),
  add column grootte bigint,
  add column mime text;
create index on public.materialen(map_id);
create index on public.materialen(lesgroep_id, les_datum);

-- Bestaande mapnamen (tekst) omzetten naar echte mappen. 'Algemeen' = hoofdmap.
insert into public.mappen (lesgroep_id, naam)
  select distinct lesgroep_id, map from public.materialen where map is not null and map <> 'Algemeen';
update public.materialen m set map_id = p.id
  from public.mappen p where p.lesgroep_id = m.lesgroep_id and p.ouder_id is null and p.naam = m.map;

-- Een map hoort bij hetzelfde vak als zijn bovenliggende map, en een map kan niet in zichzelf zitten.
create or replace function public.map_controle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.ouder_id is not null then
    if (select lesgroep_id from public.mappen where id = new.ouder_id) is distinct from new.lesgroep_id then
      raise exception 'De bovenliggende map hoort bij een ander vak';
    end if;
    if tg_op = 'UPDATE' and exists (
      with recursive boven(id, ouder_id) as (
        select id, ouder_id from public.mappen where id = new.ouder_id
        union all
        select m.id, m.ouder_id from public.mappen m join boven b on m.id = b.ouder_id
      ) select 1 from boven where id = new.id
    ) then
      raise exception 'Een map kan niet in zichzelf zitten';
    end if;
  end if;
  return new;
end $$;
create trigger map_controle before insert or update on public.mappen
  for each row execute function public.map_controle();

create or replace function public.materiaal_map_controle() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.map_id is not null and (select lesgroep_id from public.mappen where id = new.map_id) is distinct from new.lesgroep_id then
    raise exception 'Deze map hoort bij een ander vak';
  end if;
  return new;
end $$;
create trigger materiaal_map_controle before insert or update on public.materialen
  for each row execute function public.materiaal_map_controle();

revoke execute on function public.map_controle() from public, anon, authenticated;
revoke execute on function public.materiaal_map_controle() from public, anon, authenticated;

alter table public.mappen enable row level security;
revoke all on public.mappen from anon;
create policy "lezen" on public.mappen for select to authenticated using (public.lesgroep_zichtbaar(lesgroep_id));
create policy "leerkracht maakt" on public.mappen for insert to authenticated with check (public.geeft_les(lesgroep_id));
create policy "leerkracht wijzigt" on public.mappen for update to authenticated using (public.geeft_les(lesgroep_id)) with check (public.geeft_les(lesgroep_id));
create policy "leerkracht wist" on public.mappen for delete to authenticated using (public.geeft_les(lesgroep_id));


-- ───────── Update 005: profiel ook bij latere rol ─────────
drop trigger if exists op_nieuwe_gebruiker on auth.users;
create trigger op_nieuwe_gebruiker after insert or update of raw_app_meta_data on auth.users
  for each row execute function public.nieuw_profiel();

-- Herstel: accounts met een rol maar zonder profiel.
insert into public.profielen (id, voornaam, achternaam, rol, klas_id)
select u.id,
       coalesce(u.raw_user_meta_data->>'voornaam', split_part(u.email, '@', 1)),
       coalesce(u.raw_user_meta_data->>'achternaam', ''),
       (u.raw_app_meta_data->>'rol')::public.rol,
       nullif(u.raw_app_meta_data->>'klas_id', '')::uuid
from auth.users u
where u.raw_app_meta_data ? 'rol' and not exists (select 1 from public.profielen p where p.id = u.id)
on conflict (id) do nothing;


-- ───────── Update 006: pauzes ─────────
create table public.pauzes (
  na_lesuur smallint primary key check (na_lesuur between 1 and 12),
  naam text not null check (length(trim(naam)) between 1 and 40)
);

-- Bestaande gaten van 10 minuten of meer worden pauzes.
insert into public.pauzes (na_lesuur, naam)
select a.nummer, case when extract(epoch from (b.begin - a.einde)) / 60 >= 40 then 'Middagpauze' else 'Speeltijd' end
from public.lesuren a join public.lesuren b on b.nummer = a.nummer + 1
where extract(epoch from (b.begin - a.einde)) / 60 >= 10
on conflict do nothing;

alter table public.pauzes enable row level security;
revoke all on public.pauzes from anon;
create policy "lezen" on public.pauzes for select to authenticated using (public.mijn_rol() is not null);
create policy "admin" on public.pauzes for all to authenticated using (public.is_admin()) with check (public.is_admin());


-- ───────── Update 007: vak per leerkracht, gedeelde mappen ─────────

-- Twee leerkrachten kunnen elk een eigen "Wiskunde" hebben.
alter table public.vakken drop constraint if exists vakken_naam_key;

/* ───────── Wie beheert een vak (lesgroep)? Directie of een vaste leerkracht van dat vak. ───────── */
create or replace function public.beheert_vak(lg uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.lesgroep_leerkrachten ll join public.leerkrachten k on k.id = ll.leerkracht_id
    where ll.lesgroep_id = lg and k.profiel_id = (select auth.uid()))
$$;

create or replace function public.slot_lesgroep(p_slot uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select lesgroep_id from public.rooster where id = p_slot
$$;

-- Naam, afkorting en kleur wijzigen voor het vak van deze leerkracht(en).
-- Gebruikt een ander vak (zelfde naam) bij een andere leerkracht, dan wordt het vak gesplitst.
create or replace function public.wijzig_vak(p_lesgroep uuid, p_naam text, p_kort text, p_kleur text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_vak uuid; v_lks uuid[]; v_doel uuid[]; v_totaal int; v_nieuw uuid; v_naam text; v_kort text;
begin
  if not public.beheert_vak(p_lesgroep) then raise exception 'Je beheert dit vak niet'; end if;
  v_naam := trim(coalesce(p_naam, ''));
  if length(v_naam) = 0 or length(v_naam) > 80 then raise exception 'Geef het vak een naam (max. 80 tekens)'; end if;
  if p_kleur !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Ongeldige kleur'; end if;
  v_kort := upper(left(coalesce(nullif(trim(p_kort), ''), v_naam), 4));
  select vak_id into v_vak from public.lesgroepen where id = p_lesgroep;
  select coalesce(array_agg(leerkracht_id), '{}') into v_lks from public.lesgroep_leerkrachten where lesgroep_id = p_lesgroep;
  select array_agg(l.id) into v_doel from public.lesgroepen l
   where l.vak_id = v_vak and (l.id = p_lesgroep or (
     exists (select 1 from public.lesgroep_leerkrachten x where x.lesgroep_id = l.id and x.leerkracht_id = any(v_lks))
     and public.beheert_vak(l.id)));
  select count(*) into v_totaal from public.lesgroepen where vak_id = v_vak;
  if v_totaal = cardinality(v_doel) then
    update public.vakken set naam = v_naam, kort = v_kort, kleur = p_kleur where id = v_vak;
    return v_vak;
  end if;
  insert into public.vakken (naam, kort, kleur) values (v_naam, v_kort, p_kleur) returning id into v_nieuw;
  update public.lesgroepen set vak_id = v_nieuw where id = any(v_doel);
  return v_nieuw;
end $$;

/* ───────── Leerkrachten beheren zelf lesuren, lokalen en collega's van hun vak ───────── */
create policy "vakleerkracht" on public.rooster for all to authenticated
  using (public.beheert_vak(lesgroep_id)) with check (public.beheert_vak(lesgroep_id));
create policy "vakleerkracht" on public.rooster_leerkrachten for all to authenticated
  using (public.beheert_vak(public.slot_lesgroep(rooster_id))) with check (public.beheert_vak(public.slot_lesgroep(rooster_id)));
create policy "vakleerkracht" on public.lesgroep_leerkrachten for all to authenticated
  using (public.beheert_vak(lesgroep_id)) with check (public.beheert_vak(lesgroep_id));

/* ───────── Mappen delen met andere klassen ───────── */
create table public.map_delen (
  map_id uuid not null references public.mappen(id) on delete cascade,
  lesgroep_id uuid not null references public.lesgroepen(id) on delete cascade,
  primary key (map_id, lesgroep_id)
);
create index on public.map_delen(lesgroep_id);
create index on public.materialen(pad);

-- Zichtbaar als de map (of een bovenliggende map) bij een zichtbaar vak hoort of ermee gedeeld is.
create or replace function public.map_zichtbaar(p_map uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with recursive keten(id, ouder_id, lesgroep_id) as (
    select id, ouder_id, lesgroep_id from public.mappen where id = p_map
    union all
    select m.id, m.ouder_id, m.lesgroep_id from public.mappen m join keten k on m.id = k.ouder_id
  )
  select exists (select 1 from keten where public.lesgroep_zichtbaar(lesgroep_id))
      or exists (select 1 from keten k join public.map_delen d on d.map_id = k.id where public.lesgroep_zichtbaar(d.lesgroep_id))
$$;

create or replace function public.bestand_zichtbaar(p_pad text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.materialen m where m.pad = p_pad and m.map_id is not null and public.map_zichtbaar(m.map_id))
$$;

create or replace function public.mag_map_delen(p_map uuid, p_lesgroep uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.geeft_les(p_lesgroep) and coalesce((select public.geeft_les(lesgroep_id) from public.mappen where id = p_map), false)
$$;

alter table public.map_delen enable row level security;
revoke all on public.map_delen from anon;
create policy "lezen" on public.map_delen for select to authenticated
  using (public.lesgroep_zichtbaar(lesgroep_id) or public.map_zichtbaar(map_id));
create policy "leerkracht deelt" on public.map_delen for insert to authenticated with check (public.mag_map_delen(map_id, lesgroep_id));
create policy "leerkracht stopt" on public.map_delen for delete to authenticated using (public.mag_map_delen(map_id, lesgroep_id));

drop policy if exists "lezen" on public.mappen;
create policy "lezen" on public.mappen for select to authenticated
  using (public.lesgroep_zichtbaar(lesgroep_id) or public.map_zichtbaar(id));
drop policy if exists "lezen" on public.materialen;
create policy "lezen" on public.materialen for select to authenticated
  using (public.lesgroep_zichtbaar(lesgroep_id) or (map_id is not null and public.map_zichtbaar(map_id)));
drop policy if exists "materiaal lezen" on storage.objects;
create policy "materiaal lezen" on storage.objects for select to authenticated
  using (bucket_id = 'materialen' and (public.lesgroep_zichtbaar(public.pad_lesgroep(name)) or public.bestand_zichtbaar(name)));

do $$
declare f text;
begin
  foreach f in array array['public.beheert_vak(uuid)', 'public.slot_lesgroep(uuid)', 'public.wijzig_vak(uuid, text, text, text)',
    'public.map_zichtbaar(uuid)', 'public.bestand_zichtbaar(text)', 'public.mag_map_delen(uuid, uuid)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;


-- ───────── Update 008: lesuur wijzigen voor een dag of periode, verplaatsen ─────────

-- Wijzigingen die samen zijn ingepland (een periode) delen een reeks.
alter table public.roosterwijzigingen add column if not exists reeks uuid;
-- Een verplaatste les = 'vervalt' + 'extra' met dezelfde koppel.
alter table public.roosterwijzigingen add column if not exists koppel uuid;
create index if not exists roosterwijzigingen_reeks_idx on public.roosterwijzigingen(reeks);
create index if not exists roosterwijzigingen_koppel_idx on public.roosterwijzigingen(koppel);

-- Verwijder je één helft van een verplaatsing, dan verdwijnt de andere helft ook.
-- Draait met de rechten van de gebruiker (RLS blijft gelden).
create or replace function public.wis_gekoppelde_wijziging() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.koppel is not null then
    delete from public.roosterwijzigingen where koppel = old.koppel and id <> old.id;
  end if;
  return null;
end $$;
drop trigger if exists wis_koppel on public.roosterwijzigingen;
create trigger wis_koppel after delete on public.roosterwijzigingen
  for each row execute function public.wis_gekoppelde_wijziging();
revoke execute on function public.wis_gekoppelde_wijziging() from public, anon;

-- Leerkrachten beheren de wijzigingen van hun eigen vak.
drop policy if exists "vakleerkracht" on public.roosterwijzigingen;
create policy "vakleerkracht" on public.roosterwijzigingen for all to authenticated
  using (public.beheert_vak(lesgroep_id)) with check (public.beheert_vak(lesgroep_id));


-- ───────── Update 009: lesonderwerpen ─────────
create table if not exists public.lesonderwerpen (
  id uuid primary key default gen_random_uuid(),
  lesgroep_id uuid not null references public.lesgroepen(id) on delete cascade,
  datum date not null,
  lesuur smallint not null check (lesuur between 1 and 12),
  onderwerp text not null check (length(trim(onderwerp)) between 1 and 200),
  auteur_id uuid references public.profielen(id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  unique (lesgroep_id, datum, lesuur)
);
create index if not exists lesonderwerpen_datum_idx on public.lesonderwerpen(datum);
create index if not exists lesonderwerpen_auteur_idx on public.lesonderwerpen(auteur_id);

-- Wie het vak geeft (of op die dag vervangt) mag het onderwerp invullen; de directie ook.
create or replace function public.mag_lesonderwerp(lg uuid, d date, u smallint) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.geeft_les(lg) or exists (
    select 1 from public.roosterwijzigingen w join public.leerkrachten k on k.id = w.vervanger_id
    where w.lesgroep_id = lg and w.datum = d and w.lesuur = u and k.profiel_id = (select auth.uid()))
$$;
revoke execute on function public.mag_lesonderwerp(uuid, date, smallint) from public, anon;
grant execute on function public.mag_lesonderwerp(uuid, date, smallint) to authenticated;

alter table public.lesonderwerpen enable row level security;
revoke all on public.lesonderwerpen from anon;
drop policy if exists "lezen" on public.lesonderwerpen;
create policy "lezen" on public.lesonderwerpen for select to authenticated using (public.lesgroep_zichtbaar(lesgroep_id));
drop policy if exists "leerkracht" on public.lesonderwerpen;
create policy "leerkracht" on public.lesonderwerpen for all to authenticated
  using (public.mag_lesonderwerp(lesgroep_id, datum, lesuur))
  with check (public.mag_lesonderwerp(lesgroep_id, datum, lesuur));


-- ───────── Update 010: klastitularissen, mappen enkel delen met hetzelfde vak ─────────
create table if not exists public.klastitularissen (
  klas_id uuid not null references public.klassen(id) on delete cascade,
  leerkracht_id uuid not null references public.leerkrachten(id) on delete cascade,
  primary key (klas_id, leerkracht_id)
);
create index if not exists klastitularissen_lk_idx on public.klastitularissen(leerkracht_id);
alter table public.klastitularissen enable row level security;
revoke all on public.klastitularissen from anon;
drop policy if exists "lezen" on public.klastitularissen;
create policy "lezen" on public.klastitularissen for select to authenticated using (public.mijn_rol() is not null);
drop policy if exists "admin" on public.klastitularissen;
create policy "admin" on public.klastitularissen for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Twee lesgroepen hebben hetzelfde vak als de vaknaam gelijk is (ook als het vak per leerkracht gesplitst is).
create or replace function public.zelfde_vak(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select lower(trim(v1.naam)) = lower(trim(v2.naam))
      from public.lesgroepen l1 join public.vakken v1 on v1.id = l1.vak_id,
           public.lesgroepen l2 join public.vakken v2 on v2.id = l2.vak_id
     where l1.id = a and l2.id = b), false)
$$;
revoke execute on function public.zelfde_vak(uuid, uuid) from public, anon;
grant execute on function public.zelfde_vak(uuid, uuid) to authenticated;

create or replace function public.mag_map_delen(p_map uuid, p_lesgroep uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.geeft_les(p_lesgroep) and coalesce((
    select public.geeft_les(m.lesgroep_id) and public.zelfde_vak(m.lesgroep_id, p_lesgroep)
      from public.mappen m where m.id = p_map), false)
$$;

-- Stoppen met delen mag altijd (ook bij oude, foute delingen).
drop policy if exists "leerkracht stopt" on public.map_delen;
create policy "leerkracht stopt" on public.map_delen for delete to authenticated
  using (public.geeft_les(lesgroep_id) or coalesce((select public.geeft_les(m.lesgroep_id) from public.mappen m where m.id = map_id), false));

-- Mappen die met een ander vak gedeeld waren, worden daar niet meer getoond.
delete from public.map_delen d using public.mappen m
 where m.id = d.map_id and not public.zelfde_vak(m.lesgroep_id, d.lesgroep_id);

-- Samenvoegen van leerkrachten neemt ook het titularisschap mee.
create or replace function public.voeg_leerkrachten_samen(p_van uuid, p_naar uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_van public.leerkrachten; v_naar public.leerkrachten;
begin
  if not (public.is_admin() or coalesce((select auth.role()), '') = 'service_role') then
    raise exception 'Enkel voor de directie';
  end if;
  if p_van = p_naar then return; end if;
  select * into v_van from public.leerkrachten where id = p_van for update;
  select * into v_naar from public.leerkrachten where id = p_naar for update;
  if v_van.id is null or v_naar.id is null then raise exception 'Leerkracht niet gevonden'; end if;
  if v_van.profiel_id is not null and v_naar.profiel_id is not null then
    raise exception 'Beide leerkrachten hebben al een eigen account';
  end if;

  insert into public.lesgroep_leerkrachten (lesgroep_id, leerkracht_id)
    select lesgroep_id, p_naar from public.lesgroep_leerkrachten where leerkracht_id = p_van on conflict do nothing;
  insert into public.rooster_leerkrachten (rooster_id, leerkracht_id)
    select rooster_id, p_naar from public.rooster_leerkrachten where leerkracht_id = p_van on conflict do nothing;
  insert into public.klastitularissen (klas_id, leerkracht_id)
    select klas_id, p_naar from public.klastitularissen where leerkracht_id = p_van on conflict do nothing;
  update public.roosterwijzigingen set vervanger_id = p_naar where vervanger_id = p_van;

  delete from public.leerkrachten where id = p_van;
  update public.leerkrachten set
    profiel_id = coalesce(v_naar.profiel_id, v_van.profiel_id),
    email = coalesce(v_naar.email, v_van.email)
   where id = p_naar;
end $$;


-- ───────── Update 011: gebruikersnamen ─────────
create table if not exists public.gebruikersnamen (
  profiel_id uuid primary key references public.profielen(id) on delete cascade,
  naam text not null unique check (naam ~ '^[a-z0-9][a-z0-9._-]{2,29}$'),
  updated_at timestamptz not null default now()
);
alter table public.gebruikersnamen enable row level security;
revoke all on public.gebruikersnamen from anon;
-- Een gebruikersnaam is enkel om aan te melden: je ziet alleen je eigen (de directie ziet ze allemaal).
drop policy if exists "eigen" on public.gebruikersnamen;
create policy "eigen" on public.gebruikersnamen for select to authenticated
  using (profiel_id = (select auth.uid()) or public.is_admin());

create or replace function public.gebruikersnaam_vrij(p_naam text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.gebruikersnamen where naam = lower(trim(p_naam)) and profiel_id <> (select auth.uid()))
$$;

-- Zelf je gebruikersnaam kiezen of wijzigen. Leeg = weghalen (niet bij een account zonder e-mailadres).
create or replace function public.zet_gebruikersnaam(p_naam text) returns void
language plpgsql security definer set search_path = '' as $$
declare v text := lower(trim(coalesce(p_naam, ''))); v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'Niet aangemeld'; end if;
  if v = '' then
    if exists (select 1 from auth.users where id = v_uid and raw_app_meta_data ->> 'zonder_email' = 'true') then
      raise exception 'Je account heeft geen e-mailadres, dus je gebruikersnaam is nodig om aan te melden.';
    end if;
    delete from public.gebruikersnamen where profiel_id = v_uid;
    return;
  end if;
  if v !~ '^[a-z0-9][a-z0-9._-]{2,29}$' then
    raise exception 'Een gebruikersnaam heeft 3 tot 30 tekens: kleine letters, cijfers, punt, streepje of liggend streepje, en begint met een letter of cijfer.';
  end if;
  if exists (select 1 from public.gebruikersnamen where naam = v and profiel_id <> v_uid) then
    raise exception 'Deze gebruikersnaam is al bezet.';
  end if;
  insert into public.gebruikersnamen (profiel_id, naam) values (v_uid, v)
    on conflict (profiel_id) do update set naam = excluded.naam, updated_at = now();
end $$;

revoke execute on function public.gebruikersnaam_vrij(text) from public, anon;
revoke execute on function public.zet_gebruikersnaam(text) from public, anon;
grant execute on function public.gebruikersnaam_vrij(text) to authenticated;
grant execute on function public.zet_gebruikersnaam(text) to authenticated;


-- ───────── Update 012: materiaal verbergen en volgorde ─────────
alter table public.mappen add column if not exists verborgen boolean not null default false;
alter table public.mappen add column if not exists volgorde integer;
alter table public.materialen add column if not exists verborgen boolean not null default false;
alter table public.materialen add column if not exists volgorde integer;

-- Leerkrachten en directie zien ook wat verborgen is; leerlingen en ouders niet.
create or replace function public.ziet_verborgen() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.mijn_rol()::text in ('leerkracht', 'admin'), false)
$$;

-- Is deze map (of een map erboven) verborgen?
create or replace function public.map_verborgen(p_map uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with recursive keten(id, ouder_id, verborgen) as (
    select id, ouder_id, verborgen from public.mappen where id = p_map
    union all
    select m.id, m.ouder_id, m.verborgen from public.mappen m join keten k on m.id = k.ouder_id
  )
  select coalesce(bool_or(verborgen), false) from keten
$$;

create or replace function public.materiaal_verborgen(p_pad text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.materialen m
                  where m.pad = p_pad and (m.verborgen or (m.map_id is not null and public.map_verborgen(m.map_id))))
$$;

revoke execute on function public.ziet_verborgen() from public, anon;
revoke execute on function public.map_verborgen(uuid) from public, anon;
revoke execute on function public.materiaal_verborgen(text) from public, anon;
grant execute on function public.ziet_verborgen() to authenticated;
grant execute on function public.map_verborgen(uuid) to authenticated;
grant execute on function public.materiaal_verborgen(text) to authenticated;

drop policy if exists "lezen" on public.mappen;
create policy "lezen" on public.mappen for select to authenticated
  using ((public.lesgroep_zichtbaar(lesgroep_id) or public.map_zichtbaar(id))
         and (public.ziet_verborgen() or not public.map_verborgen(id)));

drop policy if exists "lezen" on public.materialen;
create policy "lezen" on public.materialen for select to authenticated
  using ((public.lesgroep_zichtbaar(lesgroep_id) or (map_id is not null and public.map_zichtbaar(map_id)))
         and (public.ziet_verborgen() or (not verborgen and (map_id is null or not public.map_verborgen(map_id)))));

drop policy if exists "materiaal lezen" on storage.objects;
create policy "materiaal lezen" on storage.objects for select to authenticated
  using (bucket_id = 'materialen'
         and (public.lesgroep_zichtbaar(public.pad_lesgroep(name)) or public.bestand_zichtbaar(name))
         and (public.ziet_verborgen() or not public.materiaal_verborgen(name)));

-- ───────── Update 013_rapport_afwezigheden ─────────
-- Update 013: rapportperiodes (DW/PW), rapportcommentaar, afwezigheden

/* ───── Rapportperiodes ───── */
create table if not exists public.rapportperiodes (
  id uuid primary key default gen_random_uuid(),
  naam text not null check (length(trim(naam)) between 1 and 80),
  schooljaar text not null,
  van date not null,
  tot date not null,
  met_pw boolean not null default false,
  dw_gewicht smallint not null default 40 check (dw_gewicht between 0 and 100),
  jaartotaal boolean not null default false,
  volgorde smallint not null default 0,
  created_at timestamptz not null default now(),
  check (tot >= van)
);
create table if not exists public.rapport_open (
  periode_id uuid not null references public.rapportperiodes(id) on delete cascade,
  klas_id uuid not null references public.klassen(id) on delete cascade,
  geopend_op timestamptz not null default now(),
  primary key (periode_id, klas_id)
);
create index if not exists rapport_open_klas_idx on public.rapport_open(klas_id);
alter table public.rapportperiodes enable row level security;
alter table public.rapport_open enable row level security;
revoke all on public.rapportperiodes from anon;
revoke all on public.rapport_open from anon;
drop policy if exists "lezen" on public.rapportperiodes;
create policy "lezen" on public.rapportperiodes for select to authenticated using (public.mijn_rol() is not null);
drop policy if exists "admin" on public.rapportperiodes;
create policy "admin" on public.rapportperiodes for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "lezen" on public.rapport_open;
create policy "lezen" on public.rapport_open for select to authenticated using (public.mijn_rol() is not null);
drop policy if exists "admin" on public.rapport_open;
create policy "admin" on public.rapport_open for all to authenticated using (public.is_admin()) with check (public.is_admin());

insert into public.rapportperiodes (naam, schooljaar, van, tot, met_pw, jaartotaal, volgorde)
select * from (values
  ('Semester 1 tussentijds', '2026-2027', date '2026-09-01', date '2026-11-15', false, false, 1),
  ('Semester 1',             '2026-2027', date '2026-09-01', date '2027-01-31', true,  false, 2),
  ('Semester 2 tussentijds', '2026-2027', date '2027-02-01', date '2027-04-15', false, false, 3),
  ('Semester 2',             '2026-2027', date '2027-02-01', date '2027-06-30', true,  true,  4)
) v where not exists (select 1 from public.rapportperiodes);

/* ───── Evaluaties: dagelijks werk (DW) of proefwerk (PW), en commentaar voor de klas ───── */
alter table public.evaluaties add column if not exists soort text not null default 'DW';
alter table public.evaluaties drop constraint if exists evaluaties_soort_check;
alter table public.evaluaties add constraint evaluaties_soort_check check (soort in ('DW', 'PW'));
alter table public.evaluaties add column if not exists commentaar text;
update public.evaluaties set soort = 'PW' where soort = 'DW' and (periode ilike 'EX%' or periode ilike 'PW%');

/* ───── Hulpfuncties ───── */
create or replace function public.is_titularis(p_klas uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.klastitularissen t join public.leerkrachten k on k.id = t.leerkracht_id
                  where t.klas_id = p_klas and k.profiel_id = (select auth.uid()))
$$;
-- Leerkracht die les geeft in de klas van deze leerling (of titularis is)
create or replace function public.lk_van_leerling(p_leerling uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profielen p
     where p.id = p_leerling and p.klas_id is not null
       and (public.is_titularis(p.klas_id)
            or exists (select 1 from public.lesgroepen l where l.klas_id = p.klas_id and public.geeft_les(l.id))))
$$;
-- Mag dit rapport bekeken worden? Directie en leerkrachten van de klas altijd; leerling en ouders als het open staat.
create or replace function public.rapport_zichtbaar(p_periode uuid, p_leerling uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or public.lk_van_leerling(p_leerling)
      or (public.is_eigen_of_kind(p_leerling) and exists (
            select 1 from public.rapport_open o join public.profielen p on p.klas_id = o.klas_id
             where o.periode_id = p_periode and p.id = p_leerling))
$$;
revoke execute on function public.is_titularis(uuid) from public, anon;
revoke execute on function public.lk_van_leerling(uuid) from public, anon;
revoke execute on function public.rapport_zichtbaar(uuid, uuid) from public, anon;
grant execute on function public.is_titularis(uuid) to authenticated;
grant execute on function public.lk_van_leerling(uuid) to authenticated;
grant execute on function public.rapport_zichtbaar(uuid, uuid) to authenticated;

/* ───── Rapportcommentaar: per vak (lesgroep) of van de titularis (lesgroep leeg) ───── */
create table if not exists public.rapport_commentaar (
  id uuid primary key default gen_random_uuid(),
  periode_id uuid not null references public.rapportperiodes(id) on delete cascade,
  leerling_id uuid not null references public.profielen(id) on delete cascade,
  lesgroep_id uuid references public.lesgroepen(id) on delete cascade,
  tekst text not null default '' check (length(tekst) <= 3000),
  auteur_id uuid references public.profielen(id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  constraint rapport_commentaar_uniek unique nulls not distinct (periode_id, leerling_id, lesgroep_id)
);
create index if not exists rapport_commentaar_leerling_idx on public.rapport_commentaar(leerling_id);
create index if not exists rapport_commentaar_lesgroep_idx on public.rapport_commentaar(lesgroep_id);
alter table public.rapport_commentaar enable row level security;
revoke all on public.rapport_commentaar from anon;
drop policy if exists "lezen" on public.rapport_commentaar;
create policy "lezen" on public.rapport_commentaar for select to authenticated
  using (public.rapport_zichtbaar(periode_id, leerling_id) or (lesgroep_id is not null and public.geeft_les(lesgroep_id)));
drop policy if exists "schrijven" on public.rapport_commentaar;
create policy "schrijven" on public.rapport_commentaar for all to authenticated
  using (public.is_admin() or (lesgroep_id is not null and public.geeft_les(lesgroep_id))
         or (lesgroep_id is null and public.is_titularis((select klas_id from public.profielen where id = leerling_id))))
  with check (public.is_admin() or (lesgroep_id is not null and public.geeft_les(lesgroep_id))
         or (lesgroep_id is null and public.is_titularis((select klas_id from public.profielen where id = leerling_id))));

/* ───── Afwezigheden ───── */
create table if not exists public.afwezigheden (
  id uuid primary key default gen_random_uuid(),
  leerling_id uuid not null references public.profielen(id) on delete cascade,
  datum date not null,
  lesuur smallint check (lesuur between 1 and 12),          -- leeg = de hele dag
  soort text not null default 'afwezig' check (soort in ('afwezig', 'te_laat')),
  reden text check (reden in ('ziek', 'doktersattest', 'familiaal', 'andere')),
  status text not null default 'gemeld' check (status in ('gemeld', 'gewettigd', 'ongewettigd')),
  bron text not null check (bron in ('leerkracht', 'ouder', 'directie')),
  opmerking text check (length(opmerking) <= 500),
  bijlage text,
  gemeld_door uuid references public.profielen(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  constraint afwezigheden_uniek unique nulls not distinct (leerling_id, datum, lesuur, soort)
);
create index if not exists afwezigheden_datum_idx on public.afwezigheden(datum);
create index if not exists afwezigheden_leerling_idx on public.afwezigheden(leerling_id);
alter table public.afwezigheden enable row level security;
revoke all on public.afwezigheden from anon;
drop policy if exists "lezen" on public.afwezigheden;
create policy "lezen" on public.afwezigheden for select to authenticated
  using (public.is_admin() or public.is_eigen_of_kind(leerling_id) or public.lk_van_leerling(leerling_id));
drop policy if exists "directie" on public.afwezigheden;
create policy "directie" on public.afwezigheden for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "leerkracht meldt" on public.afwezigheden;
create policy "leerkracht meldt" on public.afwezigheden for insert to authenticated
  with check (bron = 'leerkracht' and status = 'gemeld' and lesuur is not null and public.lk_van_leerling(leerling_id));
drop policy if exists "leerkracht past aan" on public.afwezigheden;
create policy "leerkracht past aan" on public.afwezigheden for update to authenticated
  using (bron = 'leerkracht' and gemeld_door = (select auth.uid()) and status = 'gemeld')
  with check (bron = 'leerkracht' and status = 'gemeld' and public.lk_van_leerling(leerling_id));
drop policy if exists "leerkracht wist" on public.afwezigheden;
create policy "leerkracht wist" on public.afwezigheden for delete to authenticated
  using (bron = 'leerkracht' and status = 'gemeld' and public.lk_van_leerling(leerling_id));
drop policy if exists "ouder meldt" on public.afwezigheden;
create policy "ouder meldt" on public.afwezigheden for insert to authenticated
  with check (bron = 'ouder' and status = 'gemeld' and soort = 'afwezig' and lesuur is null
              and public.mijn_rol() = 'ouder' and public.is_eigen_of_kind(leerling_id));
drop policy if exists "ouder wist" on public.afwezigheden;
create policy "ouder wist" on public.afwezigheden for delete to authenticated
  using (bron = 'ouder' and status = 'gemeld' and gemeld_door = (select auth.uid()));

/* ───── Doktersattesten (foto of PDF) ───── */
insert into storage.buckets (id, name, public, file_size_limit)
values ('attesten', 'attesten', false, 10485760)
on conflict (id) do nothing;
drop policy if exists "attest lezen" on storage.objects;
create policy "attest lezen" on storage.objects for select to authenticated
  using (bucket_id = 'attesten' and (public.is_admin() or public.is_eigen_of_kind(((storage.foldername(name))[1])::uuid)));
drop policy if exists "attest uploaden" on storage.objects;
create policy "attest uploaden" on storage.objects for insert to authenticated
  with check (bucket_id = 'attesten' and (public.is_admin()
              or (public.mijn_rol() = 'ouder' and public.is_eigen_of_kind(((storage.foldername(name))[1])::uuid))));
drop policy if exists "attest wissen" on storage.objects;
create policy "attest wissen" on storage.objects for delete to authenticated
  using (bucket_id = 'attesten' and (public.is_admin() or owner_id = (select auth.uid())::text));

-- ───────── Update 014_leerkracht_emails ─────────
-- Update 014: bij leerkrachten met een account tonen we het e-mailadres van die account (één bron)
create or replace function public.leerkracht_emails() returns table (id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select k.id,
         case when k.profiel_id is null then k.email
              when u.email like '%@geen-mail.krijt.%' then null
              else u.email end
    from public.leerkrachten k
    left join auth.users u on u.id = k.profiel_id
   where public.is_admin()
$$;
-- Oude kopieën opruimen: voor leerkrachten met een account geldt het e-mailadres van de account
update public.leerkrachten set email = null where profiel_id is not null and email is not null;

-- Vakanties en vrije dagen: geen lessen op die dagen
create table if not exists public.vakanties (
  id uuid primary key default gen_random_uuid(),
  naam text not null check (length(trim(naam)) between 1 and 80),
  van date not null,
  tot date not null,
  created_at timestamptz not null default now(),
  check (tot >= van)
);
create index if not exists vakanties_van_idx on public.vakanties(van);
alter table public.vakanties enable row level security;
revoke all on public.vakanties from anon;
drop policy if exists "lezen" on public.vakanties;
create policy "lezen" on public.vakanties for select to authenticated using (public.mijn_rol() is not null);
drop policy if exists "admin" on public.vakanties;
create policy "admin" on public.vakanties for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- Gekoppelde leerkrachten bewaren geen eigen kopie van het e-mailadres (de account is de bron)
create or replace function public.leerkracht_email_weg() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.profiel_id is not null then new.email := null; end if;
  return new;
end $$;
drop trigger if exists leerkracht_email_weg on public.leerkrachten;
create trigger leerkracht_email_weg before insert or update on public.leerkrachten
  for each row execute function public.leerkracht_email_weg();

-- ───────── Update 015_live ─────────
-- Update 015: resultaten en rapporten passen live aan (Supabase Realtime, RLS blijft gelden)
do $$
declare t text;
begin
  foreach t in array array['evaluaties', 'scores', 'rapport_commentaar', 'rapport_open', 'afwezigheden'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ───────── Update 016_activiteiten ─────────
-- Update 016: activiteiten tijdens het schooljaar voor een deel van de school (klassen, jaren, leerlingen, begeleiders)
create table if not exists public.activiteiten (
  id uuid primary key default gen_random_uuid(),
  naam text not null check (length(trim(naam)) between 1 and 120),
  van date not null,
  tot date not null,
  begin_tijd time,             -- leeg = de hele dag
  eind_tijd time,
  plaats text check (length(plaats) <= 200),
  uitleg text check (length(uitleg) <= 4000),
  klassen uuid[] not null default '{}',
  jaren text[] not null default '{}',
  leerlingen uuid[] not null default '{}',
  leerkrachten uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  check (tot >= van),
  check ((begin_tijd is null) = (eind_tijd is null) and (begin_tijd is null or eind_tijd > begin_tijd))
);
create index if not exists activiteiten_van_idx on public.activiteiten(van);
alter table public.activiteiten enable row level security;
revoke all on public.activiteiten from anon;

-- Ziet een leerling of ouder deze activiteit? (eigen klas, eigen jaar of persoonlijk gekozen)
create or replace function public.activiteit_voor_mij(p_klassen uuid[], p_jaren text[], p_leerlingen uuid[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profielen p left join public.klassen k on k.id = p.klas_id
     where public.is_eigen_of_kind(p.id) and p.rol = 'leerling'
       and (p.id = any(p_leerlingen) or p.klas_id = any(p_klassen) or substring(k.naam from '^[0-9]+') = any(p_jaren)))
$$;
revoke execute on function public.activiteit_voor_mij(uuid[], text[], uuid[]) from public, anon;
grant execute on function public.activiteit_voor_mij(uuid[], text[], uuid[]) to authenticated;

drop policy if exists "lezen" on public.activiteiten;
create policy "lezen" on public.activiteiten for select to authenticated
  using (public.is_admin() or public.mijn_rol() = 'leerkracht' or public.activiteit_voor_mij(klassen, jaren, leerlingen));
drop policy if exists "admin" on public.activiteiten;
create policy "admin" on public.activiteiten for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ───────── Update 017_examens ─────────
-- Update 017: examenmodus — examenperiodes, examenrooster per klas en toezichten
create table if not exists public.examenperiodes (
  id uuid primary key default gen_random_uuid(),
  naam text not null check (length(trim(naam)) between 1 and 80),
  van date not null,
  tot date not null,
  gepubliceerd boolean not null default false,   -- leerlingen en ouders zien het examenrooster
  lessen_verbergen boolean not null default true, -- gewone lessen en taken verdwijnen in deze periode
  studietijd smallint not null default 240 check (studietijd between 0 and 2000), -- minuten studeren per examen (studieplanner)
  created_at timestamptz not null default now(),
  check (tot >= van)
);
create table if not exists public.examens (
  id uuid primary key default gen_random_uuid(),
  periode_id uuid not null references public.examenperiodes(id) on delete cascade,
  lesgroep_id uuid not null references public.lesgroepen(id) on delete cascade,
  datum date not null,
  begin_tijd time not null,
  eind_tijd time not null,
  lokaal text check (length(lokaal) <= 40),
  opmerking text check (length(opmerking) <= 1000),
  studietijd smallint check (studietijd between 0 and 2000),
  created_at timestamptz not null default now(),
  check (eind_tijd > begin_tijd)
);
create index if not exists examens_periode_idx on public.examens(periode_id, datum);
create index if not exists examens_lesgroep_idx on public.examens(lesgroep_id);
create table if not exists public.toezichten (
  id uuid primary key default gen_random_uuid(),
  periode_id uuid not null references public.examenperiodes(id) on delete cascade,
  datum date not null,
  begin_tijd time not null,
  eind_tijd time not null,
  lokaal text check (length(lokaal) <= 40),
  leerkracht_id uuid references public.leerkrachten(id) on delete set null,
  opmerking text check (length(opmerking) <= 500),
  created_at timestamptz not null default now(),
  check (eind_tijd > begin_tijd)
);
create index if not exists toezichten_periode_idx on public.toezichten(periode_id, datum);
create index if not exists toezichten_leerkracht_idx on public.toezichten(leerkracht_id);

alter table public.studiesessies add column if not exists examen_id uuid references public.examens(id) on delete cascade;
create index if not exists studiesessies_examen_idx on public.studiesessies(examen_id);

alter table public.examenperiodes enable row level security;
alter table public.examens enable row level security;
alter table public.toezichten enable row level security;
revoke all on public.examenperiodes, public.examens, public.toezichten from anon;

create or replace function public.examen_zichtbaar(p_periode uuid, p_lesgroep uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or public.mijn_rol() = 'leerkracht'
      or (exists (select 1 from public.examenperiodes e where e.id = p_periode and e.gepubliceerd)
          and exists (select 1 from public.lesgroepen l join public.profielen p on p.klas_id = l.klas_id
                       where l.id = p_lesgroep and p.rol = 'leerling' and public.is_eigen_of_kind(p.id)))
$$;
revoke execute on function public.examen_zichtbaar(uuid, uuid) from public, anon;
grant execute on function public.examen_zichtbaar(uuid, uuid) to authenticated;

drop policy if exists "lezen" on public.examenperiodes;
create policy "lezen" on public.examenperiodes for select to authenticated
  using (gepubliceerd or public.is_admin() or public.mijn_rol() = 'leerkracht');
drop policy if exists "admin" on public.examenperiodes;
create policy "admin" on public.examenperiodes for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "lezen" on public.examens;
create policy "lezen" on public.examens for select to authenticated using (public.examen_zichtbaar(periode_id, lesgroep_id));
drop policy if exists "admin" on public.examens;
create policy "admin" on public.examens for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "lezen" on public.toezichten;
create policy "lezen" on public.toezichten for select to authenticated using (public.is_admin() or public.mijn_rol() = 'leerkracht');
drop policy if exists "admin" on public.toezichten;
create policy "admin" on public.toezichten for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ───────── Update 018_formatief ─────────
-- Update 018: formatieve evaluaties (FO) staan bij de resultaten maar tellen niet mee
alter table public.evaluaties drop constraint if exists evaluaties_soort_check;
alter table public.evaluaties add constraint evaluaties_soort_check check (soort in ('DW', 'PW', 'FO'));

-- ───────── Update 019_pushmeldingen ─────────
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
      left join public.leerkrachten k on k.id = n.vervanger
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
end $$;
drop trigger if exists push_item on public.agenda_items;
create trigger push_item after insert on public.agenda_items for each row execute function privaat.na_item();

/* ───────── Rapport open ───────── */
create or replace function privaat.na_rapport_open() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform privaat.meld(privaat.klas_en_ouders(new.klas_id), 'rapport', 'Je rapport staat klaar',
    (select naam from public.rapportperiodes where id = new.periode_id), '/rapport');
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
end $$;
drop trigger if exists push_examenperiode on public.examenperiodes;
create trigger push_examenperiode after update of gepubliceerd on public.examenperiodes for each row execute function privaat.na_examenperiode();

create or replace function privaat.na_toezicht() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.leerkracht_id is null or (tg_op = 'UPDATE' and old.leerkracht_id is not distinct from new.leerkracht_id) then return null; end if;
  perform privaat.meld(coalesce((select array[profiel_id] from public.leerkrachten where id = new.leerkracht_id and profiel_id is not null), '{}'), 'examens',
    'Nieuw toezicht', privaat.dag(new.datum) || ', ' || to_char(new.begin_tijd, 'HH24:MI') || '–' || to_char(new.eind_tijd, 'HH24:MI') || coalesce(' · ' || new.lokaal, ''), '/examens');
  return null;
end $$;
drop trigger if exists push_toezicht on public.toezichten;
create trigger push_toezicht after insert or update of leerkracht_id on public.toezichten for each row execute function privaat.na_toezicht();

-- Meerdere accounts op hetzelfde toestel (bv. leerling en ouder in aparte tabbladen) mogen elk meldingen krijgen
alter table public.push_abonnementen drop constraint if exists push_abonnementen_endpoint_key;
create unique index if not exists push_abonnementen_uniek on public.push_abonnementen(profiel_id, endpoint);

-- ───────── Update 019c: trigger-fix (vervanger_id) en meldingen blokkeren nooit een actie ─────────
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

create or replace function privaat.na_rapport_open() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform privaat.meld(privaat.klas_en_ouders(new.klas_id), 'rapport', 'Je rapport staat klaar',
    (select naam from public.rapportperiodes where id = new.periode_id), '/rapport');
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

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
-- Update 020: eigen menu-indeling en zelf leermomenten inplannen
create table if not exists public.menuvoorkeuren (
  profiel_id uuid primary key default auth.uid() references public.profielen(id) on delete cascade,
  volgorde text[] not null default '{}',   -- paden in de gekozen volgorde (Vandaag staat altijd eerst)
  balk text[] not null default '{}'         -- paden onderaan op de gsm (max. 4), de rest onder Meer
);
alter table public.menuvoorkeuren enable row level security;
revoke all on public.menuvoorkeuren from anon;
drop policy if exists "eigen" on public.menuvoorkeuren;
create policy "eigen" on public.menuvoorkeuren for all to authenticated
  using (profiel_id = (select auth.uid())) with check (profiel_id = (select auth.uid()) and cardinality(balk) <= 4);

alter table public.studiesessies add column if not exists handmatig boolean not null default false;
alter table public.studiesessies add column if not exists titel text check (length(titel) <= 120);
alter table public.studiesessies add column if not exists lesgroep_id uuid references public.lesgroepen(id) on delete set null;
-- Update 021: nette tekst (geen dubbele of losse spaties in namen en titels), duidelijkere meldingen
create or replace function privaat.schoon(t text) returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(t, '[[:space:]\u00a0\u200b]+', ' ', 'g'))
$$;
-- Stukjes tekst samenvoegen met ' · ', lege stukjes vallen weg
create or replace function privaat.zin(variadic delen text[]) returns text language sql immutable set search_path = '' as $$
  select array_to_string(array(select privaat.schoon(x) from unnest(delen) x where nullif(privaat.schoon(x), '') is not null), ' · ')
$$;
create or replace function privaat.naam(p uuid) returns text language sql stable set search_path = '' as $$
  select concat_ws(' ', nullif(privaat.schoon(voornaam), ''), nullif(privaat.schoon(achternaam), '')) from public.profielen where id = p
$$;
-- Namen en titels altijd netjes bewaren (ook wat al in de databank stond)
do $$
declare r record;
begin
  for r in select * from (values
    ('profielen', array['voornaam','achternaam']), ('leerkrachten', array['voornaam','achternaam','email']), ('klassen', array['naam','richting']),
    ('vakken', array['naam','kort']), ('agenda_items', array['titel']), ('berichten', array['onderwerp']), ('evaluaties', array['titel']),
    ('activiteiten', array['naam','plaats']), ('examenperiodes', array['naam']), ('vakanties', array['naam']), ('mappen', array['naam']),
    ('prikbord', array['titel']), ('lesonderwerpen', array['onderwerp']), ('rapportperiodes', array['naam']), ('materialen', array['titel']),
    ('examens', array['lokaal']), ('toezichten', array['lokaal']), ('studiesessies', array['titel'])) v(t, ks) loop
    execute format('create or replace function privaat.%I() returns trigger language plpgsql security definer set search_path = '''' as $f$ begin %s return new; end $f$',
      'netjes_' || r.t, (select string_agg(format('new.%1$I := privaat.schoon(new.%1$I);', k), ' ') from unnest(r.ks) k));
    execute format('drop trigger if exists netjes on public.%I', r.t);
    execute format('create trigger netjes before insert or update of %s on public.%I for each row execute function privaat.%I()',
      (select string_agg(quote_ident(k), ', ') from unnest(r.ks) k), r.t, 'netjes_' || r.t);
    execute format('update public.%I set %s where %s', r.t,
      (select string_agg(format('%1$I = privaat.schoon(%1$I)', k), ', ') from unnest(r.ks) k),
      (select string_agg(format('%1$I is distinct from privaat.schoon(%1$I)', k), ' or ') from unnest(r.ks) k));
  end loop;
end $$;

/* ───────── Meldingen: geen losse scheidingstekens, ouders zien over welk kind het gaat ───────── */
-- Melding voor een leerling en (met de voornaam erbij) voor de ouders
create or replace function privaat.meld_leerling(p_leerling uuid, p_soort text, p_kop text, p_extra text, p_tekst text, p_url text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privaat.meld(array[p_leerling], p_soort, privaat.zin(p_kop, p_extra), p_tekst, p_url);
  perform privaat.meld(coalesce((select array_agg(ouder_id) from public.ouder_kind where kind_id = p_leerling), '{}'), p_soort,
    privaat.zin(p_kop || ' voor ' || (select privaat.schoon(voornaam) from public.profielen where id = p_leerling), p_extra), p_tekst, p_url);
end $$;
revoke execute on function privaat.meld_leerling(uuid, text, text, text, text, text) from public, anon, authenticated;

create or replace function privaat.na_ontvangers() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select n.bericht_id, array_agg(n.ontvanger_id) as aan from nieuw n group by n.bericht_id loop
    perform privaat.meld(r.aan, 'berichten',
      (select 'Bericht van ' || coalesce(privaat.naam(b.afzender_id), 'Krijt') from public.berichten b where b.id = r.bericht_id),
      (select privaat.schoon(b.onderwerp) from public.berichten b where b.id = r.bericht_id),
      (select '/berichten/' || b.draad_id from public.berichten b where b.id = r.bericht_id));
  end loop;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

create or replace function privaat.na_evaluatie() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if new.gepubliceerd and not coalesce(old.gepubliceerd, false) then
    for r in select s.leerling_id from public.scores s where s.evaluatie_id = new.id and s.score is not null loop
      perform privaat.meld_leerling(r.leerling_id, 'resultaten', 'Nieuw resultaat', privaat.vak_van(new.lesgroep_id), new.titel, '/resultaten');
    end loop;
  end if;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

create or replace function privaat.na_score() returns trigger language plpgsql security definer set search_path = '' as $$
declare e record;
begin
  if new.score is null or (tg_op = 'UPDATE' and old.score is not distinct from new.score) then return null; end if;
  select * into e from public.evaluaties where id = new.evaluatie_id;
  if e is null or not e.gepubliceerd then return null; end if;
  perform privaat.meld_leerling(new.leerling_id, 'resultaten',
    case when tg_op = 'UPDATE' and old.score is not null then 'Resultaat aangepast' else 'Nieuw resultaat' end, privaat.vak_van(e.lesgroep_id), e.titel, '/resultaten');
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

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
       and not (n.soort = 'vervalt' and n.koppel is not null)
     group by n.lesgroep_id, l.klas_id
  loop
    v_tekst := privaat.zin(case
      when r.aantal > 1 then r.aantal || ' lessen gewijzigd vanaf ' || privaat.dag(r.eerste)
      when r.koppel is not null then 'Verplaatst naar ' || privaat.dag(r.eerste) || ', ' || r.uur || 'e uur'
      when r.soort = 'vervalt' then privaat.dag(r.eerste) || ', ' || r.uur || 'e uur valt weg'
      when r.soort = 'extra' then 'Extra les ' || privaat.dag(r.eerste) || ', ' || r.uur || 'e uur'
      else privaat.dag(r.eerste) || ', ' || r.uur || 'e uur gewijzigd' end,
      case when r.aantal = 1 and r.koppel is null then left(r.opmerking, 80) end);
    perform privaat.meld(privaat.klas_en_ouders(r.klas_id) || privaat.lk_van_lesgroep(r.lesgroep_id) || coalesce(r.vervangers, '{}'),
      'rooster', privaat.zin('Roosterwijziging', privaat.vak_van(r.lesgroep_id)), v_tekst, '/agenda');
  end loop;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

create or replace function privaat.na_item() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.type = 'info' or new.datum < current_date then return null; end if;
  perform privaat.meld(privaat.klas_en_ouders((select klas_id from public.lesgroepen where id = new.lesgroep_id)), 'taken',
    privaat.zin(case new.type when 'toets' then 'Nieuwe toets' when 'meebrengen' then 'Meebrengen' else 'Nieuwe taak' end, privaat.vak_van(new.lesgroep_id)),
    privaat.zin(new.titel, privaat.dag(new.datum)), '/taken');
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

-- Leerlingen: "Je rapport staat klaar"; ouders: "Rapport van <kind> staat klaar"
create or replace function privaat.na_rapport_open() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; v_periode text;
begin
  select privaat.schoon(naam) into v_periode from public.rapportperiodes where id = new.periode_id;
  for r in select id, privaat.schoon(voornaam) as voornaam from public.profielen where klas_id = new.klas_id and rol = 'leerling' loop
    perform privaat.meld(array[r.id], 'rapport', 'Je rapport staat klaar', v_periode, '/rapport');
    perform privaat.meld(coalesce((select array_agg(ouder_id) from public.ouder_kind where kind_id = r.id), '{}'), 'rapport',
      'Rapport van ' || r.voornaam || ' staat klaar', v_periode, '/rapport');
  end loop;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

create or replace function privaat.na_afwezigheid() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select n.leerling_id, n.bron, min(n.datum) as van, max(n.datum) as tot, count(*) as aantal,
                  (array_agg(n.lesuur))[1] as uur, (array_agg(n.soort))[1] as soort
             from nieuw n group by n.leerling_id, n.bron loop
    if r.bron = 'ouder' then
      perform privaat.meld((select coalesce(array_agg(id), '{}') from public.profielen where rol = 'admin'), 'afwezigheden',
        privaat.zin('Afwezigheid gemeld', privaat.naam(r.leerling_id)),
        privaat.dag(r.van) || case when r.tot > r.van then ' t.e.m. ' || privaat.dag(r.tot) else '' end, '/afwezigheden');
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

create or replace function privaat.na_toezicht() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.leerkracht_id is null or (tg_op = 'UPDATE' and old.leerkracht_id is not distinct from new.leerkracht_id) then return null; end if;
  perform privaat.meld(coalesce((select array[profiel_id] from public.leerkrachten where id = new.leerkracht_id and profiel_id is not null), '{}'), 'examens',
    'Nieuw toezicht', privaat.zin(privaat.dag(new.datum) || ', ' || to_char(new.begin_tijd, 'HH24:MI') || '–' || to_char(new.eind_tijd, 'HH24:MI'), new.lokaal), '/examens');
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

-- Vakantie of vrije dag die pas vanaf een bepaald lesuur begint (enkel op de eerste dag), bv. klassenraden vanaf het 5e uur
alter table public.vakanties add column if not exists vanaf_lesuur smallint check (vanaf_lesuur between 1 and 12);

-- Pauzes tijdens een examen, bv. [{"van":"10:00","minuten":15}]
alter table public.examens add column if not exists pauzes jsonb not null default '[]'::jsonb check (jsonb_typeof(pauzes) = 'array' and jsonb_array_length(pauzes) <= 4);
-- Update 022: eigen afspraken in de agenda, met uitnodigingen (ja/nee)
create table if not exists public.afspraken (
  id uuid primary key default gen_random_uuid(),
  eigenaar_id uuid not null default auth.uid() references public.profielen(id) on delete cascade,
  titel text not null check (length(titel) between 1 and 120),
  datum date not null,
  begin_tijd time,
  eind_tijd time,
  plaats text check (length(plaats) <= 200),
  notitie text check (length(notitie) <= 4000),
  herhaal text not null default 'nooit' check (herhaal in ('nooit', 'dag', 'week', '2weken', 'maand')),
  herhaal_tot date,
  -- met wie gedeeld (enkel leerkrachten en directie): hele klassen, lesgroepen (vak in een klas) en losse personen
  klassen uuid[] not null default '{}',
  lesgroepen uuid[] not null default '{}',
  personen uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  check ((begin_tijd is null) = (eind_tijd is null) and (eind_tijd is null or eind_tijd > begin_tijd)),
  check (herhaal_tot is null or herhaal_tot >= datum)
);
create index if not exists afspraken_eigenaar_idx on public.afspraken(eigenaar_id);
create index if not exists afspraken_datum_idx on public.afspraken(datum);

create table if not exists public.afspraak_genodigden (
  afspraak_id uuid not null references public.afspraken(id) on delete cascade,
  profiel_id uuid not null references public.profielen(id) on delete cascade,
  antwoord text not null default 'open' check (antwoord in ('open', 'ja', 'nee')),
  primary key (afspraak_id, profiel_id)
);
create index if not exists afspraak_genodigden_profiel_idx on public.afspraak_genodigden(profiel_id);

-- Ik zelf of mijn kind (zonder de directie: eigen afspraken zijn privé)
create or replace function public.is_ik_of_kind(p uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select p = (select auth.uid()) or exists (select 1 from public.ouder_kind where ouder_id = (select auth.uid()) and kind_id = p)
$$;
create or replace function public.mag_afspraak_zien(a uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.afspraken x where x.id = a and (public.is_ik_of_kind(x.eigenaar_id)
    or exists (select 1 from public.afspraak_genodigden g where g.afspraak_id = a and public.is_ik_of_kind(g.profiel_id))))
$$;
create or replace function public.is_afspraak_eigenaar(a uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.afspraken where id = a and eigenaar_id = (select auth.uid()))
$$;
revoke execute on function public.is_ik_of_kind(uuid), public.mag_afspraak_zien(uuid), public.is_afspraak_eigenaar(uuid) from public, anon;
grant execute on function public.is_ik_of_kind(uuid), public.mag_afspraak_zien(uuid), public.is_afspraak_eigenaar(uuid) to authenticated;

alter table public.afspraken enable row level security;
alter table public.afspraak_genodigden enable row level security;
revoke all on public.afspraken, public.afspraak_genodigden from anon;
revoke insert, update, delete on public.afspraak_genodigden from authenticated;
grant select on public.afspraak_genodigden to authenticated;
grant update (antwoord) on public.afspraak_genodigden to authenticated;

drop policy if exists "zien" on public.afspraken;
create policy "zien" on public.afspraken for select to authenticated using (public.mag_afspraak_zien(id));
drop policy if exists "maken" on public.afspraken;
create policy "maken" on public.afspraken for insert to authenticated with check (
  eigenaar_id = (select auth.uid())
  and (public.mijn_rol() in ('leerkracht', 'admin') or (cardinality(klassen) = 0 and cardinality(lesgroepen) = 0 and cardinality(personen) = 0)));
drop policy if exists "wijzigen" on public.afspraken;
create policy "wijzigen" on public.afspraken for update to authenticated using (eigenaar_id = (select auth.uid())) with check (
  eigenaar_id = (select auth.uid())
  and (public.mijn_rol() in ('leerkracht', 'admin') or (cardinality(klassen) = 0 and cardinality(lesgroepen) = 0 and cardinality(personen) = 0)));
drop policy if exists "wissen" on public.afspraken;
create policy "wissen" on public.afspraken for delete to authenticated using (eigenaar_id = (select auth.uid()));

drop policy if exists "zien" on public.afspraak_genodigden;
create policy "zien" on public.afspraak_genodigden for select to authenticated using (public.is_ik_of_kind(profiel_id) or public.is_afspraak_eigenaar(afspraak_id));
drop policy if exists "antwoorden" on public.afspraak_genodigden;
create policy "antwoorden" on public.afspraak_genodigden for update to authenticated using (profiel_id = (select auth.uid())) with check (profiel_id = (select auth.uid()));

-- Genodigden bijhouden: wie in de gekozen klassen, lesgroepen of personen zit, krijgt een uitnodiging (antwoorden blijven staan)
create or replace function privaat.afspraak_genodigden() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  with wie as (
    select p.id from public.profielen p
     where p.id <> new.eigenaar_id and (
           p.id = any(new.personen)
        or (p.rol = 'leerling' and p.klas_id = any(new.klassen))
        or (p.rol = 'leerling' and p.klas_id in (select l.klas_id from public.lesgroepen l where l.id = any(new.lesgroepen))))
  ), weg as (
    delete from public.afspraak_genodigden g where g.afspraak_id = new.id and g.profiel_id not in (select id from wie)
  )
  insert into public.afspraak_genodigden (afspraak_id, profiel_id)
  select new.id, id from wie on conflict do nothing;
  return null;
end $$;
drop trigger if exists genodigden on public.afspraken;
create trigger genodigden after insert or update of klassen, lesgroepen, personen on public.afspraken for each row execute function privaat.afspraak_genodigden();

-- Netjes bewaren
create or replace function privaat.netjes_afspraken() returns trigger language plpgsql security definer set search_path = '' as $$
begin new.titel := privaat.schoon(new.titel); new.plaats := nullif(privaat.schoon(new.plaats), ''); return new; end $$;
drop trigger if exists netjes on public.afspraken;
create trigger netjes before insert or update of titel, plaats on public.afspraken for each row execute function privaat.netjes_afspraken();

-- Pushmelding voor wie uitgenodigd wordt
create or replace function privaat.na_genodigden() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; a record;
begin
  for r in select n.afspraak_id, array_agg(n.profiel_id) as aan from nieuw n group by n.afspraak_id loop
    select * into a from public.afspraken where id = r.afspraak_id;
    perform privaat.meld(r.aan, 'afspraken', privaat.zin('Uitnodiging', privaat.naam(a.eigenaar_id)),
      privaat.zin(a.titel, privaat.dag(a.datum) || coalesce(', ' || to_char(a.begin_tijd, 'HH24:MI') || '–' || to_char(a.eind_tijd, 'HH24:MI'), ''), a.plaats), '/');
  end loop;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;
drop trigger if exists push_genodigden on public.afspraak_genodigden;
create trigger push_genodigden after insert on public.afspraak_genodigden referencing new table as nieuw for each statement execute function privaat.na_genodigden();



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
