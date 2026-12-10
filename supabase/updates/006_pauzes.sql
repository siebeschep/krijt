-- Krijt – pauzes met een naam tussen de lesuren (elke dag hetzelfde).
-- De tijd van een pauze = van het einde van lesuur `na_lesuur` tot het begin van het volgende lesuur.

create table public.pauzes (
  na_lesuur smallint primary key check (na_lesuur between 1 and 12),
  naam text not null check (length(trim(naam)) between 1 and 40)
);

-- Bestaande gaten van 10 minuten of meer worden pauzes.
insert into public.pauzes (na_lesuur, naam)
select a.nummer, case when extract(epoch from (b.begin - a.einde)) / 60 >= 40 then 'Middagpauze' else 'Speeltijd' end
from public.lesuren a join public.lesuren b on b.nummer = a.nummer + 1
where extract(epoch from (b.begin - a.einde)) / 60 >= 10
on conflict do nothing;

alter table public.pauzes enable row level security;
revoke all on public.pauzes from anon;
create policy "lezen" on public.pauzes for select to authenticated using (public.mijn_rol() is not null);
create policy "admin" on public.pauzes for all to authenticated using (public.is_admin()) with check (public.is_admin());
