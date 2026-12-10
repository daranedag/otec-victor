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

## Integración siguiente con Next.js

Consultar el adaptador `src/server/moodle.ts` y [docs/integrations.md](integrations.md). Configurar después de comprobar el aula:

1. Un curso de prueba con material de ejemplo y matrícula manual habilitada.
2. Una cuenta técnica de integración y servicio externo REST limitado a las funciones requeridas por el BFF: `core_user_get_users_by_field`, `core_user_create_users`, `enrol_manual_enrol_users`, `enrol_manual_unenrol_users`, `core_enrol_get_users_courses`, `gradereport_user_get_grade_items` y `core_completion_get_activities_completion_status`.
3. En Vercel, la URL base `https://aula.vyrcap.cl`, un token sensible (`MOODLE_TOKEN`) y el rol de estudiante verificado (`MOODLE_ROLE_ID`), sin exponerlos en el navegador.
4. Asociar el ID del curso Moodle al curso del catálogo y validar creación de usuario, matrícula, cancelación y lectura de progreso real.
5. Configurar correo SMTP y aplicar las decisiones de autenticación del alumnado; instalar Moodle no establece SSO con Next.js.

## Referencias técnicas

- [Versiones y soporte de Moodle](https://moodledev.io/general/releases)
- [Requisitos de Moodle 5.3](https://moodledev.io/general/releases/5.3)
- [Paquete oficial](https://download.moodle.org/releases/latest/)
- [Nginx y enrutamiento](https://docs.moodle.org/503/en/Nginx)
- [Instalación CLI](https://docs.moodle.org/503/en/Administration_via_command_line)
- [Repositorio APT de MariaDB](https://mariadb.com/docs/server/server-management/install-and-upgrade-mariadb/installing-mariadb/binary-packages/installing-mariadb-deb-files)
