import { formatClp } from './api';
import type { SiteContent } from './content';

export type Row = Record<string, unknown>;
export type FieldInfo = { label: string; description: string };
export type Field = { name: string; kind: 'text'|'long'|'number'|'date'|'json'|'lines'|'choice'|'datetime'|'boolean'; options?: string[]; nullable?: boolean; default?: unknown };
export type Resource = { name: string; label: string; fields: Field[]; create?: boolean; key?: string; columns: string[] };
const f = (name: string, kind: Field['kind'] = 'text', opts: Partial<Field> = {}): Field => ({name,kind,...opts});
const publication = f('status','choice',{options:['draft','published','archived'],default:'draft'});
const sort = f('display_order','number',{default:0});
const meta = f('metadata','json',{default:{}});
const integration = f('status','choice',{options:['inactive','sandbox','active'],default:'inactive'});

export const resources: Resource[] = [
  {name:'courses',label:'Cursos',create:true,columns:['title','id','price_clp','delivery_mode','status'],fields:[
    f('slug'),f('title'),f('short_description','long'),f('description','long'),f('objective','long'),f('contents','lines',{default:[]}),f('audience'),f('modality'),f('price_clp','number',{default:0}),f('duration_hours','number',{default:0}),f('delivery_mode','choice',{options:['synchronous','asynchronous','mixed'],default:'synchronous'}),f('access_days','number',{nullable:true}),f('thumbnail_url','text',{nullable:true}),f('moodle_course_url','text',{nullable:true}),publication,sort,meta]},
  {name:'course_schedules',label:'Fechas y cupos',create:true,columns:['course_title','start_date','end_date','capacity','status'],fields:[f('slug'),f('course_id','text',{nullable:true}),f('course_title'),f('start_date','date'),f('end_date','date',{nullable:true}),f('capacity','number',{nullable:true}),f('enrollment_deadline','datetime',{nullable:true}),f('time_label','text',{nullable:true}),f('modality','text',{default:'Online en vivo'}),f('note','long',{nullable:true}),publication,sort,meta]},
  {name:'testimonials',label:'Testimonios',create:true,columns:['author_name','author_role','quote','status'],fields:[f('slug'),f('quote','long'),f('author_name'),f('author_role'),f('photo_url','text',{nullable:true}),publication,sort,meta]},
  {name:'site_settings',label:'Configuración del sitio',key:'key',create:true,columns:['key','updated_at'],fields:[f('key','choice',{options:['public_site'],default:'public_site'}),f('value','json',{default:{brandName:'VYRCAP - OTEC',contactEmail:'',contactPhone:'',moodleUrl:''}})]},
  {name:'site_blocks',label:'Bloques de contenido',create:true,columns:['slug','section','title','status'],fields:[f('slug'),f('section'),f('title'),f('eyebrow','text',{nullable:true}),f('body','long',{nullable:true}),f('content','json',{default:{}}),publication,sort]},
  {name:'contact_messages',label:'Contactos',columns:['full_name','email','phone','message','status','created_at'],fields:[f('status','choice',{options:['new','read','resolved','archived'],default:'new'})]},
  {name:'legal_documents',label:'Documentos legales',create:true,columns:['kind','version','title','status'],fields:[f('kind','choice',{options:['terms','privacy','purchase_terms','refund_policy','support','certification'],default:'terms'}),f('version'),f('title'),f('body','long')]},
  {name:'coupons',label:'Cupones',create:true,columns:['code','discount_type','discount_value','max_uses','active'],fields:[f('code'),f('description','text',{nullable:true}),f('discount_type','choice',{options:['percent','fixed'],default:'percent'}),f('discount_value','number',{default:10}),f('course_id','text',{nullable:true}),f('starts_at','datetime',{nullable:true}),f('ends_at','datetime',{nullable:true}),f('max_uses','number',{nullable:true}),f('active','boolean',{default:false})]},
  {name:'promotions',label:'Promociones',create:true,columns:['name','audience','minimum_quantity','discount_value','active'],fields:[f('name'),f('audience','choice',{options:['alumni','group'],default:'group'}),f('minimum_quantity','number',{default:2}),f('discount_type','choice',{options:['percent','fixed'],default:'percent'}),f('discount_value','number',{default:10}),f('course_id','text',{nullable:true}),f('starts_at','datetime',{nullable:true}),f('ends_at','datetime',{nullable:true}),f('active','boolean',{default:false})]},
  {name:'invoice_requests',label:'Solicitudes de factura',columns:['company_name','company_document','contact_email','status','payment_order_id'],fields:[f('status','choice',{options:['pending','issued','rejected','cancelled'],default:'pending'}),f('notes','long',{nullable:true})]},
  {name:'certificates',label:'Certificados',columns:['student_name','course_title','code','issued_at','revoked_at'],fields:[]},
  {name:'group_seats',label:'Cupos grupales',columns:['payment_order_id','redeemed_by','redeemed_at','revoked_at'],fields:[]},
  {name:'notification_templates',label:'Plantillas de correo',key:'key',columns:['name','subject','enabled'],fields:[f('name'),f('subject'),f('body','long'),f('enabled','boolean',{default:true})]},
  {name:'notification_outbox',label:'Cola de correos',columns:['template_key','recipient','status','attempts','sent_at','last_error'],fields:[]},
  {name:'profiles',label:'Usuarios',key:'user_id',columns:['full_name','email','role','document_number','phone','region','commune'],fields:[]},
  {name:'enrollments',label:'Matrículas',columns:['id','user_id','course_id','status','progress_percent','grade_display','moodle_sync_status','moodle_sync_error'],fields:[]},
  {name:'payment_orders',label:'Pagos',columns:['id','user_id','course_id','amount_clp','quantity','status','fulfillment_status','provider_payment_id'],fields:[]},
  {name:'payment_providers',label:'Medios de pago',columns:['name','status'],fields:[f('name'),integration,f('public_config','json',{default:{}})]},
  {name:'integration_settings',label:'Integraciones',columns:['name','provider','status','notes'],fields:[f('name'),f('provider'),integration,f('public_config','json',{default:{}}),f('notes','long',{nullable:true})]},
];

const info = (label: string, description: string): FieldInfo => ({label,description});

// Presentation only: these descriptions never change the original API or database keys.
const common: Record<string, FieldInfo> = {
  id: info('Código interno','Número o código único generado por el sistema. Sirve para identificar este registro.'),
  key: info('Tipo de configuración','Identifica el conjunto de ajustes que se está consultando.'),
  slug: info('Nombre para el enlace','Identificador único para el enlace o registro. Usa letras minúsculas, números y guiones, sin espacios ni tildes.'),
  title: info('Título','Nombre que identifica este contenido y se muestra cuando se publica.'),
  short_description: info('Resumen','Breve presentación del curso que aparece en el catálogo.'),
  description: info('Descripción','Información adicional que explica en qué consiste este elemento.'),
  objective: info('Objetivo del curso','Qué conocimientos o habilidades se espera que adquiera el alumno.'),
  contents: info('Temario','Lista de temas que se tratarán en el curso. Escribe un tema por línea.'),
  audience: info('Dirigido a','Personas o perfiles profesionales a los que va dirigido el curso.'),
  modality: info('Descripción de la modalidad','Explica cómo se imparten las clases, por ejemplo, online en vivo o con material descargable.'),
  price_clp: info('Precio (CLP)','Precio de un cupo del curso en pesos chilenos, antes de aplicar descuentos.'),
  duration_hours: info('Duración (horas)','Número total de horas de capacitación del curso.'),
  delivery_mode: info('Modalidad del curso','Indica si las clases son en vivo, a ritmo propio o una combinación de ambas.'),
  access_days: info('Días de acceso','Cantidad de días de acceso al aula tras la matrícula. Déjalo vacío si no se fija un plazo.'),
  thumbnail_url: info('Enlace de la imagen','Dirección web de la imagen que se mostrará en el catálogo. Es opcional.'),
  moodle_course_url: info('Enlace al curso en Moodle','Copia el enlace real del curso desde Integraciones → Moodle → Verificar conexión. Debe incluir su identificador de curso para habilitar la matrícula automática.'),
  status: info('Estado','Situación actual del registro o su disponibilidad.'),
  display_order: info('Orden de aparición','Determina la posición en las listas públicas. Los números menores aparecen primero cuando se utiliza este orden.'),
  metadata: info('Datos adicionales (avanzado)','Información técnica adicional en formato JSON. Si no necesitas configurarla, conserva el valor existente.'),
  course_id: info('Código del curso','Código interno que identifica el curso asociado. Se puede consultar en la sección Cursos.'),
  course_title: info('Nombre del curso','Nombre del curso al que corresponde este registro.'),
  start_date: info('Fecha de inicio','Día en que comienzan las clases de esta edición.'),
  end_date: info('Fecha de término','Día en que finalizan las clases. Puede quedar vacío si no está definido.'),
  capacity: info('Cupos totales','Máximo de alumnos que pueden inscribirse en esta edición. Si queda vacío, no se limita la cantidad de cupos.'),
  enrollment_deadline: info('Cierre de inscripciones','Fecha y hora local hasta la que se permite inscribirse. Déjalo vacío si no hay un cierre especial.'),
  time_label: info('Horario','Días y horas de clases tal como se mostrarán al público.'),
  note: info('Nota','Información complementaria de esta edición, visible en el calendario público.'),
  author_name: info('Nombre del autor','Nombre de la persona que escribió el testimonio.'),
  author_role: info('Cargo o profesión','Cargo, profesión o relación del autor con el curso.'),
  quote: info('Testimonio','Texto de la opinión que se mostrará públicamente al publicar el testimonio.'),
  photo_url: info('Enlace de la foto','Dirección web de la fotografía de la persona que da el testimonio. Es opcional.'),
  value: info('Textos y datos del sitio','Información general, datos de contacto y textos del sitio web.'),
  section: info('Sección del sitio','Parte de la página a la que pertenece este bloque, como inicio, nosotros o aula virtual.'),
  eyebrow: info('Texto sobre el título','Frase breve que aparece encima del título principal del bloque.'),
  body: info('Texto principal','Contenido completo que se mostrará o utilizará en este registro.'),
  content: info('Contenido adicional (avanzado)','Opciones complementarias del bloque, como botones, en formato JSON. Conserva las claves que ya existen.'),
  moodle_course_id: info('Código del curso en Moodle','Identificador numérico del curso dentro del aula virtual.'),
  baseUrl: info('Dirección del servicio','Enlace base del servicio externo.'),
  embedEnabled: info('Mostrar dentro del sitio','Indica si se permite mostrar el aula virtual integrada en la página.'),
  fallbackTarget: info('Forma de abrir el enlace','Indica cómo se abre el enlace alternativo al aula.'),
  highlightTitle: info('Título destacado','Encabezado del contenido destacado.'),
  currency: info('Moneda','Moneda configurada para los pagos.'),
  international: info('Pagos internacionales','Indica si el proveedor se contempla para pagos internacionales.'),
  full_name: info('Nombre completo','Nombre de la persona tal como fue registrado en el sitio.'),
  first_names: info('Nombres','Nombres de pila de la persona.'),
  last_names: info('Apellidos','Apellidos de la persona.'),
  email: info('Correo electrónico','Dirección de correo asociada a la persona o cuenta.'),
  phone: info('Teléfono','Número telefónico de contacto.'),
  message: info('Mensaje','Consulta que envió la persona a través del formulario de contacto.'),
  source: info('Origen','Lugar desde el que se recibió el contacto.'),
  kind: info('Tipo de documento','Clase de documento legal que se publicará en el sitio.'),
  version: info('Versión','Número o referencia de la versión del documento. Al publicar una nueva versión, se conserva la anterior.'),
  code: info('Código','Código que permite identificar o utilizar este elemento.'),
  discount_type: info('Tipo de descuento','Define si el descuento se calcula como porcentaje o como monto fijo en pesos chilenos.'),
  discount_value: info('Descuento','Valor del descuento por cupo, expresado en porcentaje o pesos chilenos según el tipo elegido.'),
  starts_at: info('Inicio de vigencia','Fecha y hora desde la cual se puede aplicar el descuento. Vacío significa sin fecha de inicio.'),
  ends_at: info('Fin de vigencia','Fecha y hora en que vence el descuento. Vacío significa sin vencimiento definido.'),
  max_uses: info('Máximo de usos','Cantidad máxima de órdenes que pueden utilizar este cupón. Vacío significa sin límite.'),
  active: info('Activo','Indica si el descuento está habilitado. Además debe cumplir sus restricciones de vigencia y uso.'),
  name: info('Nombre','Nombre que permite reconocer este elemento en el panel.'),
  minimum_quantity: info('Mínimo de cupos','Cantidad mínima de cupos en una compra para aplicar la promoción.'),
  company_name: info('Razón social','Nombre legal de la empresa que solicitó la factura.'),
  company_document: info('RUT o identificación de empresa','Identificación tributaria de la empresa que solicitó la factura.'),
  contact_email: info('Correo de contacto','Dirección indicada por la empresa para recibir información de la factura.'),
  activity: info('Giro comercial','Actividad económica o giro indicado para la facturación.'),
  address: info('Dirección','Dirección comercial indicada en la solicitud de factura.'),
  payment_order_id: info('Código de la orden de pago','Identificador de la compra asociada. Permite encontrarla en la sección Pagos.'),
  notes: info('Notas internas','Observaciones para el equipo administrativo.'),
  student_name: info('Nombre del alumno','Nombre del alumno que figura en el certificado.'),
  enrollment_id: info('Código de matrícula','Identificador de la matrícula asociada al certificado.'),
  issued_at: info('Fecha de emisión','Fecha y hora en que se emitió el certificado.'),
  revoked_at: info('Fecha de revocación','Fecha en la que dejó de ser válido el certificado o el cupo. Si no figura una fecha, no ha sido revocado.'),
  redeemed_by: info('Usuario que canjeó el cupo','Código de la cuenta del alumno que utilizó el cupo adicional.'),
  redeemed_at: info('Fecha de canje','Fecha y hora en que el alumno utilizó el código de cupo.'),
  subject: info('Asunto del correo','Título del mensaje que verá el destinatario en su bandeja de entrada.'),
  enabled: info('Habilitada','Indica si esta plantilla puede generar notificaciones automáticas.'),
  template_key: info('Tipo de correo','Notificación a la que corresponde el mensaje pendiente o enviado.'),
  recipient: info('Destinatario','Correo electrónico de la persona a quien se debe enviar la notificación.'),
  attempts: info('Intentos de envío','Número de veces que el sistema ha intentado enviar este mensaje.'),
  available_at: info('Próximo intento','Fecha y hora a partir de la cual se puede intentar enviar este correo.'),
  sent_at: info('Fecha de envío','Fecha y hora en que el proveedor confirmó el envío del correo.'),
  last_error: info('Último error','Motivo informado por el sistema si ocurrió un problema al enviar el mensaje.'),
  role: info('Tipo de usuario','Permisos que tiene la cuenta: alumno, instructor o administrador.'),
  document_type: info('Tipo de identificación','Tipo de documento con el que se registró el usuario.'),
  document_number: info('RUT o documento','Número de identificación registrado por el usuario.'),
  rut: info('RUT','Rol Único Tributario chileno del usuario, si corresponde.'),
  occupation: info('Profesión u ocupación','Actividad laboral indicada por el alumno, si la proporcionó.'),
  region: info('Región','Región de residencia indicada por el usuario.'),
  commune: info('Comuna','Comuna o localidad indicada por el usuario.'),
  user_id: info('Código del usuario','Identificador único de la cuenta del usuario, consultable en Usuarios.'),
  progress_percent: info('Avance (%)','Porcentaje de progreso del alumno en el curso, según la información disponible de Moodle.'),
  grade_display: info('Calificación','Nota o calificación del alumno informada por Moodle. Puede no estar disponible aún.'),
  moodle_sync_status: info('Sincronización con Moodle','Indica si la matrícula se ha podido enviar al aula virtual o requiere un nuevo intento.'),
  moodle_sync_error: info('Error de Moodle','Detalle del último problema al sincronizar la matrícula con el aula virtual.'),
  moodle_user_id: info('Código del alumno en Moodle','Identificador de la cuenta del alumno dentro del aula virtual.'),
  moodle_enrollment_id: info('Código de matrícula en Moodle','Identificador de la matrícula devuelto por el aula virtual, si está disponible.'),
  moodle_sync_at: info('Última sincronización de matrícula','Fecha y hora del último registro del proceso de sincronización con Moodle.'),
  moodle_sync_attempts: info('Intentos de sincronización','Cantidad de intentos realizados para sincronizar la matrícula con Moodle.'),
  enrolled_at: info('Fecha de matrícula','Fecha y hora en que se registró la matrícula del alumno.'),
  schedule_id: info('Código de la edición','Identificador interno de las fechas y cupos asociados al curso comprado.'),
  progress_synced_at: info('Última actualización de avance','Fecha y hora en que se consultó el avance y la calificación en Moodle.'),
  completed_at: info('Fecha de finalización','Fecha en que se registró que el alumno completó el curso.'),
  access_expires_at: info('Vencimiento del acceso','Fecha y hora hasta la que el alumno puede acceder al curso, cuando se ha definido un límite.'),
  amount_clp: info('Total (CLP)','Monto total de la compra en pesos chilenos luego de aplicar los descuentos.'),
  quantity: info('Cantidad de cupos','Número de cupos incluidos en la orden de compra.'),
  discount_clp: info('Descuento total (CLP)','Monto total descontado del precio original de la compra.'),
  subtotal_clp: info('Subtotal (CLP)','Monto de la compra antes de aplicar los descuentos.'),
  coupon_id: info('Código interno del cupón','Identificador del cupón utilizado en la compra.'),
  promotion_id: info('Código interno de la promoción','Identificador de la promoción aplicada a la compra.'),
  reserved_until: info('Reserva de cupos hasta','Fecha y hora de expiración de la reserva temporal de los cupos.'),
  fulfillment_status: info('Estado de asignación de cupos','Indica si la compra ya se convirtió en matrículas y cupos, está pendiente o necesita revisión.'),
  fulfillment_error: info('Problema de asignación','Motivo por el que no se pudieron asignar los cupos o se necesita revisión manual.'),
  provider_payment_id: info('Código de pago del proveedor','Identificador de la transacción en el proveedor de pago, útil para conciliación.'),
  provider_order_id: info('Código de orden del proveedor','Identificador de la orden en el proveedor de pago.'),
  provider_id: info('Medio de pago','Proveedor que procesa el pago de esta compra.'),
  checkout_url: info('Enlace de pago','Dirección para abrir el proceso de pago de esta orden.'),
  provider: info('Proveedor del servicio','Servicio externo utilizado por la integración.'),
  public_config: info('Ajustes de integración (avanzado)','Opciones no secretas de la integración, en formato JSON. Nunca ingreses contraseñas, tokens ni claves privadas aquí.'),
  created_at: info('Fecha de creación','Fecha y hora en que se creó el registro.'),
  updated_at: info('Última modificación','Fecha y hora de la última actualización del registro.'),
  published_at: info('Fecha de publicación','Fecha y hora en que se publicó esta versión del documento.'),
  actions: info('Acciones','Opciones disponibles para consultar, editar o gestionar el registro.'),
};

const publicStatus = info('Estado de publicación','Borrador: no visible al público. Publicado: visible en el sitio. Archivado: retirado de la publicación.');
const integrationStatus = info('Estado del servicio','Inactivo: deshabilitado. En pruebas: verificación o entorno de prueba. Activo: habilitado; requiere una configuración válida.');
const resourceInfo: Record<string,Record<string,FieldInfo>> = {
  courses:{id:info('Código del curso','Identificador único del curso, generado automáticamente. Úsalo para asociar fechas o descuentos.'),title:info('Nombre del curso','Nombre que aparece en el catálogo de cursos.'), status:publicStatus,metadata:info('Datos adicionales (avanzado)','Configuración técnica del curso en JSON, como el identificador numérico del curso en Moodle. No borres datos existentes.')},
  course_schedules:{id:info('Código de la edición','Identificador único de estas fechas y cupos.'),status:publicStatus,course_id:info('Código del curso asociado','Copia el código desde la sección Cursos para vincular esta edición al curso comprable. Vacío si es solo un anuncio de calendario.')},
  testimonials:{status:publicStatus},
  site_blocks:{status:publicStatus,slug:info('Identificador del bloque','Nombre interno único del bloque. Conserva los identificadores existentes, porque el sitio los utiliza para decidir dónde mostrar cada contenido.')},
  site_settings:{key:info('Configuración','Conjunto de textos y datos generales del sitio web.')},
  contact_messages:{status:info('Estado de atención','Indica si la consulta es nueva, leída, resuelta o archivada.')},
  legal_documents:{status:publicStatus,body:info('Documento completo','Texto legal que se mostrará al publicar esta versión.')},
  coupons:{code:info('Código del cupón','Código que el cliente escribe al comprar para acceder al descuento.'),course_id:info('Código del curso (opcional)','Copia el código desde Cursos para restringir el cupón a ese curso. Vacío permite aplicarlo a cualquier curso elegible.')},
  promotions:{audience:info('Beneficiarios','La promoción puede dirigirse a exalumnos o a compras grupales.'),course_id:info('Código del curso (opcional)','Copia el código desde Cursos para limitar la promoción a ese curso. Vacío permite cualquier curso elegible.')},
  invoice_requests:{status:info('Estado de la factura','Indica si está pendiente de gestión, emitida, rechazada o cancelada.')},
  certificates:{code:info('Código de verificación','Código público único que permite consultar la validez del certificado.')},
  group_seats:{code:info('Código de canje','Código único que el comprador puede entregar a otro alumno para que utilice un cupo adicional.')},
  notification_templates:{key:info('Tipo de correo','Identificador del evento que genera automáticamente este correo.'),body:info('Mensaje del correo','Texto de la notificación. Conserva los marcadores entre dobles llaves, pues se reemplazan por los datos del destinatario.')},
  notification_outbox:{status:info('Estado del envío','Indica si el correo está pendiente, en proceso, enviado, con error o cancelado.')},
  enrollments:{id:info('Código de matrícula','Identificador interno único de la matrícula.'),status:info('Estado de matrícula','Indica si está pendiente, activa, completada o cancelada.')},
  payment_orders:{id:info('Código de la orden','Identificador interno único de la compra.'),status:info('Estado del pago','Estado confirmado por el proveedor de pago: creado, pendiente, aprobado, rechazado, cancelado o reembolsado.')},
  payment_providers:{status:integrationStatus},
  integration_settings:{status:integrationStatus},
};

export const dashboardFields: Record<string,FieldInfo> = {
  courses:info('Cursos publicados','Cursos visibles en el catálogo público.'),
  students:info('Estudiantes','Cantidad de cuentas con rol de alumno.'),
  enrollments:info('Matrículas activas','Cantidad de inscripciones actualmente activas.'),
  contacts:info('Contactos pendientes','Consultas nuevas recibidas desde el formulario de contacto.'),
  revenue_clp:info('Ingresos aprobados','Suma de las órdenes con pago aprobado en pesos chilenos.'),
};

export const siteSettingFields: {name:keyof SiteContent; label:string; description:string; long?:boolean}[] = [
  {name:'brandName',label:'Nombre de la marca',description:'Nombre comercial de la OTEC utilizado en el sitio.'},
  {name:'logoText',label:'Texto del logo',description:'Nombre breve de la marca reservado como texto de apoyo del logo.'},
  {name:'eyebrow',label:'Texto sobre el título de inicio',description:'Frase breve del inicio. Si existe un bloque de inicio publicado, su texto tiene prioridad.'},
  {name:'heroTitle',label:'Título de inicio',description:'Título principal de la portada. El bloque de inicio publicado tiene prioridad.'},
  {name:'heroBody',label:'Presentación de inicio',description:'Texto introductorio de la portada. El bloque de inicio publicado tiene prioridad.',long:true},
  {name:'primaryCta',label:'Botón principal de inicio',description:'Texto del botón principal de la portada. Puede ser reemplazado por la configuración del bloque de inicio.'},
  {name:'secondaryCta',label:'Botón secundario de inicio',description:'Texto del botón secundario. Puede ser reemplazado por la configuración del bloque de inicio.'},
  {name:'aboutTitle',label:'Título de Nosotros',description:'Encabezado de la sección sobre la OTEC. El bloque Nosotros publicado tiene prioridad.'},
  {name:'aboutBody',label:'Descripción de la OTEC',description:'Presentación de la institución. El bloque Nosotros publicado tiene prioridad.',long:true},
  {name:'aboutHighlightTitle',label:'Título de certificaciones',description:'Encabezado que presenta los reconocimientos y certificaciones de la institución.'},
  {name:'aboutHighlightBody',label:'Descripción de certificaciones',description:'Texto sobre certificaciones y validaciones de VYRCAP.',long:true},
  {name:'contactEmail',label:'Correo de contacto',description:'Correo electrónico que los visitantes pueden usar para contactar a la OTEC.'},
  {name:'contactPhone',label:'Teléfono de contacto',description:'Número o números de teléfono que se muestran en el sitio.'},
  {name:'contactAddress',label:'Dirección de contacto',description:'Dirección física de la OTEC que se puede mostrar a los visitantes.'},
  {name:'moodleUrl',label:'Enlace al aula virtual',description:'Dirección de Moodle como alternativa si no está definida en la integración o en la configuración del servidor.'},
];

const nestedInfo: Record<string,FieldInfo> = Object.fromEntries(siteSettingFields.map(({name,label,description})=>[name,{label,description}]));
function humanize(key: string) {
  const words = key.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/[_-]+/g,' ');
  return words.charAt(0).toUpperCase()+words.slice(1);
}
export function fieldInfo(resource: string, key: string): FieldInfo {
  const overrides = Object.hasOwn(resourceInfo,resource)?resourceInfo[resource]:{};
  for(const fields of [overrides,common,nestedInfo])if(Object.hasOwn(fields,key))return fields[key];
  return info(humanize(key),'Dato adicional de este registro.');
}

const enumLabels: Record<string,Record<string,string>> = {
  status:{draft:'Borrador',published:'Publicado',archived:'Archivado',inactive:'Inactivo',sandbox:'En pruebas',active:'Activo',new:'Nuevo',read:'Leído',resolved:'Resuelto',pending:'Pendiente',issued:'Emitida',rejected:'Rechazado',cancelled:'Cancelado',completed:'Completada',created:'Creado',approved:'Aprobado',refunded:'Reembolsado',sending:'Enviando',sent:'Enviado',failed:'Con error',synced:'Sincronizado',disabled:'Deshabilitado',skipped:'Omitido'},
  delivery_mode:{synchronous:'En vivo (sincrónico)',asynchronous:'A ritmo propio (asincrónico)',mixed:'Mixto'},
  role:{student:'Alumno',instructor:'Instructor',admin:'Administrador'},
  document_type:{rut:'RUT chileno',passport:'Pasaporte',other:'Otro documento'},
  kind:{terms:'Términos y condiciones de uso',privacy:'Política de privacidad',purchase_terms:'Términos de compra',refund_policy:'Cancelaciones y devoluciones',support:'Soporte y atención al alumno',certification:'Aprobación y certificación'},
  discount_type:{percent:'Porcentaje',fixed:'Monto fijo (CLP)'},
  audience:{alumni:'Exalumnos',group:'Grupos'},
  moodle_sync_status:{pending:'Pendiente',syncing:'Sincronizando',synced:'Sincronizada',failed:'Con error',disabled:'Deshabilitada'},
  fulfillment_status:{pending:'Pendiente',fulfilled:'Cupos asignados',requires_review:'Requiere revisión',cancelled:'Cancelada'},
  provider_id:{mercadopago:'Mercado Pago',webpay:'Webpay Plus',bank_transfer:'Transferencia bancaria',paypal:'PayPal'},
  provider:{moodle:'Moodle',retool:'Retool',resend_or_sendgrid:'Resend o SendGrid',analytics:'Analítica',paypal:'PayPal'},
  section:{home:'Inicio',about:'Nosotros',moodle:'Aula virtual'},
  source:{public_site:'Sitio público'},
};
const templateLabels: Record<string,string> = {welcome:'Bienvenida y registro',verify_email:'Confirmación de correo',reset_password:'Recuperación de contraseña',payment_approved:'Confirmación de compra y pago',enrollment_created:'Confirmación de matrícula',moodle_access:'Acceso a Moodle',course_start:'Recordatorio de inicio',activity_reminder:'Actividades pendientes',course_completed:'Finalización del curso',certificate_available:'Certificado disponible',access_expiring:'Vencimiento del acceso',support_received:'Confirmación de soporte'};

export function optionLabel(resource: string, key: string, value: string): string {
  if(key==='active'||key==='enabled')return value==='true'?'Sí':value==='false'?'No':value;
  if(resource==='site_settings'&&key==='key'&&value==='public_site')return 'Configuración general';
  if((resource==='notification_templates'&&key==='key')||key==='template_key')return Object.hasOwn(templateLabels,value)?templateLabels[value]:value;
  if(resource==='enrollments'&&key==='status')return ({active:'Activa',pending:'Pendiente',cancelled:'Cancelada',completed:'Completada'} as Record<string,string>)[value]??value;
  if(resource==='invoice_requests'&&key==='status')return ({pending:'Pendiente',issued:'Emitida',rejected:'Rechazada',cancelled:'Cancelada'} as Record<string,string>)[value]??value;
  // Course audiences and other editable text must remain literal, not enum-translated.
  if(key==='audience'&&resource!=='promotions')return value;
  return Object.hasOwn(enumLabels,key)&&Object.hasOwn(enumLabels[key],value)?enumLabels[key][value]:value;
}

export function formatAdminValue(resource: string, key: string, value: unknown, row: Row = {}): string {
  if(value===null||value===undefined||value==='') {
    if(['capacity','max_uses','access_days'].includes(key))return 'Sin límite';
    return '—';
  }
  if(typeof value==='boolean')return value?'Sí':'No';
  if(['amount_clp','price_clp','discount_clp','subtotal_clp','revenue_clp'].includes(key)&&Number.isFinite(Number(value)))return formatClp(Number(value));
  if(key==='discount_value'&&Number.isFinite(Number(value)))return row.discount_type==='fixed'?formatClp(Number(value)):row.discount_type==='percent'?`${value}%`:String(value);
  if(key==='progress_percent'&&Number.isFinite(Number(value)))return `${Number(value).toLocaleString('es-CL')}%`;
  if(typeof value==='string'&&(key.endsWith('_at')||key.endsWith('_date')||['enrollment_deadline','reserved_until'].includes(key))){
    const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key.endsWith('_date')?value.slice(0,10):value);
    if(dateOnly)return `${dateOnly[3]}/${dateOnly[2]}/${dateOnly[1]}`;
    const date=new Date(value);
    if(!Number.isNaN(date.getTime()))return new Intl.DateTimeFormat('es-CL',{dateStyle:'short',timeStyle:'short',timeZone:'America/Santiago'}).format(date);
  }
  if(Array.isArray(value))return value.map(v=>String(v)).join('\n')||'—';
  if(typeof value==='object')return Object.entries(value).map(([k,v])=>`${fieldInfo(resource,k).label}: ${formatAdminValue(resource,k,v)}`).join('\n')||'—';
  return optionLabel(resource,key,String(value));
}

// A previously absent key must remain absent unless edited; this preserves defaults
// provided by the public site and any extra, unrecognized settings already persisted.
export function readSiteSettings(form: Pick<FormData,'get'>, previous: unknown): Row {
  const value: Row = previous&&typeof previous==='object'&&!Array.isArray(previous)?{...previous as Row}:{};
  for(const {name} of siteSettingFields){
    const field = form.get('site-setting:'+name);
    if(typeof field==='string'&&(field!==''||Object.hasOwn(value,name)))value[name]=field;
  }
  return value;
}
