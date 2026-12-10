-- Update 010: klastitularissen, en mappen enkel delen met hetzelfde vak

create table if not exists public.klastitularissen (
  klas_id uuid not null references public.klassen(id) on delete cascade,
  leerkracht_id uuid not null references public.leerkrachten(id) on delete cascade,
  primary key (klas_id, leerkracht_id)
);
create index if not exists klastitularissen_lk_idx on public.klastitularissen(leerkracht_id);
alter table public.klastitularissen enable row level security;
revoke all on public.klastitularissen from anon;
drop policy if exists "lezen" on public.klastitularissen;
create policy "lezen" on public.klastitularissen for select to authenticated using (public.mijn_rol() is not null);
drop policy if exists "admin" on public.klastitularissen;
create policy "admin" on public.klastitularissen for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Twee lesgroepen hebben hetzelfde vak als de vaknaam gelijk is (ook als het vak per leerkracht gesplitst is).
create or replace function public.zelfde_vak(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select lower(trim(v1.naam)) = lower(trim(v2.naam))
      from public.lesgroepen l1 join public.vakken v1 on v1.id = l1.vak_id,
           public.lesgroepen l2 join public.vakken v2 on v2.id = l2.vak_id
     where l1.id = a and l2.id = b), false)
$$;
revoke execute on function public.zelfde_vak(uuid, uuid) from public, anon;
grant execute on function public.zelfde_vak(uuid, uuid) to authenticated;

create or replace function public.mag_map_delen(p_map uuid, p_lesgroep uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.geeft_les(p_lesgroep) and coalesce((
    select public.geeft_les(m.lesgroep_id) and public.zelfde_vak(m.lesgroep_id, p_lesgroep)
      from public.mappen m where m.id = p_map), false)
$$;

-- Stoppen met delen mag altijd (ook bij oude, foute delingen).
drop policy if exists "leerkracht stopt" on public.map_delen;
create policy "leerkracht stopt" on public.map_delen for delete to authenticated
  using (public.geeft_les(lesgroep_id) or coalesce((select public.geeft_les(m.lesgroep_id) from public.mappen m where m.id = map_id), false));

-- Mappen die met een ander vak gedeeld waren, worden daar niet meer getoond.
delete from public.map_delen d using public.mappen m
 where m.id = d.map_id and not public.zelfde_vak(m.lesgroep_id, d.lesgroep_id);

-- Samenvoegen van leerkrachten neemt ook het titularisschap mee.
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
  insert into public.klastitularissen (klas_id, leerkracht_id)
    select klas_id, p_naar from public.klastitularissen where leerkracht_id = p_van on conflict do nothing;
  update public.roosterwijzigingen set vervanger_id = p_naar where vervanger_id = p_van;

  delete from public.leerkrachten where id = p_van;
  update public.leerkrachten set
    profiel_id = coalesce(v_naar.profiel_id, v_van.profiel_id),
    email = coalesce(v_naar.email, v_van.email)
   where id = p_naar;
end $$;
