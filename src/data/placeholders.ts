import type { Course, CourseSchedule, SiteContent, Testimonial } from '../lib/content';

export const placeholderContent: SiteContent = {
  brandName: 'VYRCAP - OTEC',
  logoText: 'VYRCAP',
  eyebrow: 'Capacitación técnica para el sector construcción',
  heroTitle: 'Formación especializada para profesionales y equipos de obra.',
  heroBody:
    'Cursos diseñados para aplicar conocimientos técnicos en terreno, fortalecer competencias laborales y responder a las exigencias reales de la industria.',
  primaryCta: 'Ver cursos',
  secondaryCta: 'Entrar al aula',
  aboutTitle: 'Otec Vyrcap',
  aboutBody:
    'En Otec Vyrcap, creemos que la capacitación especializada es el pilar fundamental para construir proyectos de alta calidad y formar profesionales preparados para los desafíos de la industria moderna.\n\nSomos un organismo técnico de capacitación especializado en la formación técnica para el rubro de la construcción. Nuestro enfoque está diseñado para entregar conocimientos prácticos, actualizados y estrictamente alineados con las exigencias reales del mercado laboral chileno.',
  aboutHighlightTitle: 'Certificaciones y validaciones',
  aboutHighlightBody:
    'Nuestra OTEC cuenta con certificación bajo la norma NCh 2728, lo que garantiza que nuestros procesos de gestión y capacitación cumplen con altos estándares de calidad y mejora continua.\n\nAdemás, nuestro curso PAC (Plan de Aseguramiento de la Calidad) se encuentra validado por la Dirección de Vialidad, otorgando a nuestros alumnos una formación alineada con los requerimientos y exigencias del sector construcción y obras viales en Chile.',
  contactEmail: 'otecvyrcap@gmail.com',
  contactPhone: '+56 9 6131 3352 | +56 9 3576 5576',
  contactAddress: '',
  moodleUrl: 'https://moodle.example.com',
};

export const placeholderCourses: Course[] = [
  {
    id: 'ito',
    slug: 'inspeccion-tecnica-de-obras',
    title: 'Inspección Técnica de Obras (ITO)',
    shortDescription:
      'Supervisión, control y gestión documental para proyectos de construcción.',
    description:
      'El curso de Inspección Técnica de Obras está diseñado para formar profesionales capaces de supervisar, controlar y asegurar la correcta ejecución de proyectos de construcción, resguardando el cumplimiento de planos, especificaciones técnicas, normativa vigente y estándares de calidad.',
    objective:
      'Entregar herramientas prácticas y conocimientos técnicos para desempeñarse como ITO, fortaleciendo la toma de decisiones en terreno y la correcta gestión de contratos de obra.',
    contents: [
      'Rol y responsabilidades del ITO',
      'Interpretación de planos y especificaciones técnicas',
      'Control de calidad en obra',
      'Gestión documental y estados de pago',
      'Normativa vigente y marco legal en Chile',
      'Control de avances físicos y financieros',
      'Manejo de no conformidades',
    ],
    audience:
      'Ingenieros, constructores civiles, técnicos en construcción y profesionales del área que deseen desempeñarse o fortalecer competencias como ITO.',
    modality: 'Clases teórico-prácticas con enfoque en casos reales.',
    priceClp: 180000,
    durationHours: 32,
    moodleCourseUrl: `${placeholderContent.moodleUrl}/course/view.php?id=1`,
  },
  {
    id: 'calidad',
    slug: 'control-de-calidad-en-obra',
    title: 'Control de Calidad en Obra',
    shortDescription:
      'Planificación, trazabilidad y seguimiento de calidad para faenas constructivas.',
    description:
      'Curso orientado a fortalecer criterios de inspección, registro y control de partidas críticas dentro de proyectos de edificación e infraestructura.',
    objective:
      'Aplicar herramientas de control, evidencias y cierre de observaciones para mejorar la entrega de proyectos.',
    contents: [
      'Planes de inspección y ensayo',
      'Protocolos de recepción',
      'No conformidades y acciones correctivas',
      'Trazabilidad documental',
    ],
    audience: 'Profesionales y técnicos vinculados a obra, calidad o supervisión.',
    modality: 'Online con sesiones prácticas y material descargable.',
    priceClp: 120000,
    durationHours: 20,
    moodleCourseUrl: `${placeholderContent.moodleUrl}/course/view.php?id=2`,
  },
];

export const placeholderCourseSchedules: CourseSchedule[] = [
  {
    id: 'ito-junio-2026',
    courseTitle: 'Inspección Técnica de Obras (ITO)',
    startDate: '2026-06-09',
    endDate: '2026-06-30',
    timeLabel: 'Martes y jueves, 19:00 a 21:00 hrs.',
    modality: 'Online en vivo',
    note: 'Cupos limitados.',
  },
  {
    id: 'calidad-julio-2026',
    courseTitle: 'Control de Calidad en Obra',
    startDate: '2026-07-06',
    endDate: '2026-07-24',
    timeLabel: 'Lunes, miércoles y viernes, 19:00 a 21:00 hrs.',
    modality: 'Online en vivo',
  },
  {
    id: 'pac-agosto-2026',
    courseTitle: 'PAC - Plan de Aseguramiento de la Calidad',
    startDate: '2026-08-10',
    endDate: '2026-08-28',
    timeLabel: 'Lunes y miércoles, 19:00 a 21:30 hrs.',
    modality: 'Online en vivo',
    note: 'Curso validado por la Dirección de Vialidad.',
  },
];

export const placeholderTestimonials: Testimonial[] = [
  {
    id: 'camila-rojas',
    quote:
      'El curso me entregó herramientas concretas para ordenar mejor el control de calidad en obra. Se nota que los relatores conocen el trabajo en terreno.',
    name: 'Camila Rojas',
    role: 'Constructora Civil',
    photoUrl: 'https://i.pravatar.cc/160?img=47',
  },
  {
    id: 'felipe-munoz',
    quote:
      'La metodología online fue muy práctica. Pude compatibilizar las clases con mi jornada y aplicar los contenidos desde la primera semana.',
    name: 'Felipe Muñoz',
    role: 'Inspector Técnico de Obras',
    photoUrl: 'https://i.pravatar.cc/160?img=12',
  },
  {
    id: 'daniela-vargas',
    quote:
      'Los ejemplos estaban aterrizados a proyectos reales. Eso hizo que las normas y procedimientos fueran mucho más fáciles de entender.',
    name: 'Daniela Vargas',
    role: 'Encargada de Calidad',
    photoUrl: 'https://i.pravatar.cc/160?img=32',
  },
];

