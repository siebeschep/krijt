-- Update 012: mappen en materiaal verbergen voor leerlingen, en zelf de volgorde kiezen

alter table public.mappen add column if not exists verborgen boolean not null default false;
alter table public.mappen add column if not exists volgorde integer;
alter table public.materialen add column if not exists verborgen boolean not null default false;
alter table public.materialen add column if not exists volgorde integer;

-- Leerkrachten en directie zien ook wat verborgen is; leerlingen en ouders niet.
create or replace function public.ziet_verborgen() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(public.mijn_rol()::text in ('leerkracht', 'admin'), false)
$$;

-- Is deze map (of een map erboven) verborgen?
create or replace function public.map_verborgen(p_map uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  with recursive keten(id, ouder_id, verborgen) as (
    select id, ouder_id, verborgen from public.mappen where id = p_map
    union all
    select m.id, m.ouder_id, m.verborgen from public.mappen m join keten k on m.id = k.ouder_id
  )
  select coalesce(bool_or(verborgen), false) from keten
$$;

create or replace function public.materiaal_verborgen(p_pad text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.materialen m
                  where m.pad = p_pad and (m.verborgen or (m.map_id is not null and public.map_verborgen(m.map_id))))
$$;

revoke execute on function public.ziet_verborgen() from public, anon;
revoke execute on function public.map_verborgen(uuid) from public, anon;
revoke execute on function public.materiaal_verborgen(text) from public, anon;
grant execute on function public.ziet_verborgen() to authenticated;
grant execute on function public.map_verborgen(uuid) to authenticated;
grant execute on function public.materiaal_verborgen(text) to authenticated;

drop policy if exists "lezen" on public.mappen;
create policy "lezen" on public.mappen for select to authenticated
  using ((public.lesgroep_zichtbaar(lesgroep_id) or public.map_zichtbaar(id))
         and (public.ziet_verborgen() or not public.map_verborgen(id)));

drop policy if exists "lezen" on public.materialen;
create policy "lezen" on public.materialen for select to authenticated
  using ((public.lesgroep_zichtbaar(lesgroep_id) or (map_id is not null and public.map_zichtbaar(map_id)))
         and (public.ziet_verborgen() or (not verborgen and (map_id is null or not public.map_verborgen(map_id)))));

drop policy if exists "materiaal lezen" on storage.objects;
create policy "materiaal lezen" on storage.objects for select to authenticated
  using (bucket_id = 'materialen'
         and (public.lesgroep_zichtbaar(public.pad_lesgroep(name)) or public.bestand_zichtbaar(name))
         and (public.ziet_verborgen() or not public.materiaal_verborgen(name)));
