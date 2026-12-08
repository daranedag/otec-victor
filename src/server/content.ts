import 'server-only';
import { query } from './db';
import { ApiError } from './http';
import { placeholderContent, placeholderCourses, placeholderTestimonials, placeholderCourseSchedules } from '@/data/placeholders';
import type { Course, HomepageData, Testimonial, CourseSchedule, SiteContent } from '@/lib/content';

export const demoMode = () => !process.env.DATABASE_URL && process.env.NODE_ENV !== 'production' && process.env.DEMO_MODE !== 'false';
const courseSelect = `select id,slug,title,short_description as "shortDescription",description,objective,contents,audience,modality,
 price_clp as "priceClp",duration_hours as "durationHours",delivery_mode as "deliveryMode",moodle_course_url as "moodleCourseUrl",thumbnail_url as "thumbnailUrl",
 status,display_order as "displayOrder" from courses`;
function safeUrl(value: unknown): string {
  if (typeof value !== 'string' || !value) return '';
  try { const url = new URL(value); return ['https:','http:'].includes(url.protocol) ? url.href : ''; } catch { return ''; }
}
export async function publicCourses(): Promise<Course[]> {
  if (demoMode()) return placeholderCourses;
  return (await query<Course>(courseSelect + " where status='published' order by display_order, title")).map(c=>({...c,moodleCourseUrl:safeUrl(c.moodleCourseUrl)}));
}
export async function courseBySlug(slug: string): Promise<Course> {
  const course = demoMode() ? placeholderCourses.find(c=>c.slug===slug) :
    (await query<Course>(courseSelect+" where status='published' and slug=$1",[slug]))[0];
  if (!course) throw new ApiError(404,'Curso no encontrado.');
  return {...course,moodleCourseUrl:safeUrl(course.moodleCourseUrl)};
}
export async function siteSettings(): Promise<Record<string, unknown>> {
  if (demoMode()) return placeholderContent;
  return (await query<{value:Record<string,unknown>}>("select value from site_settings where key='public_site'"))[0]?.value ?? {};
}
export async function blocks() {
  if (demoMode()) return [];
  return query("select id,slug,section,title,eyebrow,body,content,status,display_order from site_blocks where status='published' order by display_order");
}
export async function testimonials(): Promise<Testimonial[]> {
  if (demoMode()) return placeholderTestimonials;
  return query<Testimonial>(`select id,slug,quote,author_name as name,author_role as role,photo_url as "photoUrl",status,display_order as "displayOrder" from testimonials where status='published' order by display_order`);
}
export async function schedules(): Promise<CourseSchedule[]> {
  if (demoMode()) return placeholderCourseSchedules;
  return query<CourseSchedule>(`select s.id,s.course_id as "courseId",s.course_title as "courseTitle",s.start_date::text as "startDate",s.end_date::text as "endDate",s.time_label as "timeLabel",s.modality,s.note,s.capacity,
    case when s.capacity is not null then greatest(0,s.capacity-coalesce((select sum(quantity)::int from payment_orders o where o.schedule_id=s.id and (o.status='approved' and o.fulfillment_status='fulfilled' or o.status in ('created','pending') and o.reserved_until>now())),0)) end as "availableSeats",
    (s.start_date>=timezone('America/Santiago',now())::date and (s.enrollment_deadline is null or s.enrollment_deadline>now())) as "enrollmentOpen"
    from course_schedules s where s.status='published' order by s.start_date,s.display_order`);
}
export async function paymentProviders() {
  if (demoMode()) return [];
  return query("select id,name,status,public_config from payment_providers where status in ('active','sandbox')");
}
export async function homepage(): Promise<HomepageData> {
  const [settings, siteBlocks, courses, reviews, dates, integrations] = await Promise.all([
    siteSettings(),blocks(),publicCourses(),testimonials(),schedules(),
    demoMode()?Promise.resolve([]):query("select public_config,status from integration_settings where id='moodle'")
  ]);
  const content: SiteContent = {...placeholderContent, moodleUrl:''};
  for (const key of Object.keys(content) as (keyof SiteContent)[]) {
    if (typeof settings[key] === 'string') content[key] = settings[key] as string;
  }
  const hero = siteBlocks.find(b=>b.slug==='home-hero');
  if(hero) {
    content.heroTitle=hero.title ?? content.heroTitle;
    content.eyebrow=hero.eyebrow ?? content.eyebrow;
    content.heroBody=hero.body ?? content.heroBody;
    if(typeof hero.content?.primaryCta === 'string') content.primaryCta=hero.content.primaryCta;
    if(typeof hero.content?.secondaryCta === 'string') content.secondaryCta=hero.content.secondaryCta;
  }
  const about=siteBlocks.find(b=>b.slug==='about-main');
  if(about){ content.aboutTitle=about.title??content.aboutTitle; content.aboutBody=about.body??content.aboutBody; }
  const classroomBlock=siteBlocks.find(b=>b.slug==='virtual-classroom');
  const classroom={
    eyebrow: classroomBlock?.eyebrow || 'Acceso a Aula Virtual',
    title: classroomBlock?.title || 'Aprende con una modalidad online flexible y acompañada',
    body: classroomBlock?.body || 'Nuestros cursos combinan clases en vivo, material de apoyo y actividades prácticas para que puedas avanzar sin dejar de lado tus responsabilidades laborales.'
  };
  const integration = integrations[0];
  content.moodleUrl = safeUrl(integration?.public_config?.baseUrl || process.env.MOODLE_BASE_URL || content.moodleUrl);
  return {content,courses,testimonials:reviews,schedules:dates,demo:demoMode(),classroom,embedMoodle:integration?.status==='active' && integration?.public_config?.embedEnabled===true};
}


