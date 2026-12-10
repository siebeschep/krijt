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
