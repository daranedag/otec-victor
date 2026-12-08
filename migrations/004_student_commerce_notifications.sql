-- Student data and versioned legal documents. Existing admin profiles may remain minimal.
alter table public.profiles
  add column first_names text,
  add column last_names text,
  add column document_type text check (document_type in ('rut','passport','other')),
  add column document_number text,
  add column occupation text,
  add column region text,
  add column commune text;
alter table public.accounts add column email_verified_at timestamptz;
create table public.legal_documents (
  id uuid primary key default gen_random_uuid(),
  kind text not null check(kind in ('terms','privacy','purchase_terms','refund_policy','support','certification')),
  version text not null,
  title text not null,
  body text not null,
  status text not null default 'draft' check(status in ('draft','published','archived')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(kind,version)
);
create unique index legal_current_kind on public.legal_documents(kind) where status='published';
create table public.legal_acceptances (
  user_id text not null references public.accounts(id),
  document_id uuid not null references public.legal_documents(id),
  accepted_at timestamptz not null default now(),
  primary key(user_id,document_id)
);
create table public.account_tokens (
  token_hash text primary key,
  user_id text not null references public.accounts(id) on delete cascade,
  purpose text not null check(purpose in ('verify_email','reset_password')),
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index account_tokens_user_idx on public.account_tokens(user_id,purpose,expires_at);
-- Course delivery, scheduling and capacity.
alter table public.courses
  add column delivery_mode text not null default 'synchronous' check(delivery_mode in ('synchronous','asynchronous','mixed')),
  add column access_days integer check(access_days is null or access_days>0);
alter table public.course_schedules
  add column capacity integer check(capacity is null or capacity>0),
  add column enrollment_deadline timestamptz;
create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check(code=upper(code)),
  description text,
  discount_type text not null check(discount_type in ('percent','fixed')),
  discount_value integer not null check(discount_value>0),
  course_id uuid references public.courses(id),
  starts_at timestamptz,
  ends_at timestamptz,
  max_uses integer check(max_uses is null or max_uses>0),
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(discount_type <> 'percent' or discount_value <= 100),
  check(ends_at is null or starts_at is null or ends_at>starts_at)
);
create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  audience text not null check(audience in ('alumni','group')),
  minimum_quantity integer not null default 1 check(minimum_quantity>0),
  discount_type text not null check(discount_type in ('percent','fixed')),
  discount_value integer not null check(discount_value>0),
  course_id uuid references public.courses(id),
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check(discount_type <> 'percent' or discount_value <= 100),
  check(ends_at is null or starts_at is null or ends_at>starts_at)
);
alter table public.payment_orders
  add column schedule_id uuid references public.course_schedules(id),
  add column quantity integer not null default 1 check(quantity between 1 and 50),
  add column subtotal_clp integer check(subtotal_clp>=0),
  add column discount_clp integer not null default 0 check(discount_clp>=0),
  add column coupon_id uuid references public.coupons(id),
  add column promotion_id uuid references public.promotions(id),
  add column reserved_until timestamptz,
  add column fulfillment_status text not null default 'pending' check(fulfillment_status in ('pending','fulfilled','requires_review','cancelled')),
  add column fulfillment_error text;
create index payment_orders_schedule_idx on public.payment_orders(schedule_id,status,reserved_until);
create index payment_orders_coupon_idx on public.payment_orders(coupon_id,status,reserved_until);
alter table public.enrollments
  add column schedule_id uuid references public.course_schedules(id),
  add column payment_order_id uuid references public.payment_orders(id),
  add column progress_percent numeric(5,2) check(progress_percent between 0 and 100),
  add column grade_display text,
  add column progress_synced_at timestamptz,
  add column completed_at timestamptz,
  add column access_expires_at timestamptz;
create table public.group_seats (
  id uuid primary key default gen_random_uuid(),
  payment_order_id uuid not null references public.payment_orders(id),
  code text not null unique default encode(gen_random_bytes(16),'hex'),
  redeemed_by text references public.accounts(id),
  redeemed_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create index group_seats_order_idx on public.group_seats(payment_order_id);
create table public.invoice_requests (
  id uuid primary key default gen_random_uuid(),
  payment_order_id uuid not null unique references public.payment_orders(id),
  user_id text not null references public.accounts(id),
  company_name text not null,
  company_document text not null,
  activity text not null,
  address text not null,
  contact_email text not null,
  status text not null default 'pending' check(status in ('pending','issued','rejected','cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.certificates (
  id uuid primary key default gen_random_uuid(),
  enrollment_id uuid not null unique references public.enrollments(id),
  code text not null unique default encode(gen_random_bytes(16),'hex'),
  student_name text not null,
  course_title text not null,
  issued_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
-- Durable notifications, independent of selected email provider.
create table public.notification_templates (
  key text primary key,
  name text not null,
  subject text not null,
  body text not null,
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);
create table public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  template_key text not null references public.notification_templates(key),
  recipient text not null,
  variables jsonb not null default '{}'::jsonb,
  dedupe_key text unique,
  status text not null default 'pending' check(status in ('pending','sending','sent','failed','cancelled')),
  attempts integer not null default 0,
  available_at timestamptz not null default now(),
  sent_at timestamptz,
  provider_message_id text,
  last_error text,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);
create index notification_outbox_pending on public.notification_outbox(status,available_at);
create trigger legal_documents_updated before update on public.legal_documents for each row execute function public.set_updated_at();
create trigger coupons_updated before update on public.coupons for each row execute function public.set_updated_at();
create trigger promotions_updated before update on public.promotions for each row execute function public.set_updated_at();
create trigger invoices_updated before update on public.invoice_requests for each row execute function public.set_updated_at();
create trigger notifications_updated before update on public.notification_outbox for each row execute function public.set_updated_at();
create trigger templates_updated before update on public.notification_templates for each row execute function public.set_updated_at();
insert into public.notification_templates(key,name,subject,body) values
('welcome','Bienvenida y registro','Bienvenido/a a VYRCAP','Hola {{name}}, gracias por registrarte. Visita {{site_url}} para acceder a tu cuenta.'),
('verify_email','Confirmación de correo','Confirma tu correo en VYRCAP','Hola {{name}}, confirma tu correo en {{link}}. El enlace vence en 24 horas.'),
('reset_password','Recuperación de contraseña','Restablece tu contraseña','Solicitaste recuperar el acceso. Abre {{link}} dentro de 30 minutos. Si no lo solicitaste, ignora este mensaje.'),
('payment_approved','Confirmación de compra y pago','Pago recibido en VYRCAP','Recibimos tu pago por {{course}}. Revisa el estado de tu compra en {{site_url}}.'),
('enrollment_created','Confirmación de matrícula','Matrícula confirmada','Tu matrícula en {{course}} está activa. Revisa Mi cuenta en {{site_url}}.'),
('moodle_access','Instrucciones Moodle','Acceso a tu curso','Tu curso {{course}} está disponible en {{moodle_url}}. Utiliza el acceso de Moodle; si necesitas ayuda, contacta a VYRCAP.'),
('course_start','Recordatorio de inicio','Tu curso comienza pronto','{{course}} comienza el {{start_date}}. Revisa los horarios y tu cuenta.'),
('activity_reminder','Evaluaciones pendientes','Actividades pendientes','Tienes actividades o evaluaciones pendientes en {{course}}. Consulta Moodle.'),
('course_completed','Finalización del curso','Curso finalizado','Has finalizado {{course}}. Consulta los requisitos de certificación en tu cuenta.'),
('certificate_available','Certificado disponible','Tu certificado está disponible','Consulta la validez de tu certificado de {{course}} en {{certificate_url}}.'),
('access_expiring','Vencimiento del acceso','Tu acceso vence pronto','Tu acceso a {{course}} vence el {{expiry_date}}.'),
('support_received','Confirmación de soporte','Recibimos tu solicitud','Hola {{name}}, recibimos tu solicitud y el equipo de VYRCAP la revisará.')
on conflict(key) do nothing;
insert into public.integration_settings(id,name,provider,status,public_config) values
('paypal','PayPal','paypal','inactive','{}')
on conflict(id) do nothing;
