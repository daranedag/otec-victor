-- DEVELOPMENT ONLY. Never execute on production.
-- These are technical placeholders, not legal text, intended only to exercise the signup/checkout UI.
insert into legal_documents(kind,version,title,body,status,published_at)
select kind,'dev-test-1','PRUEBA TÉCNICA - '||title,
'Documento ficticio para pruebas de software en development. No constituye términos legales ni política real de VYRCAP. No publicar ni aceptar con datos reales.','published',now()
from (values
('terms','Términos de uso'),('privacy','Privacidad'),('purchase_terms','Condiciones de compra'),
('refund_policy','Devoluciones'),('support','Soporte'),('certification','Certificación')
) as t(kind,title)
where not exists(select 1 from legal_documents d where d.kind=t.kind and d.status='published')
on conflict(kind,version) do nothing;
insert into course_schedules(slug,course_id,course_title,start_date,end_date,time_label,modality,note,status,capacity,enrollment_deadline,display_order)
select 'dev-test-edicion',id,title||' (PRUEBA TÉCNICA)',current_date+14,current_date+21,'Horario ficticio','Online en vivo','Solo para pruebas de cotización/cupos en development.','published',5,now()+interval '13 days',100
from courses where slug='inspeccion-tecnica-de-obras'
on conflict(slug) do nothing;
