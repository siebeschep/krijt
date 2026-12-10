-- Krijt – elk vak hoort bij zijn leerkracht(en): eigen naam/kleur, zelf lesuren, lokalen en collega's beheren,
-- en mappen kunnen gedeeld worden met andere klassen van dezelfde leerkracht.
-- Draai dit na 006_pauzes.sql.

-- Twee leerkrachten kunnen elk een eigen "Wiskunde" hebben.
alter table public.vakken drop constraint if exists vakken_naam_key;

/* ───────── Wie beheert een vak (lesgroep)? Directie of een vaste leerkracht van dat vak. ───────── */
create or replace function public.beheert_vak(lg uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.is_admin() or exists (
    select 1 from public.lesgroep_leerkrachten ll join public.leerkrachten k on k.id = ll.leerkracht_id
    where ll.lesgroep_id = lg and k.profiel_id = (select auth.uid()))
$$;

create or replace function public.slot_lesgroep(p_slot uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select lesgroep_id from public.rooster where id = p_slot
$$;

-- Naam, afkorting en kleur wijzigen voor het vak van deze leerkracht(en).
-- Gebruikt een ander vak (zelfde naam) bij een andere leerkracht, dan wordt het vak gesplitst.
create or replace function public.wijzig_vak(p_lesgroep uuid, p_naam text, p_kort text, p_kleur text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_vak uuid; v_lks uuid[]; v_doel uuid[]; v_totaal int; v_nieuw uuid; v_naam text; v_kort text;
begin
  if not public.beheert_vak(p_lesgroep) then raise exception 'Je beheert dit vak niet'; end if;
  v_naam := trim(coalesce(p_naam, ''));
  if length(v_naam) = 0 or length(v_naam) > 80 then raise exception 'Geef het vak een naam (max. 80 tekens)'; end if;
  if p_kleur !~ '^#[0-9a-fA-F]{6}$' then raise exception 'Ongeldige kleur'; end if;
  v_kort := upper(left(coalesce(nullif(trim(p_kort), ''), v_naam), 4));
  select vak_id into v_vak from public.lesgroepen where id = p_lesgroep;
  select coalesce(array_agg(leerkracht_id), '{}') into v_lks from public.lesgroep_leerkrachten where lesgroep_id = p_lesgroep;
  select array_agg(l.id) into v_doel from public.lesgroepen l
   where l.vak_id = v_vak and (l.id = p_lesgroep or (
     exists (select 1 from public.lesgroep_leerkrachten x where x.lesgroep_id = l.id and x.leerkracht_id = any(v_lks))
     and public.beheert_vak(l.id)));
  select count(*) into v_totaal from public.lesgroepen where vak_id = v_vak;
  if v_totaal = cardinality(v_doel) then
    update public.vakken set naam = v_naam, kort = v_kort, kleur = p_kleur where id = v_vak;
    return v_vak;
  end if;
  insert into public.vakken (naam, kort, kleur) values (v_naam, v_kort, p_kleur) returning id into v_nieuw;
  update public.lesgroepen set vak_id = v_nieuw where id = any(v_doel);
  return v_nieuw;
end $$;

/* ───────── Leerkrachten beheren zelf lesuren, lokalen en collega's van hun vak ───────── */
create policy "vakleerkracht" on public.rooster for all to authenticated
  using (public.beheert_vak(lesgroep_id)) with check (public.beheert_vak(lesgroep_id));
create policy "vakleerkracht" on public.rooster_leerkrachten for all to authenticated
  using (public.beheert_vak(public.slot_lesgroep(rooster_id))) with check (public.beheert_vak(public.slot_lesgroep(rooster_id)));
create policy "vakleerkracht" on public.lesgroep_leerkrachten for all to authenticated
  using (public.beheert_vak(lesgroep_id)) with check (public.beheert_vak(lesgroep_id));

/* ───────── Mappen delen met andere klassen ───────── */
create table public.map_delen (
  map_id uuid not null references public.mappen(id) on delete cascade,
  lesgroep_id uuid not null references public.lesgroepen(id) on delete cascade,
  primary key (map_id, lesgroep_id)
);
create index on public.map_delen(lesgroep_id);
create index on public.materialen(pad);

-- Zichtbaar als de map (of een bovenliggende map) bij een zichtbaar vak hoort of ermee gedeeld is.
create or replace function public.map_zichtbaar(p_map uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with recursive keten(id, ouder_id, lesgroep_id) as (
    select id, ouder_id, lesgroep_id from public.mappen where id = p_map
    union all
    select m.id, m.ouder_id, m.lesgroep_id from public.mappen m join keten k on m.id = k.ouder_id
  )
  select exists (select 1 from keten where public.lesgroep_zichtbaar(lesgroep_id))
      or exists (select 1 from keten k join public.map_delen d on d.map_id = k.id where public.lesgroep_zichtbaar(d.lesgroep_id))
$$;

create or replace function public.bestand_zichtbaar(p_pad text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.materialen m where m.pad = p_pad and m.map_id is not null and public.map_zichtbaar(m.map_id))
$$;

create or replace function public.mag_map_delen(p_map uuid, p_lesgroep uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.geeft_les(p_lesgroep) and coalesce((select public.geeft_les(lesgroep_id) from public.mappen where id = p_map), false)
$$;

alter table public.map_delen enable row level security;
revoke all on public.map_delen from anon;
create policy "lezen" on public.map_delen for select to authenticated
  using (public.lesgroep_zichtbaar(lesgroep_id) or public.map_zichtbaar(map_id));
create policy "leerkracht deelt" on public.map_delen for insert to authenticated with check (public.mag_map_delen(map_id, lesgroep_id));
create policy "leerkracht stopt" on public.map_delen for delete to authenticated using (public.mag_map_delen(map_id, lesgroep_id));

drop policy if exists "lezen" on public.mappen;
create policy "lezen" on public.mappen for select to authenticated
  using (public.lesgroep_zichtbaar(lesgroep_id) or public.map_zichtbaar(id));
drop policy if exists "lezen" on public.materialen;
create policy "lezen" on public.materialen for select to authenticated
  using (public.lesgroep_zichtbaar(lesgroep_id) or (map_id is not null and public.map_zichtbaar(map_id)));
drop policy if exists "materiaal lezen" on storage.objects;
create policy "materiaal lezen" on storage.objects for select to authenticated
  using (bucket_id = 'materialen' and (public.lesgroep_zichtbaar(public.pad_lesgroep(name)) or public.bestand_zichtbaar(name)));

do $$
declare f text;
begin
  foreach f in array array['public.beheert_vak(uuid)', 'public.slot_lesgroep(uuid)', 'public.wijzig_vak(uuid, text, text, text)',
    'public.map_zichtbaar(uuid)', 'public.bestand_zichtbaar(text)', 'public.mag_map_delen(uuid, uuid)'] loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;
