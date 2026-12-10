-- Update 014: bij leerkrachten met een account tonen we het e-mailadres van die account (één bron)
create or replace function public.leerkracht_emails() returns table (id uuid, email text)
language sql stable security definer set search_path = '' as $$
  select k.id,
         case when k.profiel_id is null then k.email
              when u.email like '%@geen-mail.krijt.%' then null
              else u.email end
    from public.leerkrachten k
    left join auth.users u on u.id = k.profiel_id
   where public.is_admin()
$$;
-- Oude kopieën opruimen: voor leerkrachten met een account geldt het e-mailadres van de account
update public.leerkrachten set email = null where profiel_id is not null and email is not null;

-- Vakanties en vrije dagen: geen lessen op die dagen
create table if not exists public.vakanties (
  id uuid primary key default gen_random_uuid(),
  naam text not null check (length(trim(naam)) between 1 and 80),
  van date not null,
  tot date not null,
  created_at timestamptz not null default now(),
  check (tot >= van)
);
create index if not exists vakanties_van_idx on public.vakanties(van);
alter table public.vakanties enable row level security;
revoke all on public.vakanties from anon;
drop policy if exists "lezen" on public.vakanties;
create policy "lezen" on public.vakanties for select to authenticated using (public.mijn_rol() is not null);
drop policy if exists "admin" on public.vakanties;
create policy "admin" on public.vakanties for all to authenticated using (public.is_admin()) with check (public.is_admin());
-- Gekoppelde leerkrachten bewaren geen eigen kopie van het e-mailadres (de account is de bron)
create or replace function public.leerkracht_email_weg() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.profiel_id is not null then new.email := null; end if;
  return new;
end $$;
drop trigger if exists leerkracht_email_weg on public.leerkrachten;
create trigger leerkracht_email_weg before insert or update on public.leerkrachten
  for each row execute function public.leerkracht_email_weg();
