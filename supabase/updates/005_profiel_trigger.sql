-- Krijt – profiel ook aanmaken als de rol pas na het account wordt opgeslagen
-- (Supabase bewaart app_metadata bij een nieuw account in een tweede stap).

drop trigger if exists op_nieuwe_gebruiker on auth.users;
create trigger op_nieuwe_gebruiker after insert or update of raw_app_meta_data on auth.users
  for each row execute function public.nieuw_profiel();

-- Herstel: accounts met een rol maar zonder profiel.
insert into public.profielen (id, voornaam, achternaam, rol, klas_id)
select u.id,
       coalesce(u.raw_user_meta_data->>'voornaam', split_part(u.email, '@', 1)),
       coalesce(u.raw_user_meta_data->>'achternaam', ''),
       (u.raw_app_meta_data->>'rol')::public.rol,
       nullif(u.raw_app_meta_data->>'klas_id', '')::uuid
from auth.users u
where u.raw_app_meta_data ? 'rol' and not exists (select 1 from public.profielen p where p.id = u.id)
on conflict (id) do nothing;
