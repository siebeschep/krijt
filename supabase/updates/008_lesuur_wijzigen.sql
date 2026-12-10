-- Update 008: lesuur wijzigen voor één dag of een periode, verplaatsen, en leerkrachten
-- mogen wijzigingen maken voor hun eigen vak.

-- Wijzigingen die samen zijn ingepland (een periode) delen een reeks.
alter table public.roosterwijzigingen add column if not exists reeks uuid;
-- Een verplaatste les = 'vervalt' + 'extra' met dezelfde koppel.
alter table public.roosterwijzigingen add column if not exists koppel uuid;
create index if not exists roosterwijzigingen_reeks_idx on public.roosterwijzigingen(reeks);
create index if not exists roosterwijzigingen_koppel_idx on public.roosterwijzigingen(koppel);

-- Verwijder je één helft van een verplaatsing, dan verdwijnt de andere helft ook.
-- Draait met de rechten van de gebruiker (RLS blijft gelden).
create or replace function public.wis_gekoppelde_wijziging() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.koppel is not null then
    delete from public.roosterwijzigingen where koppel = old.koppel and id <> old.id;
  end if;
  return null;
end $$;
drop trigger if exists wis_koppel on public.roosterwijzigingen;
create trigger wis_koppel after delete on public.roosterwijzigingen
  for each row execute function public.wis_gekoppelde_wijziging();
revoke execute on function public.wis_gekoppelde_wijziging() from public, anon;

-- Leerkrachten beheren de wijzigingen van hun eigen vak.
drop policy if exists "vakleerkracht" on public.roosterwijzigingen;
create policy "vakleerkracht" on public.roosterwijzigingen for all to authenticated
  using (public.beheert_vak(lesgroep_id)) with check (public.beheert_vak(lesgroep_id));
