# Modelo de datos en Neon

Las entidades se mantienen desde los proyectos originales. PostgreSQL es accesible solamente desde el servidor Next.js, sin InsForge SDK ni acceso directo del cliente.

| Entidad | Responsabilidad |
|---|---|
| site_settings | Marca, datos de contacto, textos y configuración pública |
| site_blocks | Bloques publicados, orden y estados editoriales |
| courses | Catálogo, contenidos, objetivos, modalidad, precio CLP y URL/ID Moodle |
| course_schedules | Calendario con fecha inicial/final y horario |
| testimonials | Testimonios publicables y archivables |
| accounts | Identidad por correo, contraseña con scrypt y salt aleatorio |
| profiles | Perfil y roles student, instructor, admin |
| sessions | Hash de token de sesión, usuario y caducidad |
| enrollments | Matrícula única por alumno/curso y estado de sincronización Moodle |
| payment_providers | Medios de pago y su estado |
| payment_orders | Orden, precio original, referencias de proveedor y conciliación |
| contact_messages | Leads y estados de atención |
| integration_settings | Estado, configuración pública y notas de integraciones |
| rate_limits | Límites persistentes de solicitudes |
| schema_migrations | Historial y checksum de migraciones |

Las claves y restricciones de los datos están versionadas en migrations. La relación entre cuentas y perfiles es 1:1; una cuenta puede tener múltiples matrículas y órdenes, pero solo una matrícula por curso. Los roles administrativos provienen de la base, no de parámetros del usuario. Las consultas propias filtran siempre por la sesión. La sesión usa cookie HttpOnly, SameSite y Secure en producción; la contraseña y token de sesión no se almacenan en texto plano.

Las políticas de InsForge dependían de claims JWT de su gateway. En este diseño no hay Data API pública: las autorizaciones se hacen en el BFF y todas las consultas usan parámetros; las operaciones administrativas se limitan a recursos y columnas validados. Si se conecta Retool o un servicio externo, crear un rol separado con permisos mínimos; jamás usar el owner de Neon en un navegador.

## Entidades añadidas según requisitos del cliente

| Entidad | Responsabilidad |
|---|---|
| legal_documents | Borradores y versiones vigentes/inmutables de seis políticas |
| legal_acceptances | Evidencia por alumno, versión y fecha de aceptación |
| account_tokens | Hashes de enlaces de confirmación/recuperación, uso único y expiración |
| coupons | Descuentos por código, curso, vigencia y usos |
| promotions | Promociones para exalumnos o grupos |
| group_seats | Códigos únicos de canje por cupo adicional adquirido |
| invoice_requests | Solicitud y seguimiento de facturación empresarial |
| certificates | Certificado verificable por código único y fecha de emisión/revocación |
| notification_templates | Plantillas de mensajes transaccionales |
| notification_outbox | Cola durable, reintentos y deduplicación |

Además, courses y course_schedules almacenan modalidad estructurada, días de acceso, cupos y cierre de inscripción; payment_orders conserva total, subtotal, descuentos, cantidad, reserva y estado de cumplimiento; enrollments guarda avance, calificación, finalización y expiración de acceso.
