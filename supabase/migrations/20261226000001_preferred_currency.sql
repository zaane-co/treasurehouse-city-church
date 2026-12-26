-- Gifts can be in naira or US dollars. Each gift keeps its own currency; the church picks a
-- preferred one, used as the default on the giving form and shown first in totals.

alter table public.organizations
  add column if not exists currency character(3) not null default 'NGN';

alter table public.organizations
  add constraint organizations_currency_check check (currency in ('NGN', 'USD'));

-- The baseline defaulted gifts to USD. The app always sends a currency; NGN is the safer default.
alter table public.giving_records
  alter column currency set default 'NGN';

alter table public.giving_records
  add constraint giving_records_currency_check check (currency in ('NGN', 'USD'));
