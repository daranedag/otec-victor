# VYRCAP — Estado y pendientes de la migración a Next.js

Actualizado: 10 de diciembre de 2026 (hora de Chile).

## 1. Resumen del estado actual

La migración de la aplicación está implementada y el sitio está desplegado en producción. **El proyecto todavía no está listo para abrir inscripciones y cobros reales:** faltan las pruebas de aceptación, los documentos legales definitivos, la validación del correo desde Next.js, Mercado Pago y el contenido comercial.

| Bloque | Estado real | Falta para cerrarlo |
|---|---|---|
| Next.js, BFF y Neon | Implementados; producción desplegada; cinco migraciones en ambas ramas; cambios anteriores sincronizados con GitHub | Mantener migraciones y CI en futuros cambios |
| Dominio de producción | `vyrcap.cl` operativo; `www.vyrcap.cl` redirige mediante HTTPS y 308 al dominio principal; `/health` responde con BD conectada | Monitoreo y mantenimiento |
| Preview | Rama Git `preview` publicada; deployment READY; `otec-victor.vercel.app` asociado a `preview`; API y aislamiento de Neon `development` verificados | Crear administrador de pruebas, validar siguientes pushes e integraciones independientes |
| Moodle | REST conectado, timer periódico, matrícula interna sincronizada; SMTP validado por el usuario | Acceso real del alumno, PDF, avance/finalización/calificaciones, vencimiento y baja |
| Resend (Next.js) | Adaptador y prueba administrativa implementados y desplegados; clave y remitente configurados | Recibir prueba real en buzón autorizado y validar cola antes de activar |
| Portal y administración | Funcionalidades implementadas en frontend, BFF y base de datos | Pruebas funcionales completas y revisión de usabilidad |
| Documentos legales | Gestión y aceptación versionadas implementadas; ninguno publicado en producción | Seis textos aprobados por VYRCAP y publicación |
| Mercado Pago | Checkout Pro, conciliación, reservas y matrículas implementados; proveedor inactivo | Credenciales, webhook y compras sandbox; después producción |
| Catálogo y certificados | Catálogo administrable; emisión/validación/revocación por código implementadas | Oferta real, reglas de aprobación, pruebas y diseño oficial |

**Cómo leer el checklist:** `[x]` significa que la implementación o la verificación indicada ya se realizó; `[ ]` significa que aún falta esa acción. Cuando existe código pero no una prueba real, se distingue expresamente.

## 2. Completado

### 2.1. Desarrollo e infraestructura

- [x] Unificar frontend React/Vite y backend Express en Next.js App Router: sitio público, BFF, portal del alumno y panel administrativo.
- [x] Sustituir InsForge por Neon PostgreSQL 17, proyecto `otec-victor`, base `otec_victor`.
- [x] Crear ramas `production` y `development` y aplicar las cinco migraciones (001–005) en ambas; comprobado mediante consulta de solo lectura.
- [x] Conectar GitHub (`daranedag/otec-victor`) y Vercel; desplegar con base de producción.
- [x] Vincular `vyrcap.cl` como dominio de producción.
- [x] Configurar y verificar en Vercel `www.vyrcap.cl` con redirección permanente (308) a `vyrcap.cl`. Comprobación desde navegador: `/health` redirige a `https://vyrcap.cl/health`, con BD conectada.
- [x] Crear la primera cuenta administrativa y confirmar acceso a `/admin` (verificación anterior).
- [x] Incorporar nombres amigables, formatos y ayudas informativas a los campos del panel administrativo.
- [x] Provisionar variables exclusivas del entorno Preview: `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `PUBLIC_SITE_URL`, `CRON_SECRET`, modo sandbox de MP, modo demo y carga de seed desactivados, envíos generales desactivados. Su existencia y ámbito fueron verificados; no se leyeron los secretos.
- [x] Implementar CI en GitHub Actions para instalación con pnpm, TypeScript, pruebas y build en main/PR.
- [x] Sincronizar el trabajo anterior con GitHub: ramas `main` y `preview` en el commit `f1fa662` («Avances en integraciones y ambientes»).
- [x] Desplegar Preview en Vercel desde Git, asociar `otec-victor.vercel.app` a la rama `preview` y comprobar salud de la API y datos propios de `development`.
- [x] Verificar las 23 pruebas automatizadas de la versión local (23/23 aprobadas) y TypeScript sin errores. Existe build remoto de producción exitoso.

### 2.2. Funcionalidades ya implementadas en el código

Estas funcionalidades **no requieren rehacerse**, pero sí validarse con datos y servicios de prueba antes del lanzamiento.

| Funcionalidad | Implementación existente |
|---|---|
| Registro y cuenta | Nombres, apellidos, RUT/documento extranjero único, correo, teléfono, región/comuna, ocupación opcional, contraseña, sesiones, perfil y cambio de contraseña |
| Verificación y recuperación | Tokens de un solo uso, expiración, páginas de confirmación/recuperación, cola de correos |
| Administración | Dashboard, gestión de catálogo, calendarios, testimonios, contenidos, contactos, usuarios, matrículas, proveedores, integraciones, cupones, promociones, documentos, facturas y certificados; ayudas en español |
| Compra | Cuenta de alumno con correo confirmado, cotización en servidor, modalidad/fecha, cupos, reserva de 30 minutos, descuentos, aceptación legal y solicitud opcional de factura |
| Mercado Pago | Creación de preferencia Checkout Pro, firma de webhook, consulta real al proveedor, conciliación por referencia/importe/moneda, idempotencia y revisión de pagos tardíos o duplicados sin cupos |
| Grupos | Comprador ocupa el primer cupo; códigos únicos de canje para los restantes, con cuenta de alumno y correo verificado |
| Moodle | Diagnóstico REST, búsqueda/alta de usuario, matrícula manual automática, fecha de expiración, reintentos, baja por cancelación y sincronización de avance/calificación |
| Portal del alumno | Matrículas, enlace al aula, avance y calificaciones disponibles, pagos, cupos grupales y certificados |
| Legal | Seis tipos de documentos, borradores, publicación versionada, archivo de versión anterior y registro de aceptación vigente |
| Correo | Doce plantillas, cola durable, deduplicación, reintentos, adaptador Resend y prueba administrativa aislada |
| Certificados | Emisión administrativa para matrícula completada, código público único, consulta del alumno, validación y revocación |

## 3. Pendientes por bloque

### 3.1. Ambiente de pruebas, despliegue y operación

- [x] Crear la rama Neon `development` con esquema equivalente y datos técnicos de ejemplo (incluidos los seis documentos de prueba publicados).
- [x] Crear las variables de Vercel Preview separadas de Production. `PUBLIC_SITE_URL=https://otec-victor.vercel.app`, `MERCADO_PAGO_SANDBOX=true`, `EMAIL_NOTIFICATIONS_ENABLED=false`, `DEMO_MODE=false`, `ALLOW_DEMO_SEED=false`.
- [x] Configurar `www.vyrcap.cl` en Vercel para redirigir a producción (308).
- [x] Sincronizar los cambios previos con GitHub. `main`, `origin/main`, `preview` y `origin/preview` apuntan a `f1fa662`; la prueba Resend, scripts de VPS y pruebas quedaron incorporados. Vercel desplegó `main` desde Git (READY).
- [x] Comprobar que `www.vyrcap.cl` responde con HTTPS y redirige correctamente desde un navegador; `/health` devolvió BD conectada en `vyrcap.cl`.
- [x] Crear/publicar el primer deployment Preview de `preview`: `dpl_8BJrH3WWg17zUpMNaBjK439JEhRp`, READY, commit `f1fa662`.
- [x] Asociar `https://otec-victor.vercel.app` al entorno Preview de la rama Git `preview` (sin redirección a producción); Vercel confirma `gitBranch=preview`, dominio verificado.
- [x] Confirmar que Preview utiliza `development` y no `production`: `/health` devuelve `database: connected`; `/api/legal` devuelve los seis documentos técnicos `dev-test-1`, ausentes en producción.
- [ ] Crear un administrador en `development` y validar login y panel en Preview. No reutilizar tokens de Moodle/Resend/MP de producción.
- [ ] Confirmar que un futuro push a `preview` actualiza automáticamente su deployment y dominio, sin modificar producción. El primer deploy se inició manualmente desde la rama Git.
- [ ] Mantener protección del Preview y definir acceso seguro de los webhooks de prueba; validar que las llamadas de Mercado Pago no queden bloqueadas por dicha protección.
- [ ] Actualizar README, requisitos del cliente y documentación de integraciones con el estado actual. El `package.json` ya declara pnpm 12.26.0; el README aún indica 11.1.2. Corregir esa referencia sin cambiar el gestor.
- [ ] Definir y probar respaldo/restauración de Neon y Moodle (BD y archivos), monitoreo de errores, salud HTTPS y renovación del token de Moodle antes del 10/12/2027.
- [ ] Revisar la advertencia de compatibilidad futura de `pg` sobre `sslmode`, manteniendo validación TLS.

### 3.2. Moodle — siguiente prueba

- [x] Instalar Moodle en VPS propia, disponible en `https://aula.vyrcap.cl`.
- [x] Configurar REST, rol Estudiante (5), cuenta técnica, nueve funciones autorizadas y token vigente hasta el 10/12/2027 (verificación anterior según documentación VPS).
- [x] Guardar variables de Moodle en Vercel Production, redesplegar y verificar conexión desde el panel.
- [x] Habilitar timer de matrícula/reintentos y progreso cada 15 minutos en la VPS (`vyrcap-nextjs-moodle-sync.timer`).
- [x] Crear curso de prueba Moodle ID 3, PDF ID 3, matrícula manual y seguimiento de actividades.
- [x] Asociar el curso a un borrador independiente de VYRCAP y crear matrícula interna de siete días, sin orden de pago ni publicación comercial.
- [x] Ejecutar la sincronización: creación/resolución de usuario, matrícula REST y registro de sincronización exitoso.
- [x] Comprobar que se ejecuta la consulta REST de progreso. Neon registra una actualización reciente, aunque el porcentaje aún es nulo y la calificación es «-».
- [x] Configurar SMTP de Moodle con Resend; correo de prueba recibido y registro confirmado en Resend Emails por el usuario.
- [ ] Validar rol y vigencia de la matrícula directamente en Moodle con `scripts/verify-moodle-test-student.sh`; después comprobar acceso desde Mi cuenta, inicio de sesión real en el aula y apertura del PDF.
- [ ] Verificar que la apertura del material se refleja en el avance/finalización de VYRCAP; agregar una actividad evaluable de prueba para comprobar calificaciones.
- [ ] Probar reintentos sin duplicar usuario/matrícula, vencimiento y revocación efectiva del acceso.
- [ ] Validar alta automática e instrucciones de acceso/contraseña en Moodle y correo de instrucciones de Next.js con un buzón real autorizado (requiere completar Resend Next.js).
- [ ] Definir un Moodle de pruebas separado o un alcance técnico aislado para Preview; no usar la cuenta técnica de producción en pruebas que puedan afectar alumnos reales.
- [ ] Crear cursos y actividades definitivos en Moodle, obtener sus IDs, configurar seguimiento y vincular los cursos comerciales.
- [ ] Cerrar la prueba interna y retirar o archivar sus datos de forma controlada al finalizar.

**Estado verificado en Neon Production:** existe el borrador de prueba `vyrcap-prueba-rest` vinculado a Moodle ID 3. La matrícula del alumno ficticio `moodle-prueba-vyrcap@example.invalid` sigue activa, sincronizada en un intento, con usuario Moodle asociado y sin error. El progreso se consultó, pero no hay porcentaje disponible; la calificación devuelta es «-». La matrícula tiene vencimiento el 17/12/2026. No hay ninguna orden de pago. No usar ese correo ficticio como destinatario de pruebas ni recrear el curso. El aula mantiene autenticación independiente; no hay SSO.

### 3.3. Correo corporativo y transaccional — bloqueante para verificar cuentas

- [x] Definir Resend como proveedor; dominio `vyrcap.cl` y DNS configurados según confirmación del usuario.
- [x] Configurar `RESEND_API_KEY` como variable sensible de Production y `EMAIL_FROM=VYRCAP <notificaciones@vyrcap.cl>` (sin leer la clave).
- [x] Mantener `EMAIL_NOTIFICATIONS_ENABLED=false` en Production y Preview; confirmado en Vercel.
- [x] Validar correo SMTP de Moodle (configuración independiente del adaptador Next.js).
- [x] Cancelar la notificación ficticia a `@example.invalid`. Consulta actual de Production: un registro cancelado, ninguno pendiente, en proceso, fallido o enviado; no se procesó la cola.
- [x] Implementar prueba administrativa en Integraciones, restringida al correo del administrador autenticado, con confirmación, un envío por cinco minutos y reutilización del transporte Resend real, sin activar la cola.
- [x] Desplegar la prueba administrativa en Vercel Production (despliegue directo inicial `dpl_6AQq1yamoogwx3KZcLPF6HHcLmub`; nuevo deployment de Git main `dpl_GsikgTGEpHYzRPNQ81v5uvqDSDoh`, READY, commit `f1fa662`).
- [ ] Ejecutar **Admin → Integraciones → Correo transaccional Resend → Enviar correo de prueba**, obtener el ID de mensaje y confirmar recepción en el buzón autorizado y Resend Emails. No consta envío real desde Next.js; la prueba automatizada simula el transporte.
- [ ] Preparar credenciales/remitente de prueba independientes para Preview si se necesitan y restringir destinatarios de prueba a buzones autorizados.
- [ ] Revisar y aprobar las doce plantillas: bienvenida, confirmación, recuperación, compra/pago, matrícula, acceso Moodle, inicio de clases, actividades, finalización, certificado, vencimiento y soporte. Neon confirma 12 plantillas en ambas ramas.
- [ ] Verificar eventos reales de registro, verificación y recuperación de cuenta, compra/matrícula, acceso y enlaces; comprobar expiración y uso único de tokens.
- [ ] Probar cola, reintentos, deduplicación y recuperación de mensajes en proceso; revisar la cola inmediatamente antes de activar envíos generales.
- [ ] Autorizar y habilitar envío real de notificaciones y programar/verificar el job periódico `/api/jobs/notifications`. Los jobs Moodle ya están programados; el job de correo no cuenta con programación/validación confirmada.

### 3.4. Administración y portal del alumno

- [ ] Validar creación/edición/publicación/archivo de cursos, fechas, horarios, modalidades, cupos, usuarios, testimonios, contenidos y configuración conforme a las operaciones permitidas.
- [ ] Comprobar gestión de matrículas, cupones/promociones, pagos y conciliación, grupos, solicitudes de factura, documentos legales, notificaciones, integraciones y certificados.
- [ ] Revisar usabilidad de los campos, ayudas y formatos del panel con el administrador no técnico.
- [ ] Probar registro con RUT válido, documento extranjero y rechazo de identificadores duplicados; inicio/cierre de sesión, edición de perfil y cambio de contraseña.
- [ ] Probar confirmación, reenvío de verificación y recuperación de contraseña una vez validado el correo; verificar que un alumno no confirmado no pueda pagar ni canjear cupos.
- [ ] Validar el portal del alumno, separación de roles, acceso únicamente a datos propios y estados/error de los formularios en escritorio y móvil.

### 3.5. Documentación legal — bloqueante para registro y compra

El panel permite publicar versiones de seis documentos y registrar aceptación. Consulta actual: **0 documentos publicados en Production**; en Development existen seis documentos de carácter técnico para pruebas, no aprobados para uso comercial. El sistema exige términos de uso y privacidad para registrar, y términos de compra y devoluciones para comprar.

- [ ] Términos y condiciones de uso.
- [ ] Política de privacidad y tratamiento de datos personales.
- [ ] Términos y condiciones de compra.
- [ ] Política de cancelaciones y devoluciones.
- [ ] Política de soporte y atención al alumno.
- [ ] Condiciones de aprobación y certificación.
- [ ] Recibir los seis textos definitivos aprobados por VYRCAP, publicarlos, revisar enlaces y verificar la aceptación, versión vigente e historial. No promocionar documentos técnicos de Development a Production.

### 3.6. Mercado Pago — integración implementada, no validada

**Consulta actual:** Mercado Pago, PayPal, Webpay y transferencia están inactivos en ambas ramas. No hay órdenes de pago en Production ni en Development. Vercel no tiene token ni secreto de webhook de Mercado Pago configurados; Preview tiene modo sandbox activado.

- [x] Implementar Checkout Pro y webhook firmado en `/api/payments/mercadopago/webhook`; validar firma, identidad, importe, moneda y referencia consultando al proveedor.
- [x] Implementar cotización y reserva de cupos por 30 minutos, control transaccional de disponibilidad, conciliación idempotente y marca `requires_review` para pagos recibidos sin cupos o matrículas duplicadas.
- [x] Implementar matrícula tras pago confirmado, grupos/canje y facturación solicitada; reembolso completo procesado mediante conciliación, cancelación de matrículas activas y revocación de cupos.
- [ ] Obtener acceso a Mercado Pago del cliente, configurar credenciales de prueba y activar el proveedor en sandbox únicamente en el ambiente de pruebas.
- [ ] Configurar webhook y secreto por ambiente; verificar firma, consulta de pago y accesibilidad del endpoint desde Mercado Pago.
- [ ] Realizar compras sandbox aprobadas, pendientes, rechazadas, repetidas y reintentos; comprobar que el retorno del navegador no acredita pagos.
- [ ] Probar reservas concurrentes, cupos agotados, expiración de reservas, precios que cambian, cupones limitados, pagos tardíos, duplicados y resolución administrativa de casos `requires_review` (incluida devolución cuando corresponda).
- [ ] Verificar una sola matrícula por alumno/curso y compra aprobada, automatización Moodle, grupos, códigos de canje, descuentos y solicitudes de factura.
- [ ] Probar reembolsos y revocación de acceso/cupos. Definir tratamiento de reembolsos parciales, matrículas completadas y certificados ya emitidos; no considerar estos casos cubiertos por la cancelación automática de matrículas activas.
- [ ] Configurar credenciales de producción y validar con una compra autorizada antes de habilitar cobros reales.

### 3.7. Contenido y reglas comerciales

Consulta de Production: **dos cursos de ejemplo publicados y un borrador técnico de prueba**. No deben presentarse los ejemplos como oferta comercial definitiva.

- [ ] Cargar cursos reales, descripciones, contenidos, imágenes, objetivos, público, modalidad, duración y precios.
- [ ] Definir calendario, horarios, cupos, fechas límite y duración del acceso.
- [ ] Reemplazar testimonios y contenido de demostración, revisar datos de contacto y marca.
- [ ] Confirmar reglas de grupos, exalumnos, descuentos y cupones. Actualmente la cuenta compradora recibe un cupo y los restantes se asignan mediante códigos; decidir si debe permitirse que una empresa/comprador asigne todos sus cupos a terceros.
- [ ] Definir descuentos acumulables o no (la implementación actual usa cupón explícito o mejor promoción elegible, sin acumular), inscripción gratuita y condiciones de facturación.
- [ ] Definir requisitos de aprobación, notas mínimas, requisitos de finalización y condiciones de certificación.

### 3.8. Certificados y aceptación final

- [x] Implementar emisión administrativa, código público único, consulta desde Mi cuenta y revocación. La emisión exige matrícula completada y acción explícita del administrador; no calcula automáticamente la aprobación según notas o reglas definitivas.
- [ ] Acordar modelo oficial de certificado/diploma y si la primera etapa requiere descarga PDF o QR.
- [ ] Comprobar que solo se emiten certificados a alumnos que cumplen requisitos aprobados por VYRCAP y que el código público y la revocación funcionan. Producción tiene 0 certificados.
- [ ] Validar experiencia móvil/escritorio, accesibilidad, permisos y manejo de fallos de servicios externos.
- [ ] Ejecutar prueba integral en ambiente aislado: registro → verificación → elección de curso/fecha → cotización → pago sandbox → matrícula Moodle → acceso/realización → avance/calificación → aprobación → certificado.
- [ ] Revisar configuración y contenido real de producción, legal, correo, pagos, monitoreo y recuperación antes de autorizar el lanzamiento.

## 4. Segunda etapa u opcionales

| Funcionalidad | Estado |
|---|---|
| PayPal | Registrado como proveedor inactivo; falta integrar API/webhook |
| Webpay Plus | Registrado e inactivo; falta implementar API y confirmación |
| Transferencia bancaria | Registrada e inactiva; falta flujo de comprobantes/validación |
| Emisión automática de DTE/SII | No implementada; existe gestión de solicitudes de factura |
| Certificado PDF con QR | Falta diseño e implementación; validación pública por código ya existe. Priorizar según requisito del cliente |
| SSO Next.js–Moodle | No implementado; ambos sistemas mantienen autenticación propia |
| Analítica web | Falta definir proveedor, configuración y política correspondiente |
| Retool externo, CRM y reportes avanzados | Opcionales; panel interno y bandeja de contactos ya disponibles |

## 5. Orden recomendado para continuar

| Prioridad | Próxima acción | Dependencia |
|---|---|---|
| P0 · inmediata | Crear administrador de pruebas y validar login en Preview (ya desplegado y aislado) | Correo autorizado para admin de pruebas |
| P0 · inmediata | Ejecutar prueba administrativa Resend Next.js, verificar recepción y aprobar plantillas | Sesión admin y buzón autorizado |
| P0 · inmediata | Validar acceso, PDF y progreso de la matrícula Moodle existente | Acceso a Moodle como alumno de prueba |
| P0 · cliente | Recibir y aprobar documentos legales, reglas comerciales y acceso Mercado Pago | VYRCAP |
| P1 | Validar registro, correo, pagos sandbox, reservas concurrentes, grupos y matrículas | Preview aislado y accesos de prueba |
| P1 | Finalizar catálogo real, vincular cursos Moodle definitivos, validar certificados y políticas | Contenido/reglas del cliente |
| P2 · lanzamiento | Prueba integral, habilitación controlada del correo/pagos, respaldo y monitoreo | Aceptación funcional y autorización del cliente |

No es necesario recrear la cuenta administrativa de producción, la conexión REST, el curso de prueba, las ramas Neon/Git, las cinco migraciones, las variables ni el dominio Preview. Solo queda crear el administrador del ambiente de pruebas y validar los flujos allí.

## 6. Información para solicitar al cliente

- Acceso a Mercado Pago: cuenta, credenciales de pruebas y configuración/firma de webhook; credenciales de producción solamente al finalizar sandbox.
- Aprobación de las doce plantillas y confirmación de uno o más buzones autorizados de pruebas (proveedor, dominio y remitente ya definidos).
- Seis documentos legales definitivos aprobados por VYRCAP.
- Información comercial de cursos, materiales, imágenes, fechas, horarios, cupos, precios, promociones y facturación.
- Reglas de grupos (incluida compra por empresas), exalumnos, cancelaciones/reembolsos, aprobación, notas mínimas y certificación.
- Modelo oficial de certificado y confirmación de si PDF/QR son requisito inicial.

## 7. Evidencia de la revisión

| Fuente revisada | Resultado |
|---|---|
| Repositorio local y referencias remotas, commit `f1fa662` | `main` y `preview` publicados en GitHub; código, scripts Moodle/Resend y pruebas sincronizados; cinco SQL en `migrations/`. Esta actualización documental queda local hasta un futuro commit |
| Neon, consulta de solo lectura | Production y Development con 5 migraciones, 12 plantillas cada una; Production: 2 cursos publicados, 1 borrador, 0 legales publicados, 0 órdenes, 0 certificados, 1 notificación cancelada y matrícula Moodle de prueba sincronizada; Development: 2 cursos publicados, 6 legales técnicos, 0 órdenes y cola vacía |
| Vercel, consulta de project, dominios y deployments; comprobaciones HTTP en navegador | Production `dpl_GsikgTGEpHYzRPNQ81v5uvqDSDoh` READY (main); Preview `dpl_8BJrH3WWg17zUpMNaBjK439JEhRp` READY (preview); ambos commit `f1fa662`. `www` redirige a producción (308); `otec-victor.vercel.app` asociado a `preview` y devuelve datos técnicos de development. `/health` conectado en ambos; correo general desactivado en ambos ambientes según revisión de variables |
| Pruebas locales de la revisión anterior y nuevos despliegues | 23/23 aprobadas y TypeScript sin errores al ejecutar directamente los comandos definidos en `package.json` (el lanzador pnpm devolvió «unable to open database file» en la terminal). Builds remotos Production y Preview exitosos; no se modificó código en esta actualización |
| Documentación VPS y confirmaciones previas | Moodle REST, timer y SMTP ya verificados anteriormente; la consulta de Neon confirma sincronización de matrícula/progreso. No se realizó nueva prueba de alumno ni envío real de correo en esta revisión |

En esta actualización se inició el primer despliegue Preview y se asoció su dominio a la rama `preview`. No se modificó producción, Neon, Moodle ni sus secretos; no se enviaron correos, no se crearon compras y no se ejecutaron migraciones.
