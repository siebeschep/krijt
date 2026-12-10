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
