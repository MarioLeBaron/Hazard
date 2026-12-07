-- Company legal name + address printed on every PDF (source: official B12 letterhead).
-- Keep in sync with lib/brand.ts (the app falls back to lib/brand.ts if these are null).
alter table public.company_settings
  add column legal_name    text,
  add column address_line  text;

alter table public.company_settings alter column company_name set default 'B12 Drywall';

update public.company_settings set
  company_name = 'B12 Drywall',
  legal_name   = 'B12 Drywall, Inc.',
  address_line = '11467 Sunrise Gold Circle, Suite 8, Rancho Cordova, CA 95742',
  logo_path    = '/brand/b12-logo.png',
  updated_at   = now()
where id = 1;
