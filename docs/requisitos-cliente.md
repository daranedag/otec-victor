# Requisitos del cliente · VYRCAP

La respuesta del cliente se incorporó al diseño y al código del proyecto unificado. No se inventaron credenciales, condiciones legales, datos de Moodle ni reglas comerciales definitivas.

## Registro y portal del alumno

- Registro con nombres, apellidos, RUT/documento extranjero, correo, teléfono, contraseña, región y comuna; profesión/ocupación opcional.
- Validación del dígito verificador del RUT y normalización del formato. Identificador documentario único; los perfiles administrativos pueden omitir estos datos.
- Aceptación de versiones publicadas de términos de uso y privacidad; se conserva evidencia en base de datos.
- Inicio/cierre de sesión, modificación de perfil, cambio de contraseña, confirmación de correo y recuperación con enlaces expirable de un solo uso.
- Portal con matrículas, avance, calificaciones disponibles en Moodle, pagos, solicitudes de factura, cupos grupales y certificados.
- No se habilita registro público en producción hasta publicar los documentos definitivos. El checkout requiere cuenta y correo confirmado.

## Compra y ventas

- El estudiante selecciona un curso y fecha, calcula el total y puede iniciar sesión o crear la cuenta en el mismo flujo. El formulario conserva su selección mientras se autentica.
- Modalidades sincrónica, asincrónica y mixta. En cursos sincrónicos/mixtos se exige una edición futura habilitada. Cursos asincrónicos no requieren fecha. El catálogo distingue inscripciones disponibles y próximos cursos.
- Cada edición puede definir cupos y fecha límite. Reservas por 30 minutos durante el checkout; precio y disponibilidad se recalculan en el servidor. Los pagos tardíos o duplicados que no puedan cumplir la matrícula se señalan para revisión manual sin inventar cupos.
- Cupones de porcentaje o CLP por cupo, vigencia, cursos aplicables y límite de órdenes. Promociones de exalumnos (al menos una matrícula completada) y grupos (2 o más cupos y umbral configurable). Por defecto se aplica un cupón explícito o la mejor promoción elegible, sin acumular descuentos. Los resultados de importe y cantidad se verifican en el BFF.
- Supuesto inicial para grupos: la cuenta compradora recibe el primer cupo; los restantes se asignan con códigos de canje únicos. Los compradores pueden compartirlos con alumnos que tengan cuenta y correo confirmado. Si el cliente requiere que una empresa compre todos los cupos para terceros sin matricular al comprador, ampliar el flujo.
- Solicitud opcional de factura con razón social, RUT/documento, giro, dirección y correo; gestión administrativa de estado. No emite DTE ni integra SII automáticamente.
- Mercado Pago Checkout Pro es la implementación inicial; PayPal queda registrado como proveedor inactivo para una futura integración internacional. Webpay/transferencia conservan sus registros.
- Los códigos de descuento que lleven el total a cero requieren coordinación de la OTEC; no se crean preferencias MP de monto cero.

## Moodle en VPS propia

El adaptador REST implementa búsqueda/alta de usuario, matrícula manual, revocación de matrícula activa por reembolso y fechas de expiración cuando corresponda. Consulta avance, finalización y calificación de curso con las funciones Web Services disponibles; los datos que Moodle no devuelva se muestran sin completar, nunca inventados. Los recordatorios de actividades se generan solo cuando se obtienen actividades pendientes desde Moodle.

**Pendiente de conexión REST real:** la instancia propia `https://aula.vyrcap.cl` está disponible según confirmación del cliente. Falta ejecutar el script de configuración del servicio técnico, vincular el token y los IDs reales de cursos (incluido el curso de prueba), y validar permisos y SMTP. El sitio abre el aula en una pestaña independiente y Moodle sigue gestionando su autenticación; SSO no forma parte de la entrega inicial.

Funciones que hay que comprobar en el servidor de prueba:
- core_user_get_users_by_field
- core_user_create_users
- enrol_manual_enrol_users / enrol_manual_unenrol_users
- core_enrol_get_users_courses
- gradereport_user_get_grade_items
- core_completion_get_activities_completion_status

## Documentación legal

El administrador puede cargar borradores y publicar versiones inmutables de:

1. Términos y condiciones de uso.
2. Política de privacidad y tratamiento de datos personales.
3. Términos y condiciones de compra.
4. Política de cancelaciones y devoluciones.
5. Política de soporte y atención al alumno.
6. Condiciones de aprobación y certificación.

El sitio enlaza cada documento. Registro: términos y privacidad vigentes; compra: términos de compra y devoluciones vigentes. No se han redactado los documentos del cliente. Al publicar una nueva versión, la anterior queda archivada y no se altera la evidencia de aceptación.

## Correo corporativo y automatizaciones

Hay doce plantillas parametrizables (confirmación de correo y bienvenida son dos eventos separados), con una cola durable, reintentos, deduplicación de notificaciones, envío posterior a las peticiones y un job de respaldo. Se incluye un adaptador de ejemplo para Resend; puede cambiarse por el proveedor corporativo que el cliente defina. No enviar correos hasta configurar y aprobar EMAIL_FROM, RESEND_API_KEY y EMAIL_NOTIFICATIONS_ENABLED.

| Evento | Disparador implementado |
|---|---|
| Bienvenida | Cuenta nueva |
| Confirmación de registro | Enlace de verificación |
| Recuperación de contraseña | Solicitud del alumno; enlace de 30 minutos, un solo uso |
| Compra y pago | Pago aprobado consultado al proveedor |
| Matrícula | Matrícula activa creada |
| Acceso a Moodle | Sincronización de matrícula exitosa |
| Inicio de clases | Job, durante los tres días anteriores |
| Evaluaciones y actividades | Estado pendiente confirmado por Moodle; recordatorio semanal |
| Finalización | Estado completado confirmado por Moodle o por admin |
| Certificado | Emisión por administrador |
| Vencimiento de acceso | Job, durante los tres días anteriores |
| Confirmación de soporte | Recepción de formulario de contacto |

Configurar los jobs protegidos con CRON_SECRET: /api/jobs/notifications, /api/jobs/moodle y /api/jobs/moodle-progress. No se programó un cron de hosting sin definir despliegue y frecuencia. Validar remitente, textos, enlaces y permisos antes de envío real.

## Certificados

La emisión requiere matrícula completada y validación administrativa explícita de los requisitos de aprobación; todavía no se conocen las condiciones finales. Cada certificado tiene código aleatorio único, enlace público de validación y estado vigente/revocado. El portal del alumno permite acceder al enlace y la página pública permite introducir el código. No se ha creado una plantilla oficial de diploma PDF ni QR, dado que la validación por código satisface el requisito inicial; una plantilla/QR se puede añadir cuando se apruebe el diseño.

## Panel administrativo

Incluye dashboard con cursos, estudiantes, matrículas, leads e ingresos aprobados; CRUD de cursos, fechas, testimonios, bloques, cupones, promociones, documentos legales (publicación versionada), plantillas, integraciones; consulta y seguimiento de alumnos, grupos, ventas, facturación, certificados, cola de correo y reintentos Moodle. La confirmación de pago sigue dependiendo del proveedor, no de una edición manual del estado.

## Decisiones y accesos pendientes (no bloquean el código)

| Pendiente | Definición necesaria |
|---|---|
| Administración | Primer correo administrativo y contraseña privada |
| Moodle | Cuenta y token técnico, curso de prueba e IDs reales, permisos REST y SMTP de `aula.vyrcap.cl` |
| Pagos | Cuenta de Mercado Pago, token y secreto de webhook de pruebas; decidir credenciales separadas de producción |
| Textos legales | Seis textos aprobados por VYRCAP, versionados |
| Correo | Dominio y correo corporativo, proveedor de envío, aprobación de las doce plantillas |
| Cupos y precios | Cupos, calendario real, plazos, impuestos y descuentos definitivos; confirmar supuesto de grupos y elegibilidad de exalumnos |
| Certificados | Reglas precisas de aprobación, notas mínimas, requisitos y diseño del diploma |
| Integraciones posteriores | PayPal, DTE/SII si se decide automatizar factura, reportes avanzados y eventual SSO |
| Despliegue | Dominio, Vercel u otro hosting, ambientes y programación de jobs |

## Pruebas de aceptación cuando estén disponibles los accesos

- Crear admin en development, cargar documentos de prueba y publicar cursos de prueba con fechas futuras.
- Registrar alumno con RUT válido, rechazar documentos duplicados, verificar correo y recuperar contraseña.
- Crear curso sincrónico y asincrónico, reservar grupo, cupón limitado y probar cálculo de promociones; comprobar cupos con operaciones concurrentes.
- Pagar en sandbox; validar firma y transacción del webhook, reintento idempotente, reembolso y una sola matrícula. No confiar en URL de retorno para acreditar compra.
- Canjear cupo grupal con otro alumno, revisar factura, verificar acceso/vencimiento y avance en Moodle propio.
- Completar curso, emitir certificado y comprobar código público y revocación.
- Enviar notificaciones a buzones de prueba exclusivamente, verificar reintentos y deduplicación.
- Antes del lanzamiento, sustituir testimonios, precios, fechas y enlaces de ejemplo por contenido real.

La rama development dispone de documentos y una edición **marcados como prueba técnica** para ejercitar el formulario de registro y la cotización mientras llegan los textos y fechas reales. El script `seeds/development-test.sql` es exclusivamente de desarrollo y no forma parte de las migraciones ni del seed de producción. No utilizar datos personales reales en esas pruebas.
