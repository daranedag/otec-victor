alter table public.payment_orders add column provider_updated_at timestamptz;
create index payment_orders_student_course_idx on public.payment_orders(user_id,course_id,status);
