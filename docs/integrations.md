# Integraciones

## Mercado Pago · Checkout Pro

1. El estudiante inicia sesión o se registra.
2. El BFF valida el curso publicado, el proveedor habilitado y obtiene el precio desde Neon.
3. Se crea una orden propia asociada exclusivamente al usuario autenticado. Un intento reciente con checkout se reutiliza.
4. Se solicita una preferencia con external_reference de la orden y CLP.
5. El navegador se redirige al checkout de Mercado Pago.
6. El webhook valida x-signature, x-request-id y data.id. Se consulta el pago auténtico en la API del proveedor.
7. Se comparan referencia, ID, importe y moneda. Se actualiza la orden y se hace upsert de la matrícula dentro de una única transacción.
8. El estado real se muestra en Mi cuenta. La página de retorno no acredita el pago por sí sola.
9. Cuando corresponde, se intenta la matrícula en Moodle. Un reembolso completo cancela una matrícula activa cuando no queda otro pago aprobado.

Variables: MERCADO_PAGO_ACCESS_TOKEN, MERCADO_PAGO_WEBHOOK_SECRET, MERCADO_PAGO_WEBHOOK_URL (opcional, derivada del dominio), MERCADO_PAGO_SANDBOX y PUBLIC_SITE_URL. Configurar un webhook por ambiente. La ruta canónica es /api/payments/mercadopago/webhook; el alias antiguo /payments/mercadopago/webhook se conserva.

Guía oficial: https://www.mercadopago.cl/developers/es/docs/checkout-pro-preferences/additional-settings/optional-notifications

## Moodle

El enlace existe desde el catálogo y desde la matrícula. El iframe es opcional y requiere que el servidor Moodle autorice el dominio del sitio; siempre se conserva la alternativa de abrir una pestaña.

La instancia de producción es `https://aula.vyrcap.cl`, alojada en VPS propia. Para la matrícula automática: `MOODLE_BASE_URL`, `MOODLE_TOKEN` y `MOODLE_ROLE_ID` (rol de estudiante confirmado, sin asumir el ID 5). Habilitar un servicio externo REST restringido a la cuenta técnica y las nueve funciones documentadas en [moodle-vps.md](moodle-vps.md). Habilitar la matrícula manual en el curso y configurar el enlace real `https://aula.vyrcap.cl/course/view.php?id=<ID_REAL>`. Moodle administra sus credenciales separadamente; no es un SSO.

El estado de sincronización se registra incluso si Moodle no está configurado o rechaza una solicitud. Se puede reintentar desde la pestaña Matrículas de /admin. El job protegido /api/jobs/moodle puede ejecutar reintentos periódicos, evitando crear dos alumnos/matrículas simultáneamente para el mismo registro.

## Extensiones

| Integración | Estado |
|---|---|
| Retool | Modelo y panel interno disponibles; conexión externa opcional y con rol separado |
| Webpay Plus | Registro del proveedor; requiere implementar su API, firma y confirmación |
| Transferencia bancaria | Registro del proveedor; futura validación manual y comprobantes |
| Email (Resend/SendGrid) | Registro de configuración; falta elegir proveedor, dominio y plantillas |
| Analítica (GA4/Plausible/PostHog) | Registro de configuración; falta elegir proveedor y política de consentimiento |
| CRM | Bandeja de contactos disponible; futuras asignaciones y seguimiento |

No guardar tokens o contraseñas en integration_settings.public_config ni payment_providers.public_config. Estas estructuras solo admiten configuración no secreta; los secretos se inyectan en el servidor.

## Ampliaciones de Moodle y correo

El adaptador consulta cursos del usuario, calificaciones y actividades con progreso real; si la función falla, no se inventan datos. En `/admin` → Integraciones → Verificar conexión se comprueba la API y se muestran los cursos accesibles, sin exponer el token. El resultado no sustituye las pruebas de matrícula y progreso. La configuración de SMTP en Moodle es necesaria para que los usuarios creados automáticamente reciban sus instrucciones de acceso. Los requisitos definitivos de certificación se deben validar antes de emitir certificados.

La cola `notification_outbox` y `notification_templates` están implementadas; los mensajes se despachan solo cuando `EMAIL_NOTIFICATIONS_ENABLED=true`, `EMAIL_FROM` y `RESEND_API_KEY` sean válidos. El envío queda fuera de la transacción de negocio, se reintenta y utiliza claves de idempotencia. Ver los disparadores y las decisiones pendientes en [requisitos-cliente.md](requisitos-cliente.md). PayPal queda registrado e inactivo, sin API de cobro.
