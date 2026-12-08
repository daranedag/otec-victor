insert into public.site_settings (key, value)
values (
  'public_site',
  '{
    "brandName": "VYRCAP - OTEC",
    "logoText": "VYRCAP",
    "eyebrow": "Capacitación técnica para el sector construcción",
    "heroTitle": "Formación especializada para profesionales y equipos de obra.",
    "heroBody": "Cursos diseñados para aplicar conocimientos técnicos en terreno, fortalecer competencias laborales y responder a las exigencias reales de la industria.",
    "primaryCta": "Ver cursos",
    "secondaryCta": "Entrar al aula",
    "aboutTitle": "Otec Vyrcap",
    "aboutBody": "En Otec Vyrcap, creemos que la capacitación especializada es el pilar fundamental para construir proyectos de alta calidad y formar profesionales preparados para los desafíos de la industria moderna.\n\nSomos un organismo técnico de capacitación especializado en la formación técnica para el rubro de la construcción. Nuestro enfoque está diseñado para entregar conocimientos prácticos, actualizados y estrictamente alineados con las exigencias reales del mercado laboral chileno.",
    "aboutHighlightTitle": "Certificaciones y validaciones",
    "aboutHighlightBody": "Nuestra OTEC cuenta con certificación bajo la norma NCh 2728, lo que garantiza que nuestros procesos de gestión y capacitación cumplen con altos estándares de calidad y mejora continua.\n\nAdemás, nuestro curso PAC (Plan de Aseguramiento de la Calidad) se encuentra validado por la Dirección de Vialidad, otorgando a nuestros alumnos una formación alineada con los requerimientos y exigencias del sector construcción y obras viales en Chile.",
    "contactEmail": "otecvyrcap@gmail.com",
    "contactPhone": "+56 9 6131 3352 | +56 9 3576 5576",
    "contactAddress": "",
    "moodleUrl": "https://moodle.example.com"
  }'::jsonb
)
on conflict (key) do update set value = excluded.value;

insert into public.site_blocks (slug, section, title, eyebrow, body, content, status, display_order)
values
  (
    'home-hero',
    'home',
    'Formación especializada para profesionales y equipos de obra.',
    'Capacitación técnica para el sector construcción',
    'Cursos diseñados para aplicar conocimientos técnicos en terreno, fortalecer competencias laborales y responder a las exigencias reales de la industria.',
    '{"primaryCta": "Ver cursos", "secondaryCta": "Entrar al aula"}'::jsonb,
    'published',
    10
  ),
  (
    'about-main',
    'about',
    'Otec Vyrcap',
    'Sobre nosotros',
    'En Otec Vyrcap, creemos que la capacitación especializada es el pilar fundamental para construir proyectos de alta calidad y formar profesionales preparados para los desafíos de la industria moderna.

Somos un organismo técnico de capacitación especializado en la formación técnica para el rubro de la construcción. Nuestro enfoque está diseñado para entregar conocimientos prácticos, actualizados y estrictamente alineados con las exigencias reales del mercado laboral chileno.

Nuestra OTEC cuenta con certificación bajo la norma NCh 2728, lo que garantiza que nuestros procesos de gestión y capacitación cumplen con altos estándares de calidad y mejora continua.

Además, nuestro curso PAC (Plan de Aseguramiento de la Calidad) se encuentra validado por la Dirección de Vialidad, otorgando a nuestros alumnos una formación alineada con los requerimientos y exigencias del sector construcción y obras viales en Chile.',
    '{"highlightTitle": "Certificaciones y validaciones"}'::jsonb,
    'published',
    20
  ),
  (
    'virtual-classroom',
    'moodle',
    'Aprende con una modalidad online flexible y acompañada',
    'Acceso a Aula Virtual',
    'Nuestros cursos combinan clases en vivo, material de apoyo y actividades prácticas para que puedas avanzar sin dejar de lado tus responsabilidades laborales.',
    '{"embedEnabled": true, "fallbackTarget": "_blank"}'::jsonb,
    'published',
    30
  )
on conflict (slug) do update
set title = excluded.title,
    eyebrow = excluded.eyebrow,
    body = excluded.body,
    content = excluded.content,
    status = excluded.status,
    display_order = excluded.display_order;

insert into public.courses (
  slug,
  title,
  short_description,
  description,
  objective,
  contents,
  audience,
  modality,
  price_clp,
  duration_hours,
  moodle_course_url,
  status,
  display_order
)
values
  (
    'inspeccion-tecnica-de-obras',
    'Inspección Técnica de Obras (ITO)',
    'Supervisión, control y gestión documental para proyectos de construcción.',
    'El curso de Inspección Técnica de Obras está diseñado para formar profesionales capaces de supervisar, controlar y asegurar la correcta ejecución de proyectos de construcción, resguardando el cumplimiento de planos, especificaciones técnicas, normativa vigente y estándares de calidad.',
    'Entregar herramientas prácticas y conocimientos técnicos para desempeñarse como ITO, fortaleciendo la toma de decisiones en terreno y la correcta gestión de contratos de obra.',
    array[
      'Rol y responsabilidades del ITO',
      'Interpretación de planos y especificaciones técnicas',
      'Control de calidad en obra',
      'Gestión documental y estados de pago',
      'Normativa vigente y marco legal en Chile',
      'Control de avances físicos y financieros',
      'Manejo de no conformidades'
    ],
    'Ingenieros, constructores civiles, técnicos en construcción y profesionales del área que deseen desempeñarse o fortalecer competencias como ITO.',
    'Clases teórico-prácticas con enfoque en casos reales.',
    180000,
    32,
    'https://moodle.example.com/course/view.php?id=1',
    'published',
    10
  ),
  (
    'control-de-calidad-en-obra',
    'Control de Calidad en Obra',
    'Planificación, trazabilidad y seguimiento de calidad para faenas constructivas.',
    'Curso orientado a fortalecer criterios de inspección, registro y control de partidas críticas dentro de proyectos de edificación e infraestructura.',
    'Aplicar herramientas de control, evidencias y cierre de observaciones para mejorar la entrega de proyectos.',
    array[
      'Planes de inspección y ensayo',
      'Protocolos de recepción',
      'No conformidades y acciones correctivas',
      'Trazabilidad documental'
    ],
    'Profesionales y técnicos vinculados a obra, calidad o supervisión.',
    'Online con sesiones prácticas y material descargable.',
    120000,
    20,
    'https://moodle.example.com/course/view.php?id=2',
    'published',
    20
  )
on conflict (slug) do update
set title = excluded.title,
    short_description = excluded.short_description,
    description = excluded.description,
    objective = excluded.objective,
    contents = excluded.contents,
    audience = excluded.audience,
    modality = excluded.modality,
    price_clp = excluded.price_clp,
    duration_hours = excluded.duration_hours,
    moodle_course_url = excluded.moodle_course_url,
    status = excluded.status,
    display_order = excluded.display_order;

insert into public.testimonials (
  slug,
  quote,
  author_name,
  author_role,
  photo_url,
  status,
  display_order
)
values
  (
    'camila-rojas',
    'El curso me entregó herramientas concretas para ordenar mejor el control de calidad en obra. Se nota que los relatores conocen el trabajo en terreno.',
    'Camila Rojas',
    'Constructora Civil',
    'https://i.pravatar.cc/160?img=47',
    'published',
    10
  ),
  (
    'felipe-munoz',
    'La metodología online fue muy práctica. Pude compatibilizar las clases con mi jornada y aplicar los contenidos desde la primera semana.',
    'Felipe Muñoz',
    'Inspector Técnico de Obras',
    'https://i.pravatar.cc/160?img=12',
    'published',
    20
  ),
  (
    'daniela-vargas',
    'Los ejemplos estaban aterrizados a proyectos reales. Eso hizo que las normas y procedimientos fueran mucho más fáciles de entender.',
    'Daniela Vargas',
    'Encargada de Calidad',
    'https://i.pravatar.cc/160?img=32',
    'published',
    30
  )
on conflict (slug) do update
set quote = excluded.quote,
    author_name = excluded.author_name,
    author_role = excluded.author_role,
    photo_url = excluded.photo_url,
    status = excluded.status,
    display_order = excluded.display_order;

insert into public.payment_providers (id, name, status, public_config)
values
  ('mercadopago', 'Mercado Pago', 'inactive', '{"currency": "CLP"}'::jsonb),
  ('webpay', 'Webpay Plus', 'inactive', '{"currency": "CLP"}'::jsonb),
  ('bank_transfer', 'Transferencia bancaria', 'inactive', '{"currency": "CLP"}'::jsonb)
on conflict (id) do update
set name = excluded.name,
    status = excluded.status,
    public_config = excluded.public_config;

insert into public.integration_settings (id, name, provider, status, public_config, notes)
values
  (
    'moodle',
    'Aula Virtual',
    'moodle',
    'sandbox',
    '{"baseUrl": "https://moodle.example.com", "embedEnabled": true}'::jsonb,
    'Mantener disponible el acceso al aula para que los alumnos puedan revisar clases, materiales y actividades del curso.'
  ),
  (
    'retool',
    'Administración interna',
    'retool',
    'inactive',
    '{"target": "site_settings,courses,testimonials,site_blocks,contact_messages,payment_orders"}'::jsonb,
    'Espacio de gestión para mantener actualizada la información de cursos, contactos y procesos internos.'
  ),
  (
    'email',
    'Notificaciones email',
    'resend_or_sendgrid',
    'inactive',
    '{"templates": ["contact_received", "payment_approved", "enrollment_created"]}'::jsonb,
    'Integración sugerida para mensajes transaccionales.'
  )
on conflict (id) do update
set name = excluded.name,
    provider = excluded.provider,
    status = excluded.status,
    public_config = excluded.public_config,
    notes = excluded.notes;

insert into public.course_schedules (
  slug,
  course_id,
  course_title,
  start_date,
  end_date,
  time_label,
  modality,
  note,
  status,
  display_order
)
values
  (
    'ito-junio-2026',
    (select id from public.courses where slug = 'inspeccion-tecnica-de-obras'),
    'Inspección Técnica de Obras (ITO)',
    '2026-06-09',
    '2026-06-30',
    'Martes y jueves, 19:00 a 21:00 hrs.',
    'Online en vivo',
    'Cupos limitados.',
    'published',
    10
  ),
  (
    'calidad-julio-2026',
    (select id from public.courses where slug = 'control-de-calidad-en-obra'),
    'Control de Calidad en Obra',
    '2026-07-06',
    '2026-07-24',
    'Lunes, miércoles y viernes, 19:00 a 21:00 hrs.',
    'Online en vivo',
    null,
    'published',
    20
  ),
  (
    'pac-agosto-2026',
    null,
    'PAC - Plan de Aseguramiento de la Calidad',
    '2026-08-10',
    '2026-08-28',
    'Lunes y miércoles, 19:00 a 21:30 hrs.',
    'Online en vivo',
    'Curso validado por la Dirección de Vialidad.',
    'published',
    30
  )
on conflict (slug) do update
set course_id = excluded.course_id,
    course_title = excluded.course_title,
    start_date = excluded.start_date,
    end_date = excluded.end_date,
    time_label = excluded.time_label,
    modality = excluded.modality,
    note = excluded.note,
    status = excluded.status,
    display_order = excluded.display_order;

