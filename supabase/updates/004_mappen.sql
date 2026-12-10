-- Krijt – mappen (met submappen) per vak en materiaal bij een les.
-- Draai dit na 003_koppelen.sql.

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
