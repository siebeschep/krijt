-- Update 011: aanmelden met een zelfgekozen gebruikersnaam (ook voor accounts zonder e-mailadres)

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
