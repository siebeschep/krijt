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

