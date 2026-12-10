'use client';
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  GraduationCap,
  LogIn,
  Mail,
  Menu,
  MonitorPlay,
  Phone,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { Course, CourseSchedule, HomepageData } from '@/lib/content';
import PurchasePanel,{type LegalDoc} from './PurchasePanel';
import {regions} from '@/lib/student';
import { api, formatClp, type BackendMeEnrollment, type BackendMePaymentOrder, type BackendMeProfile } from '@/lib/api';

type AuthMode = 'login' | 'register';

const navItems = [
  { label: 'Cursos disponibles', href: '#cursos' },
  { label: 'Aula Virtual', href: '#aula' },
  { label: 'Sobre nosotros', href: '#sobre-nosotros' },
  { label: 'Misión y Valor', href: '#mision-valor' },
  { label: 'Testimonios', href: '#testimonios' },
  { label: 'Contacto', href: '#contacto' },
];

const sectionIds = navItems.map((item) => item.href.replace('#', ''));

const weekDays = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const monthFormatter = new Intl.DateTimeFormat('es-CL', {
  month: 'long',
  year: 'numeric',
});

const dayFormatter = new Intl.DateTimeFormat('es-CL', {
  day: 'numeric',
  month: 'long',
});

type CalendarDay = {
  dateKey: string;
  day: number;
  schedules: CourseSchedule[];
};

type CalendarMonth = {
  key: string;
  title: string;
  days: Array<CalendarDay | null>;
  schedules: CourseSchedule[];
};

function parseDate(date: string) {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(year, month - 1, day);
}

function getDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatDateRange(schedule: CourseSchedule) {
  const start = dayFormatter.format(parseDate(schedule.startDate));
  if (!schedule.endDate || schedule.endDate === schedule.startDate) return start;

  return `${start} al ${dayFormatter.format(parseDate(schedule.endDate))}`;
}

function readStringField(record: Record<string, unknown> | null, keys: string[]): string | null {
  if (!record) return null;

  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) return value.trim();
  }

  return null;
}

function buildCalendarMonths(schedules: CourseSchedule[]): CalendarMonth[] {
  const monthMap = new Map<string, CourseSchedule[]>();

  schedules.forEach((schedule) => {
    const date = parseDate(schedule.startDate);
    const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    monthMap.set(monthKey, [...(monthMap.get(monthKey) ?? []), schedule]);
  });

  return Array.from(monthMap.entries())
    .sort(([first], [second]) => first.localeCompare(second))
    .map(([key, monthSchedules]) => {
      const [year, month] = key.split('-').map(Number);
      const firstDay = new Date(year, month - 1, 1);
      const daysInMonth = new Date(year, month, 0).getDate();
      const leadingEmptyDays = (firstDay.getDay() + 6) % 7;
      const schedulesByDate = new Map<string, CourseSchedule[]>();

      monthSchedules.forEach((schedule) => {
        schedulesByDate.set(schedule.startDate, [
          ...(schedulesByDate.get(schedule.startDate) ?? []),
          schedule,
        ]);
      });

      const days: Array<CalendarDay | null> = Array.from({ length: leadingEmptyDays }, () => null);

      for (let day = 1; day <= daysInMonth; day += 1) {
        const dateKey = getDateKey(new Date(year, month - 1, day));
        days.push({
          dateKey,
          day,
          schedules: schedulesByDate.get(dateKey) ?? [],
        });
      }

      while (days.length % 7 !== 0) {
        days.push(null);
      }

      return {
        key,
        title: monthFormatter.format(firstDay),
        days,
        schedules: [...monthSchedules].sort((a, b) => a.startDate.localeCompare(b.startDate)),
      };
    });
}

const specializationAreas = [
  {
    label: 'PAC',
    description: 'Plan de Aseguramiento de la Calidad.',
  },
  {
    label: 'ITO',
    description: 'Inspección Técnica de Obras.',
  },
  {
    label: 'BIM',
    description: 'Modelamiento y metodologías colaborativas.',
  },
  {
    label: 'Gestión de Calidad',
    description: 'Aplicada al rubro.',
  },
  {
    label: 'Normativa y procesos constructivos',
    description: 'Vigentes.',
  },
];

const methodologyItems = [
  'Clases sincrónicas en vivo para resolver dudas en tiempo real.',
  'Contenido asincrónico para avanzar al propio ritmo.',
  'Material técnico descargable y listo para usar en obra.',
  'Ejercicios prácticos y evaluaciones aplicadas a casos reales del sector.',
];

const valueReasons = [
  {
    label: 'Enfoque de Alta Ingeniería',
    description:
      'Programas diseñados con aplicabilidad directa en proyectos de Edificación, Infraestructura Vial, Aeroportuaria y de Puentes.',
  },
  {
    label: 'Experiencia Real en Terreno',
    description:
      'Relatores expertos y activos con conocimiento técnico avanzado en la supervisión y aseguramiento de calidad de obras complejas.',
  },
  {
    label: 'Cursos Actualizados',
    description:
      'Contenidos alineados con el mercado constructivo y las normativas chilenas vigentes.',
  },
  {
    label: 'Modalidad Online Flexible',
    description:
      'Diseñada para profesionales y trabajadores que necesitan compatibilizar estudios y trabajo.',
  },
  {
    label: 'Foco en la Empleabilidad',
    description:
      'Formamos en las competencias más demandadas y mejor pagadas por las empresas del rubro.',
  },
  {
    label: 'Certificación Digital',
    description: 'Validación inmediata de las competencias adquiridas.',
  },
];

function App({ initialData }: { initialData: HomepageData }) {
  const { content, courses, testimonials, schedules: courseSchedules, demo, embedMoodle, classroom } = initialData;
  const [testimonialStart, setTestimonialStart] = useState(0);
  const [testimonialsPerPage, setTestimonialsPerPage] = useState(3);
  const [catalogFilter,setCatalogFilter]=useState<'all'|'available'|'upcoming'>('all');
  const isAvailable=(course:Course)=>course.deliveryMode==='asynchronous'||courseSchedules.some(s=>s.courseId===course.id&&s.enrollmentOpen&&(s.availableSeats==null||s.availableSeats>0));
  const [activeCourse, setActiveCourse] = useState<Course | null>(courses[0] ?? null);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonthIndex, setCalendarMonthIndex] = useState(0);
  const [activeSection, setActiveSection] = useState(sectionIds[0]);
  const [pillStyle, setPillStyle] = useState({ left: 0, width: 0, opacity: 0 });
  const [menuOpen, setMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authStatus, setAuthStatus] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [checkoutLoginPending,setCheckoutLoginPending]=useState(false);
  const [legalDocs,setLegalDocs]=useState<LegalDoc[]>([]);
  const [registrationAccepted,setRegistrationAccepted]=useState<string[]>([]);
  const [groupSeats,setGroupSeats]=useState<Array<{code:string;course_title:string;redeemed_at:string|null;revoked_at:string|null}>>([]);
  const [certificates,setCertificates]=useState<Array<{code:string;course_title:string;issued_at:string;revoked_at:string|null}>>([]);
  const [paymentStatus, setPaymentStatus] = useState('');
  const [contactBusy, setContactBusy] = useState(false);
  const [accountStatus, setAccountStatus] = useState('');
  const [meProfile, setMeProfile] = useState<BackendMeProfile | null>(null);
  const [meEnrollments, setMeEnrollments] = useState<BackendMeEnrollment[]>([]);
  const [mePaymentOrders, setMePaymentOrders] = useState<BackendMePaymentOrder[]>([]);
  const [contactStatus, setContactStatus] = useState('');
  const navRef = useRef<HTMLElement | null>(null);
  const navLinkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});

  useEffect(() => {
    setTestimonialStart(0);
  }, [testimonials.length]);

  useEffect(() => {
    const mediaQuery = window.matchMedia('(max-width: 900px)');

    function syncTestimonialsPerPage() {
      setTestimonialsPerPage(mediaQuery.matches ? 1 : 3);
    }

    syncTestimonialsPerPage();
    mediaQuery.addEventListener('change', syncTestimonialsPerPage);

    return () => mediaQuery.removeEventListener('change', syncTestimonialsPerPage);
  }, []);

  useEffect(() => {
    setTestimonialStart(0);
  }, [testimonialsPerPage]);

  const selectedCourse = activeCourse;

  useEffect(() => {
    setPaymentOpen(false);
  }, [selectedCourse?.id]);

  const visibleTestimonials = useMemo(() => {
    if (testimonials.length <= testimonialsPerPage) return testimonials;

    return Array.from({ length: testimonialsPerPage }, (_, index) => {
      const testimonialIndex = (testimonialStart + index) % testimonials.length;
      return testimonials[testimonialIndex];
    });
  }, [testimonials, testimonialStart, testimonialsPerPage]);

  const hasTestimonialSlider = testimonials.length > testimonialsPerPage;
  const calendarMonths = useMemo(
    () => buildCalendarMonths(courseSchedules),
    [courseSchedules],
  );
  const activeCalendarMonth = calendarMonths[calendarMonthIndex];

  function moveTestimonials(direction: 1 | -1) {
    if (!hasTestimonialSlider) return;

    setTestimonialStart((current) => {
      const next = current + direction * testimonialsPerPage;
      return (next + testimonials.length) % testimonials.length;
    });
  }

  function moveCalendarMonth(direction: 1 | -1) {
    setCalendarMonthIndex((current) => {
      const lastMonthIndex = Math.max(calendarMonths.length - 1, 0);
      return Math.min(Math.max(current + direction, 0), lastMonthIndex);
    });
  }

  useEffect(() => {
    if (calendarOpen) setCalendarMonthIndex(0);
  }, [calendarOpen]);

  useEffect(() => {
    setCalendarMonthIndex((current) => Math.min(current, Math.max(calendarMonths.length - 1, 0)));
  }, [calendarMonths.length]);

  useEffect(() => {
    if (!content) return;

    const sections = sectionIds
      .map((id) => document.getElementById(id))
      .filter((section): section is HTMLElement => section !== null);

    function syncActiveSection() {
      // Marker below the fixed header for stable "current section" detection.
      const marker = window.scrollY + 160;
      let current = sectionIds[0];

      sections.forEach((section) => {
        if (marker >= section.offsetTop) {
          current = section.id;
        }
      });

      setActiveSection((prev) => (prev === current ? prev : current));
    }

    syncActiveSection();
    window.addEventListener('scroll', syncActiveSection, { passive: true });
    window.addEventListener('resize', syncActiveSection);
    return () => {
      window.removeEventListener('scroll', syncActiveSection);
      window.removeEventListener('resize', syncActiveSection);
    };
  }, [content]);

  useLayoutEffect(() => {
    function updatePill() {
      const activeHref = `#${activeSection}`;
      const navElement = navRef.current;
      const activeLink = navLinkRefs.current[activeHref];

      if (!navElement || !activeLink) {
        const firstLink = navLinkRefs.current[navItems[0].href];
        if (!navElement || !firstLink) {
          setPillStyle((prev) => ({ ...prev, opacity: 0 }));
          return;
        }
        setPillStyle({
          left: firstLink.offsetLeft,
          width: firstLink.offsetWidth,
          opacity: 1,
        });
        return;
      }

      setPillStyle({
        left: activeLink.offsetLeft,
        width: activeLink.offsetWidth,
        opacity: 1,
      });
    }

    updatePill();
    const frame = window.requestAnimationFrame(updatePill);
    window.addEventListener('resize', updatePill);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener('resize', updatePill);
    };
  }, [activeSection, menuOpen, content]);

  const moodleUrl = useMemo(() => {
    if (!content) return '';
    const base = selectedCourse?.moodleCourseUrl || content.moodleUrl;
    return base;
  }, [selectedCourse, content]);

  async function loadAuthenticatedData() {
    api<typeof groupSeats>('/api/me/group-seats').then(setGroupSeats).catch(()=>{});
    api<typeof certificates>('/api/me/certificates').then(setCertificates).catch(()=>{});
    setAccountStatus('Cargando datos de tu cuenta...');

    const [profileResult, enrollmentsResult, paymentOrdersResult] = await Promise.allSettled([
      api<BackendMeProfile>('/api/me/profile'),
      api<BackendMeEnrollment[]>('/api/me/enrollments'),
      api<BackendMePaymentOrder[]>('/api/me/payment-orders'),
    ]);

    if (profileResult.status === 'fulfilled') {
      setMeProfile(profileResult.value);
    } else {
      setMeProfile(null);
    }

    if (enrollmentsResult.status === 'fulfilled') {
      setMeEnrollments(enrollmentsResult.value);
    } else {
      setMeEnrollments([]);
    }

    if (paymentOrdersResult.status === 'fulfilled') {
      setMePaymentOrders(paymentOrdersResult.value);
    } else {
      setMePaymentOrders([]);
    }

    const firstError = [profileResult, enrollmentsResult, paymentOrdersResult].find(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );

    if (firstError) {
      setAccountStatus(
        firstError.reason instanceof Error
          ? firstError.reason.message
          : 'No fue posible cargar todos los datos de cuenta.',
      );
      return;
    }

    setAccountStatus('Datos de cuenta actualizados.');
  }

  useEffect(() => {
    api<{user: unknown}>('/api/auth/session').then(({user}) => { if(user) void loadAuthenticatedData(); }).catch(()=>{});
    const parameters=new URLSearchParams(window.location.search);
    if(parameters.get('login'))setAuthOpen(true);
    const outcome = parameters.get('payment');
    if (outcome) { setPaymentStatus(outcome==='failure' ? 'No se completó el pago. Puedes intentarlo nuevamente.' : 'Estamos verificando tu pago con Mercado Pago. Consulta su estado en Mi cuenta.'); setAuthOpen(true); }
  }, []);
  useEffect(()=>{if(authOpen&&authMode==='register'&&!demo)api<LegalDoc[]>('/api/legal').then(d=>setLegalDocs(d.filter(x=>['terms','privacy'].includes(x.kind)))).catch(()=>{});},[authMode,authOpen,demo]);
  async function handleAuthSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();const values=Object.fromEntries(new FormData(event.currentTarget));setAuthBusy(true);setAuthStatus('Procesando...');
    try {
      await api('/api/auth/'+(authMode==='login'?'login':'signup'),{method:'POST',body:JSON.stringify({email:authEmail,password:authPassword,...(authMode==='register'?{...values,legalAcceptanceIds:registrationAccepted}:{})})});
      setAuthPassword('');setAuthStatus(authMode==='login'?'Sesión iniciada.':'Cuenta creada. Confirma tu correo para comprar cursos.');await loadAuthenticatedData();if(checkoutLoginPending&&authMode==='login'){setAuthOpen(false);setCheckoutLoginPending(false);setPaymentOpen(true);}
    }catch(error){setAuthStatus(error instanceof Error?error.message:'Ocurrió un error.');}finally{setAuthBusy(false);}
  }
  async function logout() {
    setAuthBusy(true);
    try{await api('/api/auth/logout',{method:'POST'});setMeProfile(null);setMeEnrollments([]);setMePaymentOrders([]);setGroupSeats([]);setCertificates([]);setAuthStatus('Sesión cerrada.');setAccountStatus('');}
    catch(error){setAuthStatus((error as Error).message);}finally{setAuthBusy(false);}
  }
  async function saveProfile(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();const form = new FormData(event.currentTarget);
    try {const name=String(form.get('fullName')??'').trim();const profile=await api<BackendMeProfile>('/api/me/profile',{method:'PUT',body:JSON.stringify({...(name?{fullName:name}:{}),phone:String(form.get('phone')??''),occupation:String(form.get('occupation')??''),region:String(form.get('region')??''),commune:String(form.get('commune')??'')})});
      setMeProfile(profile);setAccountStatus('Perfil actualizado.');}catch(error){setAccountStatus((error as Error).message);}
  }
  async function changeOwnPassword(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target=event.currentTarget;
    try {
      await api('/api/me/password',{method:'PUT',body:JSON.stringify(Object.fromEntries(new FormData(target)))});
      target.reset();setAccountStatus('Contraseña actualizada. Se cerraron las otras sesiones.');
    }catch(error){setAccountStatus((error as Error).message);}
  }
  async function requestEmailAction(purpose:'recover'|'resend-verification') {
    const email=purpose==='recover'?authEmail:String(meProfile?.email??'');
    if(!email){setAuthStatus('Ingresa tu correo electrónico.');return;}
    try{await api('/api/auth/'+purpose,{method:'POST',body:JSON.stringify({email})});setAuthStatus('Si el correo está registrado, recibirás instrucciones cuando el servicio de correo esté habilitado.');}
    catch(e){setAuthStatus((e as Error).message);}
  }
  async function refreshProgress(){
    try{const r=await api<{status:string;synced?:number}>('/api/me/progress',{method:'POST'});await loadAuthenticatedData();setAccountStatus(r.status==='disabled'?'La sincronización con Moodle aún no está habilitada.':'Progreso actualizado: '+(r.synced??0)+' cursos.');}catch(e){setAccountStatus((e as Error).message);}
  }
  async function redeemGroupSeat(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();const form=event.currentTarget;
    try{await api('/api/me/redeem-seat',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(form)))});form.reset();await loadAuthenticatedData();setAccountStatus('Cupo canjeado.');}catch(e){setAccountStatus((e as Error).message);}
  }
  async function handleContactSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();const target=event.currentTarget;const form=new FormData(target);setContactBusy(true);setContactStatus('Enviando...');
    try{await api('/api/contact',{method:'POST',body:JSON.stringify(Object.fromEntries(form))});target.reset();setContactStatus('Mensaje recibido. Gracias por contactarnos.');}
    catch(error){setContactStatus((error as Error).message);}finally{setContactBusy(false);}
  }
  if (!content) {
    return <main className="loading">Cargando plataforma...</main>;
  }

  return (
    <>
      <header className="site-header">
        <a className="brand" href="#inicio" aria-label={content.brandName}>
          <img
            className="brand-logo"
            src={`/assets/VYRCAP_logo.png`}
            alt="Logo VYRCAP OTEC"
          />
          <span className="brand-name">VYRCAP - OTEC</span>
        </a>

        <button
          className="icon-button menu-button"
          type="button"
          aria-label="Abrir navegación"
          onClick={() => setMenuOpen((value) => !value)}
        >
          {menuOpen ? <X size={20} /> : <Menu size={20} />}
        </button>

        <nav className={menuOpen ? 'nav nav-open' : 'nav'} ref={navRef}>
          <span
            className="nav-pill"
            aria-hidden="true"
            style={{
              transform: `translateX(${pillStyle.left}px)`,
              width: `${pillStyle.width}px`,
              opacity: pillStyle.opacity,
            }}
          />
          {navItems.map((item) => (
            <Fragment key={item.href}>
              <a
                className={activeSection === item.href.replace('#', '') ? 'nav-link is-active' : 'nav-link'}
                href={item.href}
                onClick={() => {
                  setActiveSection(item.href.replace('#', ''));
                  setMenuOpen(false);
                }}
                ref={(element) => {
                  navLinkRefs.current[item.href] = element;
                }}
              >
                {item.label}
              </a>
              {item.href === '#cursos' && (
                <button
                  className="nav-link nav-button"
                  type="button"
                  onClick={() => {
                    setCalendarOpen(true);
                    setMenuOpen(false);
                  }}
                >
                  Calendario de Cursos
                </button>
              )}
            </Fragment>
          ))}
          <button className="ghost-button auth-button" type="button" onClick={() => setAuthOpen(true)}>
            <LogIn size={18} />
            {meProfile ? "Mi cuenta" : "Iniciar sesión"}
          </button>
        </nav>
      </header>

      <main id="inicio">{demo && <p className="demo-notice">Modo demostración: contenido de ejemplo. Las operaciones reales requieren Neon.</p>}
        <section className="hero">
          <img src={`/assets/hero-training.png`} alt="" />
          <div className="hero-overlay" />
          <div className="hero-content">
            <p>{content.eyebrow}</p>
            <h1>{content.heroTitle}</h1>
            <span>{content.heroBody}</span>
            <div className="hero-actions">
              <a className="primary-button" href="#cursos">
                {content.primaryCta}
                <ArrowRight size={18} />
              </a>
              <a className="secondary-button" href="#aula">
                {content.secondaryCta}
                <MonitorPlay size={18} />
              </a>
            </div>
          </div>
        </section>

        <section className="metrics" aria-label="Resumen">
          <div>
            <strong>{courses.length}</strong>
            <span>Cursos disponibles</span>
          </div>
          <div>
            <strong>Online</strong>
            <span>Clases flexibles para todo Chile</span>
          </div>
          <div>
            <strong>OTEC</strong>
            <span>Formación certificada</span>
          </div>
        </section>

        <section className="brand-banner-section" aria-label="Identidad institucional">
          <div className="brand-banner-shell">
            <img
              src={`/assets/Proyecto nuevo.png`}
              alt="Banner institucional VYRCAP OTEC"
              loading="lazy"
            />
          </div>
        </section>

        <section className="section" id="cursos">
          <div className="section-heading">
            <p>Cursos disponibles</p>
            <h2>Programas orientados a la construcción y obras viales</h2>
          </div>

          <div className="catalog-filters" aria-label="Filtrar catálogo">
            {(['all','available','upcoming'] as const).map(f=><button type="button" className={catalogFilter===f?'primary-button compact':'ghost-button'} key={f} onClick={()=>setCatalogFilter(f)}>{f==='all'?'Todos':f==='available'?'Inscripción disponible':'Próximos cursos'}</button>)}
          </div>
          <div className="course-grid">
            {courses.filter(course=>catalogFilter==="all"||(catalogFilter==="available"?isAvailable(course):!isAvailable(course))).map((course) => (
              <article
                className={activeCourse?.id === course.id ? 'course-card active' : 'course-card'}
                key={course.id}
              >
                <div className="course-topline">
                  <span>{course.durationHours} horas</span>
                  <span>{course.deliveryMode==="asynchronous"?"Asincrónico":course.deliveryMode==="mixed"?"Mixto":"Sincrónico"}</span>
                </div>
                <h3>{course.title}</h3>
                <p>{course.shortDescription}</p>{course.deliveryMode!=="asynchronous"&&<small>{courseSchedules.some(s=>s.courseId===course.id&&s.enrollmentOpen)?"Próxima edición disponible":"Próximamente · consultar fechas"}</small>}
                <div className="course-actions">
                  <button type="button" onClick={() => setActiveCourse(course)}>
                    <BookOpen size={17} />
                    Ver detalle
                  </button>
                </div>
              </article>
            ))}
          </div>

          {selectedCourse && (
            <article className="course-detail">
              <div>
                <p className="detail-label">Curso seleccionado</p>
                <h3>{selectedCourse.title}</h3>
                <p>{selectedCourse.description}</p>
                <h4>Objetivo</h4>
                <p>{selectedCourse.objective}</p>
              </div>
              <div className="detail-list">
                <h4>Contenidos principales</h4>
                {selectedCourse.contents.map((item) => (
                  <span key={item}>
                    <Check size={16} />
                    {item}
                  </span>
                ))}
                <h4>Dirigido a</h4>
                <p>{selectedCourse.audience}</p>
                <h4>Modalidad</h4>
                <p>{selectedCourse.modality}</p>
              </div>
              <div className="payment-disclosure">
                <button
                  aria-controls={`payment-panel-${selectedCourse.slug}`}
                  aria-expanded={paymentOpen}
                  className="payment-toggle"
                  type="button"
                  onClick={() => setPaymentOpen((open) => !open)}
                >
                  <span>
                    <CreditCard size={20} />
                    <span>
                      <strong>Precio y pago</strong>
                      <small>Ver valor del curso y opción de pago</small>
                    </span>
                  </span>
                  <ChevronDown className={paymentOpen ? 'payment-chevron open' : 'payment-chevron'} size={20} />
                </button>

                <div
                  className="payment-panel"
                  hidden={!paymentOpen}
                  id={`payment-panel-${selectedCourse.slug}`}
                >
                  <PurchasePanel key={selectedCourse.id} course={selectedCourse} schedules={courseSchedules} demo={demo} profile={meProfile} onAuth={()=>{setCheckoutLoginPending(true);setAuthOpen(true);setAuthStatus('Crea tu cuenta o inicia sesión para continuar con este curso.');}} />
                </div>
                {paymentStatus && <p className="form-status">{paymentStatus}</p>}
              </div>
            </article>
          )}
        </section>

        <section className="section split-section" id="aula">
          <div>
            <p className="section-kicker">{classroom.eyebrow}</p>
            <h2>{classroom.title}</h2>
            <p>{classroom.body}</p>
            <div className="integration-list">
              <span>
                <GraduationCap size={18} />
                Clases orientadas a casos reales de obra
              </span>
              <span>
                <ShieldCheck size={18} />
                Material técnico aplicable al trabajo diario
              </span>
              <span>
                <LogIn size={18} />
                Acompañamiento durante el proceso formativo
              </span>
            </div>
            {moodleUrl ? <a className="primary-button compact" href={moodleUrl} target="_blank" rel="noreferrer">
              Abrir aula
              <ArrowRight size={18} />
            </a> : <p>Aula virtual no configurada.</p>}
          </div>
          <div className="moodle-frame">
            {embedMoodle && moodleUrl ? <iframe src={moodleUrl} title="Aula virtual Moodle" loading="lazy" referrerPolicy="strict-origin-when-cross-origin" /> : <img
              src={`/assets/moodle-preview.png`}
              alt="Vista previa de aula virtual"
              loading="lazy"
            />}
          </div>
        </section>

        <section className="section about-section" id="sobre-nosotros">
          <div className="about-layout">
            <div className="about-intro">
              <div className="section-heading">
                <p>Sobre nosotros</p>
                <h2>{content.aboutTitle}</h2>
              </div>
              {content.aboutBody.split(/\n{2,}/).map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              <div className="about-highlight">
                <ShieldCheck size={24} />
                <div>
                  <h3>{content.aboutHighlightTitle}</h3>
                  {content.aboutHighlightBody.split(/\n{2,}/).map((paragraph) => (
                    <p key={paragraph}>{paragraph}</p>
                  ))}
                </div>
              </div>
            </div>
            <div className="about-details">
              <div className="about-specialization">
                <h3>Nuestras Áreas de Especialización</h3>
                <p>
                  Contamos con experiencia directa en proyectos de gran envergadura, supervisión
                  técnica y aseguramiento de calidad, lo que nos permite ofrecer programas de
                  estudio basados en casos reales y metodologías aplicadas directamente en terreno.
                  Preparamos a tu equipo en áreas críticas como:
                </p>
                <ul>
                  {specializationAreas.map((area) => (
                    <li key={area.label}>
                      <Check size={18} />
                      <span>
                        <strong>{area.label}:</strong> {area.description}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="about-specialization">
                <h3>Nuestro Equipo y Relatores: Experiencia Real en Terreno</h3>
                <p>
                  La columna vertebral de VYRCAP es nuestro cuerpo técnico. Nos diferenciamos
                  porque nuestros fundadores y relatores no son solo teóricos; somos profesionales
                  activos en la industria de la construcción, con vasta experiencia demostrable en
                  la supervisión de obras de gran envergadura, gestión de contratos y aseguramiento
                  de la calidad en terreno.
                </p>
                <p>
                  Esta experiencia directa nos permite hablar el mismo idioma que nuestros alumnos,
                  transformando normativas complejas y manuales técnicos en herramientas prácticas y
                  aplicables desde el primer día en la obra. Creemos en una enseñanza liderada por
                  profesionales que viven el día a día del rubro y conocen de primera fuente las
                  exigencias reales del mercado.
                </p>
              </div>
              <div className="about-specialization">
                <h3>Nuestra Metodología: Flexible y Conectada</h3>
                <p>
                  Combinamos lo mejor de la tecnología con el aprendizaje práctico mediante una
                  plataforma digital moderna y accesible desde cualquier lugar de Chile:
                </p>
                <ul>
                  {methodologyItems.map((item) => (
                    <li key={item}>
                      <Check size={18} />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        <section className="section mission-section" id="mision-valor">
          <div className="section-heading">
            <p>Misión y Valor</p>
            <h2>Misión &amp; Visión</h2>
          </div>
          <div className="mission-grid">
            <article>
              <h3>Misión</h3>
              <p>
                Potenciar las competencias técnicas de trabajadores, técnicos y profesionales de
                la construcción mediante una formación práctica, flexible y orientada a las
                necesidades reales de la industria actual.
              </p>
            </article>
            <article>
              <h3>Visión</h3>
              <p>
                Ser la OTEC referente y aliada estratégica del sector construcción en Chile,
                reconocida por la calidad de nuestros programas, la innovación educativa y el
                impacto directo en la productividad de nuestros alumnos.
              </p>
            </article>
          </div>
          <div className="value-reasons">
            <h3>¿Por qué elegir VYRCAP?</h3>
            <ul>
              {valueReasons.map((reason) => (
                <li key={reason.label}>
                  <Check size={18} />
                  <span>
                    <strong>{reason.label}:</strong> {reason.description}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="section testimonials-section" id="testimonios">
          <div className="section-heading">
            <p>Testimonios</p>
            <h2>Lo que dicen nuestros alumnos</h2>
          </div>
          <div className="testimonial-grid">
            {visibleTestimonials.map((testimonial) => (
              <article className="testimonial-card" key={testimonial.id}>
                <span className="testimonial-quote" aria-hidden="true">
                  &ldquo;
                </span>
                <p>{testimonial.quote}</p>
                <div className="testimonial-author">
                  <img src={testimonial.photoUrl} alt={`Foto de ${testimonial.name}`} loading="lazy" />
                  <div>
                    <strong>{testimonial.name}</strong>
                    <span>{testimonial.role}</span>
                  </div>
                </div>
              </article>
            ))}
          </div>
          {hasTestimonialSlider && (
            <div className="testimonial-controls" aria-label="Controles de testimonios">
              <button
                className="icon-button"
                type="button"
                aria-label="Ver testimonios anteriores"
                onClick={() => moveTestimonials(-1)}
              >
                <ChevronLeft size={20} />
              </button>
              <button
                className="icon-button"
                type="button"
                aria-label="Ver siguientes testimonios"
                onClick={() => moveTestimonials(1)}
              >
                <ChevronRight size={20} />
              </button>
            </div>
          )}
        </section>

        <section className="section contact-section" id="contacto">
          <div>
            <p className="section-kicker">Contacto</p>
            <h2>Conversemos sobre el próximo curso</h2>
            <address>
              <a href={`mailto:${content.contactEmail}`}>
                <Mail size={18} />
                {content.contactEmail}
              </a>
              {content.contactPhone.split('|').map(phone=>phone.trim()).filter(Boolean).map(phone=><a key={phone} href={'tel:'+phone.replace(/[^+0-9]/g,'')}><Phone size={18} />{phone}</a>)}
              {content.contactAddress && <span>{content.contactAddress}</span>}
            </address>
          </div>
          <form className="contact-form" onSubmit={handleContactSubmit}>
            <label>
              Nombre
              <input name="name" autoComplete="name" required />
            </label>
            <label>
              Correo electrónico
              <input name="email" type="email" autoComplete="email" required />
            </label>
            <label>
              Teléfono (opcional)
              <input name="phone" type="tel" autoComplete="tel" maxLength={40}/>
            </label>
            <label>
              Mensaje
              <textarea name="message" rows={5} minLength={10} maxLength={5000} required />
            </label>
            <button className="primary-button compact" type="submit" disabled={contactBusy}>
              {contactBusy?"Enviando...":"Enviar"}
              <ArrowRight size={18} />
            </button>
            {contactStatus && <p className="form-status">{contactStatus}</p>}
          </form>
        </section>
      </main>

      <footer><nav className="legal-footer"><a href="/legal/terms">Términos de uso</a><a href="/legal/privacy">Privacidad</a><a href="/legal/purchase_terms">Compras</a><a href="/legal/refund_policy">Devoluciones</a><a href="/legal/support">Soporte</a><a href="/legal/certification">Certificación</a><a href="/certificados">Validar certificado</a></nav>
        <span>© 2026 OTEC VyRCap. Todos los derechos reservados.</span>
      </footer>

      {calendarOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setCalendarOpen(false)}>
          <section
            className="calendar-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="calendar-title"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="icon-button close-button"
              type="button"
              aria-label="Cerrar calendario"
              onClick={() => setCalendarOpen(false)}
            >
              <X size={20} />
            </button>

            <div className="calendar-modal-header">
              <p className="section-kicker">Calendario de Cursos</p>
              <h2 id="calendar-title">Próximas fechas de dictación</h2>
              <span>
                Revisa las fechas programadas para los cursos disponibles. Este calendario es
                informativo y se actualiza según la planificación académica.
              </span>
            </div>

            {activeCalendarMonth ? (
              <div className="calendar-carousel">
                <div className="calendar-carousel-controls" aria-label="Controles del calendario">
                  <button
                    type="button"
                    onClick={() => moveCalendarMonth(-1)}
                    disabled={calendarMonthIndex === 0}
                  >
                    <ChevronLeft size={18} />
                    Mes anterior
                  </button>
                  <span>
                    {calendarMonthIndex + 1} de {calendarMonths.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => moveCalendarMonth(1)}
                    disabled={calendarMonthIndex >= calendarMonths.length - 1}
                  >
                    Mes siguiente
                    <ChevronRight size={18} />
                  </button>
                </div>

                <article className="calendar-month" key={activeCalendarMonth.key}>
                  <div className="calendar-month-header">
                    <CalendarDays size={22} />
                    <h3>{activeCalendarMonth.title}</h3>
                  </div>

                  <div
                    className="calendar-grid"
                    aria-label={`Calendario de ${activeCalendarMonth.title}`}
                  >
                    {weekDays.map((day) => (
                      <span className="calendar-weekday" key={day}>
                        {day}
                      </span>
                    ))}
                    {activeCalendarMonth.days.map((day, index) =>
                      day ? (
                        <div
                          className={day.schedules.length ? 'calendar-day has-course' : 'calendar-day'}
                          key={day.dateKey}
                        >
                          <span>{day.day}</span>
                          {day.schedules.length > 0 && <strong>{day.schedules.length}</strong>}
                        </div>
                      ) : (
                        <div
                          className="calendar-day empty"
                          key={`empty-${activeCalendarMonth.key}-${index}`}
                        />
                      ),
                    )}
                  </div>

                  <div className="calendar-events">
                    {activeCalendarMonth.schedules.map((schedule) => (
                      <div className="calendar-event" key={schedule.id}>
                        <span>{formatDateRange(schedule)}</span>
                        <strong>{schedule.courseTitle}</strong>
                        <small>
                          {schedule.modality}
                          {schedule.timeLabel ? ` · ${schedule.timeLabel}` : ''}
                        </small>
                        {schedule.note && <p>{schedule.note}</p>}
                      </div>
                    ))}
                  </div>
                </article>
              </div>
            ) : (
              <p className="calendar-empty">
                Pronto publicaremos nuevas fechas de dictación.
              </p>
            )}
          </section>
        </div>
      )}

      {authOpen && (
        <div className="modal-backdrop" role="presentation" onClick={() => setAuthOpen(false)}>
          <section className="auth-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
            <button
              className="icon-button close-button"
              type="button"
              aria-label="Cerrar"
              onClick={() => setAuthOpen(false)}
            >
              <X size={20} />
            </button>
            <h2>{meProfile ? 'Mi cuenta' : authMode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}</h2>
            {!meProfile && <><form onSubmit={handleAuthSubmit}>
              {authMode==='register'&&<>
                <div className="purchase-grid"><label>Nombres<input name="firstNames" autoComplete="given-name" required minLength={2} maxLength={100}/></label><label>Apellidos<input name="lastNames" autoComplete="family-name" required minLength={2} maxLength={100}/></label></div>
                <div className="purchase-grid"><label>Documento<select name="documentType" defaultValue="rut"><option value="rut">RUT chileno</option><option value="passport">Pasaporte</option><option value="other">Otro documento</option></select></label><label>Número de identificación<input name="documentNumber" required minLength={3} maxLength={40}/></label></div>
                <label>Teléfono<input type="tel" name="phone" autoComplete="tel" required minLength={7} maxLength={40}/></label>
                <label>Profesión u ocupación (opcional)<input name="occupation" autoComplete="organization-title" maxLength={120}/></label>
                <div className="purchase-grid"><label>Región<select name="region" required defaultValue=""><option value="">Seleccionar</option>{regions.map(r=><option key={r}>{r}</option>)}</select></label><label>Comuna o localidad<input name="commune" required minLength={2} maxLength={80}/></label></div>
                {legalDocs.map(doc=><label className="check-line" key={doc.id}><input type="checkbox" checked={registrationAccepted.includes(doc.id)} onChange={e=>setRegistrationAccepted(v=>e.target.checked?[...v,doc.id]:v.filter(id=>id!==doc.id))}/><span>Acepto <a href={'/legal/'+doc.kind} target="_blank" rel="noreferrer">{doc.title} (v{doc.version})</a></span></label>)}
                {legalDocs.length!==2&&<p className="form-status">El registro estará habilitado cuando estén publicados los documentos legales de VYRCAP.</p>}
              </>}
              <label>
                Correo electrónico
                <input
                  type="email"
                  autoComplete="email"
                  value={authEmail}
                  onChange={(event) => setAuthEmail(event.target.value)}
                  required
                />
              </label>
              <label>
                Contraseña
                <input
                  type="password"
                  autoComplete={authMode === 'login' ? 'current-password' : 'new-password'}
                  value={authPassword}
                  onChange={(event) => setAuthPassword(event.target.value)}
                  required minLength={8} maxLength={128}
                />
              </label>
              <button className="primary-button compact" type="submit" disabled={authBusy || demo || (authMode==='register'&&(legalDocs.length!==2||registrationAccepted.length!==2))}>
                <LogIn size={18} />
                Continuar
              </button>
            </form>
            <button
              className="text-button"
              type="button"
              onClick={() => setAuthMode((mode) => (mode === 'login' ? 'register' : 'login'))}
            >
              {authMode === 'login' ? 'Necesito crear una cuenta' : 'Ya tengo cuenta'}
            </button>{authMode==='login'&&<button type="button" className="text-button" onClick={()=>void requestEmailAction('recover')}>Recuperar contraseña</button>}</>}
            {authStatus && <p className="form-status">{authStatus}</p>}{paymentStatus && <p className="form-status">{paymentStatus}</p>}
            {(accountStatus || meProfile || meEnrollments.length > 0 || mePaymentOrders.length > 0) && (
              <div className="account-summary">
                <h3>Mi cuenta</h3>
                {(readStringField(meProfile, ['full_name', 'displayName', 'name']) ||
                  readStringField(meProfile, ['email'])) && (
                  <p>
                    {readStringField(meProfile, ['full_name', 'displayName', 'name']) ??
                      readStringField(meProfile, ['email'])}
                  </p>
                )}
                <div className="account-metrics">
                  <span>Inscripciones: {meEnrollments.length}</span>
                  <span>Órdenes de pago: {mePaymentOrders.length}</span>
                </div>
                {meProfile && <>
                  {!meProfile.email_verified_at&&meProfile.role!=='admin'&&<p className="form-status">Correo pendiente de confirmación. <button className="text-button" onClick={()=>void requestEmailAction('resend-verification')}>Reenviar enlace</button></p>}
                  <form className="profile-form" onSubmit={saveProfile}>
                    <label>Nombre<input name="fullName" defaultValue={readStringField(meProfile,['full_name'])??''} /></label>
                    <label>Documento de identidad<input readOnly value={readStringField(meProfile,['document_number','rut'])??'No registrado'} /></label>
                    <label>Teléfono<input name="phone" defaultValue={readStringField(meProfile,['phone'])??''} /></label>
                    <label>Profesión u ocupación<input name="occupation" defaultValue={readStringField(meProfile,['occupation'])??''}/></label>
                    <div className="purchase-grid"><label>Región<select name="region" defaultValue={readStringField(meProfile,['region'])??''}><option value="">Seleccionar</option>{regions.map(r=><option key={r}>{r}</option>)}</select></label><label>Comuna<input name="commune" defaultValue={readStringField(meProfile,['commune'])??''}/></label></div>
                    <button className="primary-button compact" type="submit">Guardar perfil</button>
                  </form>
                  <details>
                    <summary>Cambiar contraseña</summary>
                    <form className="profile-form" onSubmit={changeOwnPassword}>
                      <label>Contraseña actual<input type="password" name="currentPassword" autoComplete="current-password" required minLength={8} maxLength={128} /></label>
                      <label>Nueva contraseña<input type="password" name="newPassword" autoComplete="new-password" required minLength={12} maxLength={128} /></label>
                      <button className="ghost-button" type="submit">Actualizar contraseña</button>
                    </form>
                  </details>
                  <h4>Mis matrículas y progreso</h4><button type="button" className="ghost-button" onClick={()=>void refreshProgress()}>Actualizar avance desde Moodle</button>
                  {meEnrollments.length ? <ul className="account-list">{meEnrollments.map(e=><li key={e.id}><strong>{e.course.title}</strong><span>{({active:'Activa',completed:'Completada',pending:'Pendiente',cancelled:'Cancelada'} as Record<string,string>)[e.status]??e.status}</span><span>Avance: {e.progress_percent!=null?Number(e.progress_percent).toFixed(0)+'%':'No disponible'} · Calificación: {e.grade_display??'Sin informar'}</span>{e.access_expires_at&&<span>Acceso hasta: {new Date(e.access_expires_at).toLocaleDateString('es-CL')}</span>}{e.course.moodleCourseUrl && /^https?:\/\//i.test(e.course.moodleCourseUrl) && <a href={e.course.moodleCourseUrl} target="_blank" rel="noreferrer">Abrir aula</a>}</li>)}</ul> : <p>Aún no tienes matrículas.</p>}
                  <h4>Mis certificados</h4>{certificates.length?<ul className="account-list">{certificates.map(c=><li key={c.code}><strong>{c.course_title}</strong><a href={'/certificados/'+c.code} target="_blank" rel="noreferrer">{c.revoked_at?'Certificado revocado':'Verificar certificado'}</a></li>)}</ul>:<p>Aún no tienes certificados.</p>}
                  <h4>Cupos grupales</h4>{groupSeats.length?<ul className="account-list">{groupSeats.map(c=><li key={c.code}><strong>{c.course_title}</strong><span>{c.redeemed_at?'Canjeado':c.revoked_at?'Revocado':'Disponible'}</span>{!c.redeemed_at&&!c.revoked_at&&<code>{c.code}</code>}</li>)}</ul>:<p>No tienes cupos adicionales.</p>}
                  <form className="profile-form" onSubmit={redeemGroupSeat}><label>Canjear un cupo grupal<input name="code" required pattern="[a-fA-F0-9]{32}"/></label><button type="submit" className="ghost-button">Canjear</button></form>
                  <h4>Mis pagos</h4>
                  {mePaymentOrders.length ? <ul className="account-list">{mePaymentOrders.map(o=><li key={o.id}><strong>{o.course_title}</strong><span>{formatClp(o.amount_clp)} · {o.quantity} cupo(s) · {({created:'Creado',pending:'Pendiente',approved:'Aprobado',rejected:'Rechazado',cancelled:'Cancelado',refunded:'Reembolsado'} as Record<string,string>)[o.status]??o.status}</span>{o.fulfillment_status==='requires_review'&&<span>Pago pendiente de revisión por VYRCAP.</span>}{o.invoice_status&&<span>Solicitud de factura: {o.invoice_status}</span>}{o.checkout_url&&/^https:\/\//i.test(o.checkout_url)&&<a href={o.checkout_url}>Retomar pago pendiente</a>}</li>)}</ul> : <p>Aún no tienes pagos.</p>}
                  <button className="text-button" type="button" onClick={()=>void loadAuthenticatedData()}>Actualizar cuenta</button>
                  {meProfile.role==='admin' && <a className="primary-button compact" href="/admin">Administración</a>}
                  <button className="text-button" type="button" disabled={authBusy} onClick={()=>void logout()}>Cerrar sesión</button>
                </>}
                {accountStatus && <p className="form-status">{accountStatus}</p>}
              </div>
            )}
          </section>
        </div>
      )}
    </>
  );
}

export default App;




