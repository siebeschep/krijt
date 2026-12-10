-- Update 009: lesonderwerp per les (vak, dag, lesuur)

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
