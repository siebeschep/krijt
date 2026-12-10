-- Update 018: formatieve evaluaties (FO) staan bij de resultaten maar tellen niet mee
alter table public.evaluaties drop constraint if exists evaluaties_soort_check;
alter table public.evaluaties add constraint evaluaties_soort_check check (soort in ('DW', 'PW', 'FO'));
