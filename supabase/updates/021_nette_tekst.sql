-- Update 021: nette tekst (geen dubbele of losse spaties in namen en titels), duidelijkere meldingen
create or replace function privaat.schoon(t text) returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(t, '[[:space:]\u00a0\u200b]+', ' ', 'g'))
$$;
-- Stukjes tekst samenvoegen met ' · ', lege stukjes vallen weg
create or replace function privaat.zin(variadic delen text[]) returns text language sql immutable set search_path = '' as $$
  select array_to_string(array(select privaat.schoon(x) from unnest(delen) x where nullif(privaat.schoon(x), '') is not null), ' · ')
$$;
create or replace function privaat.naam(p uuid) returns text language sql stable set search_path = '' as $$
  select concat_ws(' ', nullif(privaat.schoon(voornaam), ''), nullif(privaat.schoon(achternaam), '')) from public.profielen where id = p
$$;
-- Namen en titels altijd netjes bewaren (ook wat al in de databank stond)
do $$
declare r record;
begin
  for r in select * from (values
    ('profielen', array['voornaam','achternaam']), ('leerkrachten', array['voornaam','achternaam','email']), ('klassen', array['naam','richting']),
    ('vakken', array['naam','kort']), ('agenda_items', array['titel']), ('berichten', array['onderwerp']), ('evaluaties', array['titel']),
    ('activiteiten', array['naam','plaats']), ('examenperiodes', array['naam']), ('vakanties', array['naam']), ('mappen', array['naam']),
    ('prikbord', array['titel']), ('lesonderwerpen', array['onderwerp']), ('rapportperiodes', array['naam']), ('materialen', array['titel']),
    ('examens', array['lokaal']), ('toezichten', array['lokaal']), ('studiesessies', array['titel'])) v(t, ks) loop
    execute format('create or replace function privaat.%I() returns trigger language plpgsql security definer set search_path = '''' as $f$ begin %s return new; end $f$',
      'netjes_' || r.t, (select string_agg(format('new.%1$I := privaat.schoon(new.%1$I);', k), ' ') from unnest(r.ks) k));
    execute format('drop trigger if exists netjes on public.%I', r.t);
    execute format('create trigger netjes before insert or update of %s on public.%I for each row execute function privaat.%I()',
      (select string_agg(quote_ident(k), ', ') from unnest(r.ks) k), r.t, 'netjes_' || r.t);
    execute format('update public.%I set %s where %s', r.t,
      (select string_agg(format('%1$I = privaat.schoon(%1$I)', k), ', ') from unnest(r.ks) k),
      (select string_agg(format('%1$I is distinct from privaat.schoon(%1$I)', k), ' or ') from unnest(r.ks) k));
  end loop;
end $$;

/* ───────── Meldingen: geen losse scheidingstekens, ouders zien over welk kind het gaat ───────── */
-- Melding voor een leerling en (met de voornaam erbij) voor de ouders
create or replace function privaat.meld_leerling(p_leerling uuid, p_soort text, p_kop text, p_extra text, p_tekst text, p_url text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform privaat.meld(array[p_leerling], p_soort, privaat.zin(p_kop, p_extra), p_tekst, p_url);
  perform privaat.meld(coalesce((select array_agg(ouder_id) from public.ouder_kind where kind_id = p_leerling), '{}'), p_soort,
    privaat.zin(p_kop || ' voor ' || (select privaat.schoon(voornaam) from public.profielen where id = p_leerling), p_extra), p_tekst, p_url);
end $$;
revoke execute on function privaat.meld_leerling(uuid, text, text, text, text, text) from public, anon, authenticated;

create or replace function privaat.na_ontvangers() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select n.bericht_id, array_agg(n.ontvanger_id) as aan from nieuw n group by n.bericht_id loop
    perform privaat.meld(r.aan, 'berichten',
      (select 'Bericht van ' || coalesce(privaat.naam(b.afzender_id), 'Krijt') from public.berichten b where b.id = r.bericht_id),
      (select privaat.schoon(b.onderwerp) from public.berichten b where b.id = r.bericht_id),
      (select '/berichten/' || b.draad_id from public.berichten b where b.id = r.bericht_id));
  end loop;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

create or replace function privaat.na_evaluatie() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  if new.gepubliceerd and not coalesce(old.gepubliceerd, false) then
    for r in select s.leerling_id from public.scores s where s.evaluatie_id = new.id and s.score is not null loop
      perform privaat.meld_leerling(r.leerling_id, 'resultaten', 'Nieuw resultaat', privaat.vak_van(new.lesgroep_id), new.titel, '/resultaten');
    end loop;
  end if;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

create or replace function privaat.na_score() returns trigger language plpgsql security definer set search_path = '' as $$
declare e record;
begin
  if new.score is null or (tg_op = 'UPDATE' and old.score is not distinct from new.score) then return null; end if;
  select * into e from public.evaluaties where id = new.evaluatie_id;
  if e is null or not e.gepubliceerd then return null; end if;
  perform privaat.meld_leerling(new.leerling_id, 'resultaten',
    case when tg_op = 'UPDATE' and old.score is not null then 'Resultaat aangepast' else 'Nieuw resultaat' end, privaat.vak_van(e.lesgroep_id), e.titel, '/resultaten');
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

create or replace function privaat.na_roosterwijziging() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; v_tekst text;
begin
  for r in
    select n.lesgroep_id, count(*) as aantal, min(n.datum) as eerste,
           (array_agg(n.soort::text order by n.datum, n.lesuur))[1] as soort,
           (array_agg(n.lesuur order by n.datum, n.lesuur))[1] as uur,
           (array_agg(n.koppel order by n.datum, n.lesuur))[1] as koppel,
           (array_agg(n.opmerking order by n.datum, n.lesuur))[1] as opmerking,
           array_agg(distinct k.profiel_id) filter (where k.profiel_id is not null) as vervangers,
           l.klas_id
      from nieuw n join public.lesgroepen l on l.id = n.lesgroep_id
      left join public.leerkrachten k on k.id = n.vervanger_id
     where n.datum between current_date and current_date + 14
       and not (n.soort = 'vervalt' and n.koppel is not null)
     group by n.lesgroep_id, l.klas_id
  loop
    v_tekst := privaat.zin(case
      when r.aantal > 1 then r.aantal || ' lessen gewijzigd vanaf ' || privaat.dag(r.eerste)
      when r.koppel is not null then 'Verplaatst naar ' || privaat.dag(r.eerste) || ', ' || r.uur || 'e uur'
      when r.soort = 'vervalt' then privaat.dag(r.eerste) || ', ' || r.uur || 'e uur valt weg'
      when r.soort = 'extra' then 'Extra les ' || privaat.dag(r.eerste) || ', ' || r.uur || 'e uur'
      else privaat.dag(r.eerste) || ', ' || r.uur || 'e uur gewijzigd' end,
      case when r.aantal = 1 and r.koppel is null then left(r.opmerking, 80) end);
    perform privaat.meld(privaat.klas_en_ouders(r.klas_id) || privaat.lk_van_lesgroep(r.lesgroep_id) || coalesce(r.vervangers, '{}'),
      'rooster', privaat.zin('Roosterwijziging', privaat.vak_van(r.lesgroep_id)), v_tekst, '/agenda');
  end loop;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

create or replace function privaat.na_item() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.type = 'info' or new.datum < current_date then return null; end if;
  perform privaat.meld(privaat.klas_en_ouders((select klas_id from public.lesgroepen where id = new.lesgroep_id)), 'taken',
    privaat.zin(case new.type when 'toets' then 'Nieuwe toets' when 'meebrengen' then 'Meebrengen' else 'Nieuwe taak' end, privaat.vak_van(new.lesgroep_id)),
    privaat.zin(new.titel, privaat.dag(new.datum)), '/taken');
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

-- Leerlingen: "Je rapport staat klaar"; ouders: "Rapport van <kind> staat klaar"
create or replace function privaat.na_rapport_open() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; v_periode text;
begin
  select privaat.schoon(naam) into v_periode from public.rapportperiodes where id = new.periode_id;
  for r in select id, privaat.schoon(voornaam) as voornaam from public.profielen where klas_id = new.klas_id and rol = 'leerling' loop
    perform privaat.meld(array[r.id], 'rapport', 'Je rapport staat klaar', v_periode, '/rapport');
    perform privaat.meld(coalesce((select array_agg(ouder_id) from public.ouder_kind where kind_id = r.id), '{}'), 'rapport',
      'Rapport van ' || r.voornaam || ' staat klaar', v_periode, '/rapport');
  end loop;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

create or replace function privaat.na_afwezigheid() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select n.leerling_id, n.bron, min(n.datum) as van, max(n.datum) as tot, count(*) as aantal,
                  (array_agg(n.lesuur))[1] as uur, (array_agg(n.soort))[1] as soort
             from nieuw n group by n.leerling_id, n.bron loop
    if r.bron = 'ouder' then
      perform privaat.meld((select coalesce(array_agg(id), '{}') from public.profielen where rol = 'admin'), 'afwezigheden',
        privaat.zin('Afwezigheid gemeld', privaat.naam(r.leerling_id)),
        privaat.dag(r.van) || case when r.tot > r.van then ' t.e.m. ' || privaat.dag(r.tot) else '' end, '/afwezigheden');
    elsif r.bron = 'leerkracht' then
      perform privaat.meld(coalesce((select array_agg(ouder_id) from public.ouder_kind where kind_id = r.leerling_id), '{}'), 'afwezigheden',
        (select privaat.schoon(voornaam) from public.profielen where id = r.leerling_id) || case when r.soort = 'te_laat' then ' was te laat' else ' was afwezig' end,
        privaat.dag(r.van) || coalesce(', ' || r.uur || 'e uur', ''), '/afwezigheden');
    end if;
  end loop;
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

create or replace function privaat.na_toezicht() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.leerkracht_id is null or (tg_op = 'UPDATE' and old.leerkracht_id is not distinct from new.leerkracht_id) then return null; end if;
  perform privaat.meld(coalesce((select array[profiel_id] from public.leerkrachten where id = new.leerkracht_id and profiel_id is not null), '{}'), 'examens',
    'Nieuw toezicht', privaat.zin(privaat.dag(new.datum) || ', ' || to_char(new.begin_tijd, 'HH24:MI') || '–' || to_char(new.eind_tijd, 'HH24:MI'), new.lokaal), '/examens');
  return null;
exception when others then
  raise warning 'melding overgeslagen: %', sqlerrm;
  return null;
end $$;

-- Vakantie of vrije dag die pas vanaf een bepaald lesuur begint (enkel op de eerste dag), bv. klassenraden vanaf het 5e uur
alter table public.vakanties add column if not exists vanaf_lesuur smallint check (vanaf_lesuur between 1 and 12);

-- Pauzes tijdens een examen, bv. [{"van":"10:00","minuten":15}]
alter table public.examens add column if not exists pauzes jsonb not null default '[]'::jsonb check (jsonb_typeof(pauzes) = 'array' and jsonb_array_length(pauzes) <= 4);
