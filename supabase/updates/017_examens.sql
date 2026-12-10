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
