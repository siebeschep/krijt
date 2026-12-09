-- Krijt – leerkrachten met of zonder account, meerdere leerkrachten per vak en per lesuur.
-- Draai dit op een database die al schema.sql (versie zonder deze update) heeft.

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
