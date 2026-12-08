-- Identity is unique for student accounts; imported administrative profiles can omit it.
create unique index profiles_document_unique on public.profiles(document_type,lower(document_number)) where document_number is not null;
insert into public.payment_providers(id,name,status,public_config) values('paypal','PayPal','inactive','{"international":true}') on conflict(id) do nothing;
