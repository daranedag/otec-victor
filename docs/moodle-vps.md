# Moodle en la VPS de VYRCAP

Instalación inicial en Truobox, Ubuntu 24.04 LTS, 4 vCPU, 8 GB RAM y 120 GB de disco. El portal Next.js y Neon permanecen separados en Vercel: la base de datos de Moodle reside únicamente en la VPS.

## Instalación

El registro DNS `aula.vyrcap.cl` de tipo A apunta a `104.249.136.131`. El instalador comprueba su resolución antes de modificar el servidor y exige que estén libres los puertos 80, 443, 3306 y 6379. No usar en servidores con instalaciones o datos existentes.

Desde PowerShell local, manteniendo abierto el acceso administrativo SSH:

```powershell
scp "C:\Users\snow_\Documents\Proyectos\otec-victor\scripts\install-moodle.sh" root@104.249.136.131:/root/install-moodle.sh
```

En la sesión SSH de la VPS:

```bash
bash -n /root/install-moodle.sh && bash /root/install-moodle.sh
```

El instalador solicita un correo de administración (se utiliza también para la cuenta ACME de Let's Encrypt), explica sus cambios y pide escribir `INSTALAR`. La contraseña inicial de Moodle y una contraseña independiente para su base de datos se generan en el servidor. No compartir ninguno de estos secretos por chat ni guardarlos en Git.

Si un paso falla, conservar el resultado de la terminal sin credenciales y revisar el estado antes de intentar continuar. El instalador no está diseñado como actualización ni se debe relanzar automáticamente después de un fallo parcial.

## Componentes y rutas

| Componente | Configuración |
|---|---|
| Moodle | 5.3.2, rama LTS 5.3; descarga oficial con SHA-256 fijado |
| URL | `https://aula.vyrcap.cl` |
| Código | `/srv/moodle` (Nginx sirve exclusivamente `/srv/moodle/public`) |
| Datos de cursos | `/var/lib/moodledata`, fuera de la raíz web |
| Base de datos | MariaDB 11.4, repositorio firmado oficial, acceso local |
| PHP | PHP 8.3-FPM de Ubuntu, 128 MiB de subida, 12 workers iniciales |
| Redis | Sesiones de Moodle, accesible solo localmente |
| Certificados | Certbot con desafío HTTP-01 y renovación programada |
| Firewall | UFW, SSH en su puerto actual y HTTP/HTTPS; Fail2ban para SSH |
| Cron | `vyrcap-moodle-cron.timer`, cada minuto |
| Respaldo | `vyrcap-moodle-backup.timer`, diariamente a las 04:00 UTC |

## Verificación posterior

```bash
nginx -t
systemctl status nginx php8.3-fpm mariadb redis-server fail2ban --no-pager
systemctl list-timers --all | grep -E 'vyrcap|certbot'
systemctl status vyrcap-moodle-backup.service --no-pager
journalctl -u vyrcap-moodle-cron.service -n 30 --no-pager
journalctl -u vyrcap-moodle-backup.service -n 30 --no-pager
ufw status
curl -IL https://aula.vyrcap.cl/login/index.php
```

Abrir [el aula](https://aula.vyrcap.cl). Únicamente en la terminal privada del servidor, consultar `cat /root/vyrcap-moodle-admin.txt` para acceder como `adminvyrcap`; cambiar la contraseña al ingresar, guardarla de manera segura y retirar el archivo de credenciales iniciales cuando ya no se necesite. No copiar ese archivo ni `config.php` a Git.

El respaldo diario conserva copias locales con suma de comprobación, en `/var/backups/vyrcap-moodle`, con retención aproximada de siete días. Es un respaldo en línea, no una instantánea atómica de archivos y base de datos; antes de incorporar alumnos reales, implementar también copias cifradas fuera de la VPS y comprobar una restauración consistente. Verificar espacio libre y alertas de los timers de respaldo. Las actualizaciones de Moodle deben planificarse de forma explícita; el script instala una versión fija y no actualiza automáticamente versiones futuras.

También se recomienda crear un usuario administrativo individual con `sudo`, habilitar su clave SSH, probar una segunda conexión y, únicamente después, desactivar acceso por contraseña y acceso directo de root. El instalador no cambia estas opciones para evitar bloquear la conexión existente.

## Integración con Next.js (Moodle ya instalado)

No volver a ejecutar `install-moodle.sh`. El sitio de producción ya apunta a `https://aula.vyrcap.cl`; no se han supuesto IDs de cursos. El procedimiento siguiente crea una cuenta técnica y un servicio REST restringido, sin reinstalar ni editar cursos existentes.

### 1. Copiar y comprobar el script

Desde PowerShell en la carpeta del proyecto:

```powershell
scp scripts/configure-moodle-integration.sh scripts/enable-moodle-sync-jobs.sh root@104.249.136.131:/root/
```

En SSH:

```bash
bash /root/configure-moodle-integration.sh --check
```

La comprobación no modifica Moodle. Confirma el `wwwroot` HTTPS, el rol Estudiante real, matrícula manual y la disponibilidad de las funciones REST. También lista los IDs reales de los cursos, si tienen matrícula manual y seguimiento de finalización habilitados. Si falla, no ejecutar `--apply` hasta corregir la causa.

**Si falla por `wwwroot`:** la instancia instalada utiliza `https://aula.vyrcap.cl` (sin «s»). Comprueba el valor efectivo sin mostrar credenciales del archivo:

```bash
runuser -u www-data -- php8.3 -r 'define("CLI_SCRIPT", true); require "/srv/moodle/config.php"; echo $CFG->wwwroot, PHP_EOL;'
curl -sS --max-time 15 -o /dev/null -w 'HTTP %{http_code}; redirección %{redirect_url}\n' https://aula.vyrcap.cl/login/index.php
```

El script de integración debe coincidir con el `wwwroot` de la instalación existente. Si el valor efectivo es `https://aula.vyrcap.cl`, utiliza la versión actual del script (sin «s») y no modifiques la VPS. Si aún aparece una discrepancia o falla HTTPS, comprueba el valor y la configuración DNS antes de ejecutar `--apply`. No reinstales Moodle ni cambies sus credenciales o base de datos para resolver esta diferencia.

### 2. Crear servicio y token técnico

```bash
bash /root/configure-moodle-integration.sh --apply
```

Escribir `CONFIGURAR` cuando lo solicite. Se habilitan Web Services REST y el seguimiento de finalización; se crea el usuario técnico `vyrcap_integration`, un rol dedicado que solo puede asignar el rol Estudiante, y un servicio personalizado de usuarios autorizados con estas nueve funciones:

- `core_webservice_get_site_info`
- `core_course_get_courses`
- `core_user_get_users_by_field`
- `core_user_create_users`
- `enrol_manual_enrol_users`
- `enrol_manual_unenrol_users`
- `core_enrol_get_users_courses`
- `gradereport_user_get_grade_items`
- `core_completion_get_activities_completion_status`

No se asigna rol administrador, no se habilitan funciones de edición de cursos/nota ni se instala software. El script no sobrescribe usuarios, servicios, roles o tokens existentes. El token vence en 365 días y queda guardado, junto con el ID real del rol y un secreto para las tareas programadas, en `/root/vyrcap-moodle-integration.env` con permisos 0600. Revisar el resumen de verificación REST; una respuesta correcta confirma conexión y funciones autorizadas, no todavía las operaciones de matrícula.

Si `--apply` crea el servicio pero advierte que no pudo verificarlo por HTTPS, **no volver a ejecutar `--apply`**. Copiar `scripts/verify-moodle-integration.sh` a la VPS y ejecutar `bash /root/verify-moodle-integration.sh`. El diagnóstico reutiliza el token existente, muestra códigos HTTP/cURL/Moodle y verifica las funciones de lectura sin enviar el token ni datos personales a la terminal. Si falla el acceso público, compara HTTPS local con el mismo dominio y validación del certificado; no desactiva TLS ni modifica Moodle.

Si la respuesta de ambas pruebas es HTTP 200 con JSON `accessexception` / `webservice_access_exception`, el transporte HTTPS funciona y Moodle está rechazando la autorización. Copiar `scripts/diagnose-moodle-access.sh` y ejecutarlo como root para verificar las condiciones efectivas del servicio, usuario, rol y token, y obtener una clasificación del rechazo interno. No activar la depuración pública, no conceder permisos administrativos al usuario técnico y no regenerar el token sin identificar primero la causa. La emulación de autorización puede actualizar el último acceso del token, pero no ejecuta operaciones del servicio ni cambia permisos.

Si el diagnóstico confirma autenticación correcta y falla únicamente `load_function_info()`, algunas versiones de Moodle 5.3 contienen una comparación invertida de `external_services_users.validuntil` (rechazan una autorización con fecha futura). El script `scripts/fix-moodle-service-expiry.sh` comprueba directamente que el código instalado presenta este defecto. Solo si el token existente está vigente, el usuario no puede generar sus propios tokens y ambas fechas de vencimiento son idénticas, permite retirar la fecha duplicada de la autorización del usuario (`NULL`), manteniendo intacta la caducidad del token y el resto de las restricciones. No modifica el código de Moodle. Ejecutar con `--apply`, confirmar `CORREGIR` y revisar la nueva prueba REST. Cuando una versión de Moodle corrija la comparación, se puede volver a establecer una fecha independiente en la autorización del usuario.

**Verificación de la VPS (10/12/2026):** conexión REST por HTTPS público correcta, nueve funciones autorizadas, consulta de cursos y búsqueda de la cuenta técnica correctas. El token original sigue vigente hasta el 10/12/2027. No había cursos accesibles fuera de la portada al realizar la prueba.

### 3. Configurar Vercel Production

En el proyecto `otec-victor`, Settings → Environment Variables:

| Variable | Valor | Tipo |
|---|---|---|
| `MOODLE_BASE_URL` | `https://aula.vyrcap.cl` (ya configurada) | Configuración |
| `MOODLE_ROLE_ID` | `5` (confirmado por `--check` y configurado en Vercel Production) | Configuración |
| `MOODLE_TOKEN` | Valor del archivo privado de la VPS | Secreto |
| `CRON_SECRET` | Valor del archivo privado de la VPS | Secreto |
| `PUBLIC_SITE_URL` | `https://vyrcap.cl` (ya configurada) | Configuración |

Consultar los valores únicamente en una sesión SSH privada (`cat /root/vyrcap-moodle-integration.env`) y copiarlos al panel de Vercel. No pegar en el chat, no subir a Git ni guardarlos en `integration_settings.public_config`. No compartir las credenciales de producción con Preview. Desplegar de nuevo incluyendo las mejoras del repositorio.

### 4. Asociar y probar cursos

En `/admin` → Integraciones → **Verificar conexión**, consultar los cursos accesibles y copiar sus enlaces. Para cada curso comercial, editar el campo **Enlace al curso en Moodle** usando el enlace con el identificador real (`https://aula.vyrcap.cl/course/view.php?id=ID_REAL`). Si el campo avanzado `metadata.moodle_course_id` se usa, debe coincidir con el enlace. El ID del sitio (1) no es un curso matriculable. Los enlaces generales al aula no activan matrículas por sí solos.

Para crear el primer curso de prueba sin tocar los cursos comerciales, copiar `scripts/create-moodle-test-course.sh` y ejecutar `bash /root/create-moodle-test-course.sh --apply`. El script comprueba la instalación y pide escribir `CREAR`. Crea exclusivamente `VYRCAP-PRUEBA-REST`, con un PDF sintético de una página, matrícula manual (sin autoinscripción ni invitados) y finalización al abrir el material. Imprime el ID real y verifica REST utilizando el token técnico existente. El curso queda claramente identificado como prueba en Moodle, sin publicarse en el catálogo Next.js. Asociarlo después a un curso de prueba, nunca a un curso comercial distinto.

**Prueba preparada el 10/12/2026:** Moodle creó el curso ID 3 y la actividad PDF ID 3; el token REST encontró un curso accesible. En VYRCAP se creó el borrador `vyrcap-prueba-rest`, asociado a dicho curso, y una matrícula activa con siete días de acceso para `moodle-prueba-vyrcap@example.invalid` (correo ficticio sin buzón). No se creó ninguna orden de pago ni se alteraron cursos comerciales. Ejecutar `systemctl start vyrcap-nextjs-moodle-sync.service` para adelantar la sincronización y comprobar en el panel que la matrícula está sincronizada. El script de solo lectura `scripts/verify-moodle-test-student.sh` verifica la cuenta, matrícula, rol, vencimiento y finalización en Moodle. Para probar el PDF con la cuenta ficticia, establecer una contraseña propia desde la administración de Moodle una vez creada la cuenta; no se recibirán correos en esa dirección. Abrir el PDF como alumno, ejecutar de nuevo la sincronización y comprobar el avance en Mi cuenta. La prueba no valida calificaciones (el PDF no es evaluable), SSO ni entrega de correos.

Configurar SMTP en Moodle para que los nuevos alumnos reciban su contraseña inicial. Probar matrícula, acceso desde Mi cuenta, progreso, calificaciones, finalización y cancelación con una cuenta de prueba. Moodle conserva su autenticación propia; instalar Moodle no establece SSO. Mantener integración en estado de prueba hasta validar. El aula se abre en una pestaña independiente, sin reducir protecciones de iframe.

### 5. Activar sincronización periódica desde la VPS

Después de guardar `CRON_SECRET` en Vercel y desplegar:

```bash
bash /root/enable-moodle-sync-jobs.sh
```

Escribir `ACTIVAR`. El script instala un timer cada 15 minutos para `/api/jobs/moodle` y `/api/jobs/moodle-progress`; no lo habilita si la primera llamada falla. No imprime credenciales ni modifica la base de datos de Moodle directamente. Revisar:

```bash
systemctl list-timers --all vyrcap-nextjs-moodle-sync.timer
journalctl -u vyrcap-nextjs-moodle-sync.service -n 30 --no-pager
```

Este timer es independiente del cron interno de Moodle, que permanece activo cada minuto. La programación de notificaciones de Next.js y SMTP se valida por separado.

**Verificación (10/12/2026):** el panel de Next.js devolvió «Conexión REST verificada» y la VPS confirmó la activación de `vyrcap-nextjs-moodle-sync.timer`. Queda por validar con una matrícula de prueba.

### 6. Configurar el correo de Moodle con Resend

En [Resend Domains](https://resend.com/domains), confirmar que `vyrcap.cl` está verificado. Crear en [API Keys](https://resend.com/api-keys) una clave distinta de la de Next.js, llamada `VYRCAP - Moodle SMTP`, con permiso **Sending access** restringido a `vyrcap.cl`. No copiarla a Git, Vercel ni al chat.

Desde PowerShell, copiar `scripts/configure-moodle-resend.sh` a `/root/` de la VPS. Ejecutar en SSH:

```bash
bash /root/configure-moodle-resend.sh --check
bash /root/configure-moodle-resend.sh --apply
```

El primer comando comprueba la instalación y la conectividad con certificado TLS válido. El segundo solicita escribir `CONFIGURAR` y pegar la clave con entrada oculta. Comprueba la autenticación SMTP sin emitir un mensaje y guarda los ajustes mediante la API de configuración de Moodle. Si ya existía otra configuración SMTP, se sustituye solo al confirmar. No modifica `config.php`, el servicio REST, sus tokens ni Nginx. Después de aplicar, el cron de Moodle podrá procesar sus notificaciones pendientes; la cuenta ficticia de integración no tiene buzón. No utilizarla como destinatario de la prueba.

| Ajuste | Valor |
|---|---|
| Servidor SMTP | `smtp.resend.com:587` |
| Seguridad | TLS (STARTTLS) |
| Autenticación | `LOGIN` |
| Usuario | `resend` |
| Contraseña | Clave exclusiva de Moodle |
| Dirección no-reply | `aula@vyrcap.cl` |
| Dominios de correo permitidos | Vacío (enviar desde la dirección no-reply, no desde direcciones de alumnos) |

Si el puerto 587 está bloqueado, probar `bash /root/configure-moodle-resend.sh --check 465` y, si funciona, `bash /root/configure-moodle-resend.sh --apply 465`. El puerto 465 utiliza TLS implícito (ajuste SSL en Moodle). No desactivar la verificación del certificado.

Finalmente, iniciar sesión como administrador en [Probar configuración de correo saliente](https://aula.vyrcap.cl/admin/testoutgoingmailconf.php), enviar una prueba exclusivamente a un buzón propio y comprobar tanto la recepción como el registro en [Resend Emails](https://resend.com/emails). SMTP se considera validado solo después de esta prueba. Resend para Next.js utiliza una clave independiente y las variables de Vercel; habilitarlo no es necesario para SMTP de Moodle.

**Verificación (10/12/2026):** el usuario confirmó la recepción del correo de prueba de Moodle y su registro en Resend Emails. SMTP está operativo. Todavía falta validar un alta automática destinada a un buzón real autorizado y la entrega de las instrucciones de acceso al aula.

## Referencias técnicas

- [Versiones y soporte de Moodle](https://moodledev.io/general/releases)
- [Requisitos de Moodle 5.3](https://moodledev.io/general/releases/5.3)
- [Paquete oficial](https://download.moodle.org/releases/latest/)
- [Nginx y enrutamiento](https://docs.moodle.org/503/en/Nginx)
- [Instalación CLI](https://docs.moodle.org/503/en/Administration_via_command_line)
- [Repositorio APT de MariaDB](https://mariadb.com/docs/server/server-management/install-and-upgrade-mariadb/installing-mariadb/binary-packages/installing-mariadb-deb-files)
