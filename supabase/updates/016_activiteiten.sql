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
