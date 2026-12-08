# Unificación y paridad

## Origen y destino

- vyrcap-frontend: React 18, Vite, InsForge y GitHub Pages; sitio, CSS, identidad gráfica, catálogo, calendario, testimonios, información OTEC y modales.
- vyrcap-backend: Node/Express, InsForge; contenido, cursos, autenticación, contactos, perfiles, pagos y matrículas.
- otec-victor: Next.js App Router, PostgreSQL Neon, BFF del mismo origen y pnpm. No depende de los repositorios originales en runtime.

| Capacidad original | Estado en el proyecto unificado |
|---|---|
| Sitio informativo, diseño móvil y marca | Migrado conservando secciones y recursos |
| Cursos publicados, selección y detalle | Migrado a datos Neon, catálogo SSR |
| Calendario de cursos | Migrado, gestionable en /admin |
| Testimonios y slider | Migrado, gestionable en /admin |
| Contacto | Ahora persiste mensajes y ofrece bandeja administrativa |
| Signup/login/logout | Cuenta nueva en Neon; cookie HttpOnly y sesiones revocables |
| Actualizar perfil | API y formulario |
| Matrículas y pagos propios | Portal con estados y enlace a Moodle |
| Checkout Pro | BFF con controles de identidad, importe y webhook firmado |
| Aula Moodle | Enlace, iframe configurable, automatización de matrícula y reintentos preparados |
| Gestión futura con Retool | Panel interno con CRUD editorial, leads, consultas y reintentos |
| Más proveedores de pago | Estructura de proveedores; Webpay y transferencia pendientes de implementación |
| Email, analítica y CRM | Estructura de configuración, bandeja de leads, servicios no contratados |
| Salud | GET /health y /api/health |
| Deploy separado GitHub Pages + Render | Un único Next.js desplegable en Vercel |

No se migra autenticación de InsForge porque no había alumnos registrados. Se cargó el seed original bajo autorización en las ramas Neon production y development. Los datos son de demostración originalmente y deben adecuarse antes de la publicación real.

## Contratos HTTP

| Método | Endpoint |
|---|---|
| GET | /health, /api/health |
| GET | /api/content/homepage, /api/content/site, /api/content/blocks |
| GET | /api/courses, /api/courses/:slug, /api/course-schedules, /api/testimonials |
| GET | /api/payment-providers |
| POST | /api/contact |
| POST | /api/auth/signup, /api/auth/login, /api/auth/logout |
| GET | /api/auth/session |
| GET, PUT | /api/me/profile |
| PUT | /api/me/password |
| GET | /api/me/enrollments, /api/me/payment-orders |
| POST | /api/payments/mercadopago/create-preference |
| GET, POST | /api/payments/mercadopago/webhook |
| GET | /api/admin/dashboard, /api/admin/:resource?page=0 |
| POST, PUT | /api/admin/:resource (create), /api/admin/:resource/:id (update) |
| POST | /api/admin/reconcile-payment, /api/admin/retry-moodle |
| GET, POST | /api/jobs/moodle (CRON_SECRET) |

El endpoint anterior de pagos sin /api conserva aliases para compatibilidad. El cambio de seguridad intencional es que la compra requiere sesión: no acepta una identidad arbitraria del navegador. Las rutas propias usan cookies y no exponen la contraseña ni el token al frontend.

## Validaciones realizadas

- TypeScript sin errores.
- Compilación de producción Next.js con Webpack (el sandbox de Windows bloquea junctions de Turbopack).
- Pruebas unitarias de hash de contraseña, firma, conciliación por importe y moneda, estados de pagos, validación de perfil/contacto/curso/calendario.
- Migraciones ejecutadas en development, verificadas, luego aplicadas a production.
- Smoke test transaccional en development: cuenta/perfil/sesión, orden aprobada y dos upserts generan una única matrícula; rollback sin dejar datos ficticios.
- La conexión directa de la terminal sandbox no resuelve DNS de Neon. La creación y las verificaciones de las bases se hicieron desde la conexión autorizada a Neon. El flujo end-to-end real de login, Mercado Pago y Moodle requiere una red y credenciales operativas.

## Pendientes para salida a producción

1. Definir primer administrador (pnpm db:admin).
2. Cambiar datos de demostración por contenido comercial real.
3. Configurar Mercado Pago sandbox, probar pago, webhook y matrícula.
4. Configurar Moodle y validar las funciones Web Services y el acceso de cada usuario.
5. Importar el repo en Vercel y configurar variables para production y preview; no se ha publicado todavía.
6. Antes de abrir registro público: definir política de privacidad, recuperación/verificación de correo, y estrategia de notificaciones. Los proveedores de email sugeridos todavía no están conectados.

## Nuevos contratos con requisitos del cliente

- GET /api/legal; GET /api/certificates/:code; páginas /legal/:kind y /certificados/:code.
- POST /api/auth/recover, /api/auth/resend-verification, /api/auth/verify-email, /api/auth/reset-password.
- POST /api/commerce/quote: courseId, scheduleId opcional, quantity, coupon opcional; el servidor retorna precios CLP y disponibilidad.
- POST /api/payments/mercadopago/create-preference: cotización esperada, fecha, cupos, cupón, versiones legales aceptadas e invoice opcional. Requiere cuenta de alumno y correo verificado.
- GET /api/me/group-seats, /api/me/certificates; POST /api/me/redeem-seat, /api/me/progress.
- POST /api/admin/publish-legal, /api/admin/complete-enrollment, /api/admin/issue-certificate, /api/admin/revoke-certificate.
- GET/POST /api/jobs/moodle-progress y /api/jobs/notifications, con CRON_SECRET.

Se agregaron 2 migraciones incrementales, aplicadas primero en development y después en production. Se verificaron las relaciones de perfil y aceptaciones, compra grupal, cupos, factura y certificado en una transacción de prueba revertida; no quedan estudiantes de prueba. Se ampliaron las pruebas a 15 casos, incluidos los contratos del BFF sin acceso HTTP o socket externo.
