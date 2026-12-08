-- Native accounts and revocable server-side sessions (no InsForge dependency).
create table public.accounts (
  id text primary key default gen_random_uuid()::text,
  email text not null unique check (email = lower(email)),
  password_hash text not null,
  created_at timestamptz not null default now()
);
create table public.sessions (
  token_hash text primary key,
  user_id text not null references public.accounts(id) on delete cascade,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
create index sessions_user_idx on public.sessions(user_id);
create index sessions_expiry_idx on public.sessions(expires_at);
alter table public.profiles add constraint profiles_account_fk foreign key (user_id) references public.accounts(id) on delete cascade;
alter table public.enrollments add constraint enrollments_account_fk foreign key (user_id) references public.accounts(id);
alter table public.payment_orders add constraint payment_orders_account_fk foreign key (user_id) references public.accounts(id);
create unique index payment_orders_payment_unique on public.payment_orders(provider_id, provider_payment_id)
where provider_payment_id is not null;
create table public.rate_limits (
  key text primary key,
  hits integer not null default 1,
  expires_at timestamptz not null
);
alter table public.enrollments add column moodle_sync_status text not null default 'pending'
  check (moodle_sync_status in ('pending','syncing','synced','failed','disabled'));
alter table public.enrollments add column moodle_sync_error text;
alter table public.enrollments add column moodle_sync_at timestamptz;
alter table public.enrollments add column moodle_sync_attempts integer not null default 0;
create index enrollments_moodle_sync_idx on public.enrollments(moodle_sync_status, moodle_sync_at);
-- Future payment providers and integration settings retain their existing schema.
insert into public.payment_providers(id,name,status,public_config) values
  ('mercadopago','Mercado Pago','inactive','{"currency":"CLP"}'),
  ('webpay','Webpay Plus','inactive','{"currency":"CLP"}'),
  ('bank_transfer','Transferencia bancaria','inactive','{"currency":"CLP"}')
on conflict (id) do nothing;
insert into public.integration_settings(id,name,provider,status,public_config) values
  ('moodle','Aula virtual','moodle','inactive','{"embedEnabled":false}'),
  ('retool','Administración interna','retool','inactive','{}'),
  ('email','Notificaciones','resend_or_sendgrid','inactive','{}'),
  ('analytics','Analítica','analytics','inactive','{}')
on conflict (id) do nothing;
