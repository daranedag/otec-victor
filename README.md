# VYRCAP OTEC · otec-victor

Aplicación unificada de los antiguos repositorios vyrcap-frontend (React/Vite) y vyrcap-backend (Express/InsForge). Next.js App Router sirve el sitio público, el portal del alumno, el panel administrativo y el BFF desde el mismo dominio. Neon PostgreSQL es la única base de datos de la aplicación.

## Requisitos

- Node.js 22 o superior.
- **pnpm 11.1.2** (exclusivamente; no utilizar npm ni Yarn).
- Base Neon y variables del servidor.

## Arranque local

```powershell
pnpm install --frozen-lockfile
pnpm db:migrate
pnpm dev
```

Abrir http://localhost:3000. Usa `.env.local` para las variables locales (ver `.env.example`). En esta instalación se provisionaron `production` y `development` en Neon; la URL local debe pertenecer a development.

```powershell
pnpm typecheck
pnpm test
pnpm build
pnpm start
```

Si el entorno Windows no admite junctions de Turbopack, usa `pnpm dev --webpack` y/o `pnpm build --webpack`. No es necesario cambiar el código ni el gestor de paquetes.

## Arquitectura

```text
src/app/            Next.js: páginas, rutas HTTP y layouts
src/components/     Sitio público, cuenta de alumnos y panel administrativo
src/lib/            Tipos compartidos y cliente HTTP same-origin
src/server/         BFF: auth, SQL, catálogo, pagos, Moodle, administración
migrations/         Esquema PostgreSQL versionado e incremental
seeds/              Contenido de demostración original
scripts/            Migraciones y alta inicial de administrador
tests/              Pruebas de reglas de negocio y validación
public/assets/      Imágenes y marca del frontend original
```

El navegador no se comunica de forma directa con Neon, Moodle ni Mercado Pago (excepto la redirección al checkout y la apertura del aula). No hay un servidor Express externo ni variables VITE_*. Las lecturas públicas iniciales se hacen directamente en el servidor Next.js para SSR; las operaciones interactivas pasan por el BFF.

## Base de datos Neon

Proyecto: **otec-victor** · PostgreSQL 17 · región aws-us-east-2 · database `otec_victor`.

- `production`: esquema y contenido inicial original (sin alumnos).
- `development`: esquema equivalente y contenido inicial de ejemplo para pruebas; sin alumnos.
- `DATABASE_URL`: endpoint pooled de la rama correspondiente (runtime).
- `DATABASE_URL_UNPOOLED`: endpoint directo, destinado exclusivamente a migraciones y bootstrap del administrador.
- No incluir URLs ni secretos en Git, en el frontend o en variables NEXT_PUBLIC_*.

Las migraciones tienen checksum y se ejecutan por orden; no editar migraciones ya aplicadas. Para ampliar el esquema, crear un archivo numerado nuevo y probarlo en development antes de production.

`pnpm db:seed` es opcional y SOLO para una base nueva y vacía. Requiere `ALLOW_DEMO_SEED=true` como confirmación y nunca se ejecuta automáticamente. Las ramas iniciales ya tienen el contenido de ejemplo; **sustituir los testimonios, fechas, precios y enlaces Moodle de ejemplo por datos reales antes del lanzamiento al público**.

## Administración

No se crea una cuenta privilegiada automáticamente. Cuando se defina el correo:

```powershell
$env:ADMIN_EMAIL = "administrador@ejemplo.cl"
$env:ADMIN_NAME = "Administración VYRCAP"
# Configurar ADMIN_PASSWORD (12 caracteres o más) de forma privada en el entorno.
pnpm db:admin
Remove-Item Env:ADMIN_PASSWORD
```

El comando usa la URL directa de la rama seleccionada y no sobreescribe cuentas existentes. Iniciar sesión en el sitio y entrar a **Mi cuenta → Administración** o visitar `/admin`. El panel permite controlar cursos, calendario, testimonios, configuración del sitio, bloques, contactos, usuarios, matrículas, pagos e integraciones. Los registros publicados se retiran mediante el estado archivado, sin borrar su historia.

## Integraciones y despliegue

- **Mercado Pago:** completar token, secreto de webhook y dominio público. Activar el proveedor desde el panel como sandbox para las primeras pruebas; confirmar el flujo de pago, webhook y matrícula antes de activar en producción. El token nunca se expone en el navegador.
- **Moodle:** configurar URL, token de Web Services, rol de alumno y los IDs de curso (metadata.moodle_course_id o parámetro id del enlace). La sincronización automática se ejecuta tras el pago aprobado y, si falla, se puede reintentar desde el panel.
- **Retool, Webpay, transferencia, email, analítica:** base de datos y extensiones previstas, no servicios conectados por defecto. El panel Next.js reemplaza buena parte de la proyección original de Retool.
- **Vercel:** importar este repositorio como proyecto Next.js, usar el gestor pnpm detectado por el lockfile y configurar las variables del entorno correspondiente. Preview debe apuntar a development (o una rama aislada posterior); producción a production. El deploy no ejecuta migraciones ni seeds automáticamente.
- **Jobs opcionales:** configurar CRON_SECRET y programar una petición a /api/jobs/moodle con Authorization: Bearer <secreto>. Reintenta sincronizaciones y elimina sesiones/rate limits expirados.

Ver [paridad y validaciones](docs/migracion.md), [modelo de datos](docs/database-model.md) e [integraciones](docs/integrations.md).

## Ampliación según respuesta del cliente

Ver [Requisitos del cliente](docs/requisitos-cliente.md). Las migraciones 004 y 005 agregan los datos completos de alumno, documentos legales versionados, confirmación y recuperación de cuenta, fechas/cupos, reglas de descuentos, venta de varios cupos, solicitudes de facturación, avance/calificaciones, certificados y plantillas/cola durable de correos. El checkout requiere cotización actual y aceptación de los documentos de compra, cuenta de alumno y correo confirmado.

Moodle está alojado en VPS propia en `https://aula.vyrcap.cl`. La configuración REST, el token técnico y la vinculación de cursos requieren ejecutar el procedimiento de [Moodle en la VPS](docs/moodle-vps.md). Las credenciales reales de Mercado Pago y correo siguen pendientes. El panel incluye edición de documentos legales, cupones y promociones, solicitudes de factura, certificados y plantillas de correo. Los documentos legales de producción no han sido redactados ni publicados. El seed original sí fue cargado en producción según autorización, como contenido de ejemplo.

Los jobs protegidos son `/api/jobs/moodle`, `/api/jobs/moodle-progress`, `/api/jobs/notifications`. El envío transaccional usa el adaptador opcional de Resend (puede sustituirse) y requiere habilitación; no se han enviado correos de prueba a terceros.
