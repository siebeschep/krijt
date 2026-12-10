-- Krijt – leerkrachten koppelen zonder dubbels + samenvoegen.
-- Draai dit na 002_leerkrachten.sql.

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
