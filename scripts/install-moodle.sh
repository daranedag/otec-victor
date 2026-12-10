#!/usr/bin/env bash
# Instalacion nueva de Moodle para VYRCAP/Ubuntu 24.04 LTS.
# Ejecutar como root en la VPS, no en el equipo Windows.
set -Eeuo pipefail
umask 077

readonly DOMAIN='aula.vyrcap.cl'
readonly EXPECTED_IP='104.249.136.131'
readonly MOODLE_VERSION='5.3.2'
readonly MOODLE_URL='https://download.moodle.org/download.php/direct/stable503/moodle-5.3.2.tgz'
readonly MOODLE_SHA256='69ba3599264548129277efa3cc1a728c866d05e6ed67d810b4c04f2986b6d9ce'
readonly MARIADB_FINGERPRINT='177F4010FE56CA3336300305F1656F24C74CD1D8'
readonly MOODLE_DIR='/srv/moodle'
readonly DATA_DIR='/var/lib/moodledata'
readonly DB_NAME='moodle'
readonly DB_USER='moodle'
readonly ADMIN_USER='adminvyrcap'
readonly ADMIN_FILE='/root/vyrcap-moodle-admin.txt'
readonly NGINX_SITE='/etc/nginx/sites-available/vyrcap-moodle'
readonly NGINX_LINK='/etc/nginx/sites-enabled/vyrcap-moodle'
readonly ACME_DIR='/var/www/vyrcap-acme'
readonly BACKUP_ROOT='/var/backups/vyrcap-moodle'

step() { printf '\n==> %s\n' "$*"; }
die() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }
trap 'printf "\nERROR en linea %s. No vuelvas a ejecutar el instalador sin revisar el estado parcial. Comparte el error sin contrasenas.\n" "$LINENO" >&2' ERR

if [[ "${1:-}" == '--help' ]]; then
    printf 'Uso: bash install-moodle.sh [correo_administrador]\n'
    exit 0
fi
[[ $# -le 1 ]] || die 'Solo se admite un correo de administrador como argumento.'
[[ $EUID -eq 0 ]] || die 'Ejecuta el script como root en Ubuntu.'
[[ -r /etc/os-release ]] || die 'No se encontro /etc/os-release.'
# shellcheck source=/dev/null
. /etc/os-release
[[ "$ID" == ubuntu && "$VERSION_ID" == 24.04 ]] || die 'Requiere Ubuntu 24.04 LTS.'
[[ "$(getconf LONG_BIT)" == 64 ]] || die 'Se requiere arquitectura de 64 bits.'

step 'Verificando VPS nueva y DNS'
for path in "$MOODLE_DIR" "$DATA_DIR" "$ADMIN_FILE" "$NGINX_SITE" "$NGINX_LINK" \
    '/etc/apt/sources.list.d/vyrcap-mariadb.sources' '/etc/apt/keyrings/vyrcap-mariadb.gpg' \
    '/usr/local/sbin/vyrcap-moodle-backup' "$BACKUP_ROOT" \
    '/etc/systemd/system/vyrcap-moodle-cron.service' '/etc/systemd/system/vyrcap-moodle-backup.service'; do
    [[ ! -e "$path" && ! -L "$path" ]] || die "Ya existe $path. No se sobrescribiran instalaciones previas."
done
for package in mariadb-server mysql-server nginx redis-server; do
    status="$(dpkg-query -W -f='${db:Status-Status}' "$package" 2>/dev/null || true)"
    [[ "$status" != installed ]] || die "Ya existe $package. Revisar manualmente antes de continuar."
done
[[ -z "$(ss -H -lnt '( sport = :80 or sport = :443 or sport = :3306 or sport = :6379 )')" ]] || die 'Hay un servicio usando un puerto necesario.'
resolved="$(getent ahostsv4 "$DOMAIN" | awk '{print $1}' | sort -u || true)"
[[ "$resolved" == "$EXPECTED_IP" ]] || die "El DNS de $DOMAIN aun no resuelve exclusivamente a $EXPECTED_IP (obtenido: ${resolved:-sin respuesta}). Espera la propagacion."
free_kb="$(df -Pk / | awk 'NR==2 {print $4}')"
(( free_kb >= 15 * 1024 * 1024 )) || die 'Se requieren al menos 15 GiB libres para esta instalacion.'

ADMIN_EMAIL="${1:-}"
if [[ -z "$ADMIN_EMAIL" ]]; then
    read -r -p 'Correo de administracion de Moodle y certificados TLS: ' ADMIN_EMAIL
fi
[[ "$ADMIN_EMAIL" =~ ^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$ ]] || die 'Correo invalido.'
printf 'Se instalara Moodle %s LTS en https://%s, con certificados gratuitos de Let\x27s Encrypt.\n' "$MOODLE_VERSION" "$DOMAIN"
printf 'El correo se usara en Moodle y se enviara a Let\x27s Encrypt para el registro ACME.\n'
printf 'Se habilitara UFW conservando SSH y permitiendo HTTP/HTTPS; no se modificara el acceso root.\n'
printf 'Los respaldos locales se conservaran aproximadamente 7 dias; los respaldos mas antiguos creados por esta tarea se eliminaran.\n'
printf 'La instalacion acepta la licencia GPL de Moodle y los terminos de Let\x27s Encrypt.\n'
read -r -p 'Escribe INSTALAR para continuar: ' confirmation
[[ "$confirmation" == INSTALAR ]] || die 'Instalacion cancelada sin cambios.'

WORK="$(mktemp -d /var/tmp/vyrcap-moodle.XXXXXXXX)"
# Solo elimina el directorio temporal creado por este proceso.
trap 'rm -rf -- "$WORK"' EXIT
export DEBIAN_FRONTEND=noninteractive
export NEEDRESTART_MODE=l

step 'Instalando dependencias y configurando repositorio firmado de MariaDB 11.4'
# Los scripts de instalacion de paquetes esperan una umask de sistema normal.
umask 022
apt-get update
apt-get install -y --no-install-recommends ca-certificates curl gnupg openssl ufw
install -d -m 0700 "$WORK/gnupg"
curl --fail --silent --show-error --location --retry 3 --proto '=https' --proto-redir '=https' \
    'https://mariadb.org/mariadb_release_signing_key.pgp' -o "$WORK/mariadb.pgp"
gpg --batch --homedir "$WORK/gnupg" --import "$WORK/mariadb.pgp"
gpg --batch --homedir "$WORK/gnupg" --export "$MARIADB_FINGERPRINT" > "$WORK/mariadb.gpg"
[[ -s "$WORK/mariadb.gpg" ]] || die 'La clave del repositorio MariaDB no coincide con la huella oficial.'
install -d -m 0755 /etc/apt/keyrings
install -m 0644 "$WORK/mariadb.gpg" /etc/apt/keyrings/vyrcap-mariadb.gpg
cat > "$WORK/mariadb.sources" <<'EOF'
Types: deb
URIs: https://deb.mariadb.org/11.4/ubuntu
Suites: noble
Components: main
Signed-By: /etc/apt/keyrings/vyrcap-mariadb.gpg
EOF
install -m 0644 "$WORK/mariadb.sources" /etc/apt/sources.list.d/vyrcap-mariadb.sources
apt-get update
apt-get install -y --no-install-recommends \
    nginx mariadb-server mariadb-client redis-server certbot fail2ban python3-systemd \
    php8.3-cli php8.3-fpm php8.3-common php8.3-mysql php8.3-curl \
    php8.3-gd php8.3-intl php8.3-mbstring php8.3-xml php8.3-zip \
    php8.3-soap php8.3-redis php8.3-bcmath php8.3-opcache
umask 077
systemctl enable --now nginx mariadb redis-server php8.3-fpm
db_version="$(mariadb --protocol=socket -NBe 'SELECT VERSION()')"
[[ "$db_version" == 11.4.* ]] || die "MariaDB inesperado: $db_version (se requiere 11.4)."
php8.3 -r 'foreach (["sodium","mysqli","curl","gd","intl","mbstring","xml","zip","redis"] as $ext) { if (!extension_loaded($ext)) { fwrite(STDERR,"Falta extension PHP: $ext\n"); exit(1); } }'

step 'Firewall: preservando el puerto de la sesion SSH actual'
ssh_port=22
if [[ -n "${SSH_CONNECTION:-}" ]]; then
    read -r _client_ip _client_port _server_ip ssh_port <<< "$SSH_CONNECTION"
fi
[[ "$ssh_port" =~ ^[0-9]+$ ]] && (( ssh_port >= 1 && ssh_port <= 65535 )) || die 'No se pudo determinar el puerto SSH.'
ufw allow "${ssh_port}/tcp" comment 'SSH administrativo'
ufw allow 80/tcp comment 'HTTP ACME y redireccion'
ufw allow 443/tcp comment 'Moodle HTTPS'
if LC_ALL=C ufw status | grep -q '^Status: inactive'; then
    ufw default deny incoming
    ufw default allow outgoing
    ufw --force enable
fi

step 'Configurando el desafio ACME; Moodle aun no se expone'
install -d -m 0755 "$ACME_DIR" "$ACME_DIR/.well-known" "$ACME_DIR/.well-known/acme-challenge"
cat > "$WORK/nginx-acme.conf" <<'NGINX'
server {
    listen 80;
    listen [::]:80;
    server_name @DOMAIN@;
    server_tokens off;
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/vyrcap-acme;
        default_type text/plain;
        try_files $uri =404;
    }
    location / { return 503; }
}
NGINX
sed "s/@DOMAIN@/$DOMAIN/g" "$WORK/nginx-acme.conf" > "$WORK/nginx-rendered.conf"
install -m 0644 "$WORK/nginx-rendered.conf" "$NGINX_SITE"
ln -s "$NGINX_SITE" "$NGINX_LINK"
if [[ -L /etc/nginx/sites-enabled/default && "$(readlink -f /etc/nginx/sites-enabled/default)" == /etc/nginx/sites-available/default ]]; then
    unlink /etc/nginx/sites-enabled/default
fi
nginx -t
systemctl reload nginx
(umask 022; certbot certonly --webroot --webroot-path "$ACME_DIR" --cert-name "$DOMAIN" \
    --domain "$DOMAIN" --email "$ADMIN_EMAIL" --agree-tos --no-eff-email --non-interactive)
install -d -m 0755 /etc/letsencrypt/renewal-hooks/deploy
printf '#!/bin/sh\nsystemctl reload nginx\n' > "$WORK/reload-nginx"
install -m 0755 "$WORK/reload-nginx" /etc/letsencrypt/renewal-hooks/deploy/vyrcap-reload-nginx
systemctl enable --now certbot.timer

step 'Ajustando PHP, MariaDB y proteccion SSH'
cat > "$WORK/php.ini" <<'INI'
memory_limit = 256M
max_input_vars = 5000
max_execution_time = 180
max_input_time = 180
upload_max_filesize = 128M
post_max_size = 140M
expose_php = Off
display_errors = Off
log_errors = On
opcache.enable = 1
opcache.memory_consumption = 192
opcache.max_accelerated_files = 25000
INI
install -m 0644 "$WORK/php.ini" /etc/php/8.3/mods-available/vyrcap-moodle.ini
phpenmod -v 8.3 vyrcap-moodle
cat > "$WORK/fpm.conf" <<'INI'
[www]
pm.max_children = 12
pm.start_servers = 3
pm.min_spare_servers = 2
pm.max_spare_servers = 5
pm.max_requests = 500
request_terminate_timeout = 300s
INI
install -m 0644 "$WORK/fpm.conf" /etc/php/8.3/fpm/pool.d/zz-vyrcap-moodle.conf
php-fpm8.3 -t
systemctl restart php8.3-fpm
cat > "$WORK/mariadb.cnf" <<'INI'
[mariadb]
bind-address = 127.0.0.1
character-set-server = utf8mb4
collation-server = utf8mb4_unicode_ci
innodb_buffer_pool_size = 1G
max_connections = 80
max_allowed_packet = 64M
INI
install -m 0644 "$WORK/mariadb.cnf" /etc/mysql/mariadb.conf.d/99-vyrcap-moodle.cnf
systemctl restart mariadb
redis-cli ping | grep -qx PONG
redis_bind="$(redis-cli --raw CONFIG GET bind | tail -n 1)"
[[ "$redis_bind" == '127.0.0.1' || "$redis_bind" == '127.0.0.1 -::1' || "$redis_bind" == '127.0.0.1 ::1' ]] || die "Redis no esta restringido a loopback: $redis_bind"
cat > "$WORK/fail2ban.conf" <<EOF
[sshd]
enabled = true
backend = systemd
port = $ssh_port
bantime = 15m
findtime = 10m
maxretry = 6
EOF
install -m 0644 "$WORK/fail2ban.conf" /etc/fail2ban/jail.d/vyrcap-sshd.local
systemctl enable --now fail2ban
systemctl restart fail2ban

step 'Descargando Moodle oficial y comprobando SHA-256'
curl --fail --silent --show-error --location --retry 3 --proto '=https' --proto-redir '=https' \
    "$MOODLE_URL" -o "$WORK/moodle.tgz"
printf '%s  %s\n' "$MOODLE_SHA256" "$WORK/moodle.tgz" | sha256sum -c -
install -d -m 0755 "$MOODLE_DIR"
tar -xzf "$WORK/moodle.tgz" --strip-components=1 --no-same-owner -C "$MOODLE_DIR"
[[ -f "$MOODLE_DIR/public/index.php" ]] || die 'El paquete no contiene el directorio public de Moodle 5.3.'
chown -R root:www-data "$MOODLE_DIR"
chmod -R a+rX,go-w "$MOODLE_DIR"
install -d -o www-data -g www-data -m 0750 "$DATA_DIR"
if [[ -f "$MOODLE_DIR/admin/cli/install.php" ]]; then
    CLI_DIR="$MOODLE_DIR/admin/cli"
elif [[ -f "$MOODLE_DIR/public/admin/cli/install.php" ]]; then
    CLI_DIR="$MOODLE_DIR/public/admin/cli"
else
    die 'No se encontro el instalador CLI de Moodle.'
fi
[[ -f "$CLI_DIR/cron.php" ]] || die 'No se encontro el cron CLI de Moodle.'

step 'Creando base de datos aislada y usuario tecnico local'
DB_PASS="$(openssl rand -hex 32)"
ADMIN_PASS="Aa1!$(openssl rand -hex 20)"
mariadb --protocol=socket <<SQL
CREATE DATABASE \`$DB_NAME\` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASS';
GRANT ALL PRIVILEGES ON \`$DB_NAME\`.* TO '$DB_USER'@'localhost';
SQL
printf 'URL: https://%s\nUsuario: %s\nContrasena inicial: %s\nCorreo: %s\n' \
    "$DOMAIN" "$ADMIN_USER" "$ADMIN_PASS" "$ADMIN_EMAIL" > "$ADMIN_FILE"
chmod 0600 "$ADMIN_FILE"

step 'Instalando Moodle en espanol (puede tardar varios minutos)'
# Solo el directorio padre necesita ser temporalmente escribible para config.php.
cd "$MOODLE_DIR"
cli_help="$(runuser -u www-data -- /usr/bin/php8.3 "$CLI_DIR/install.php" --help)"
cli_optional=()
if [[ "$cli_help" == *'--dbcollation'* ]]; then cli_optional+=(--dbcollation=utf8mb4_unicode_ci); fi
if [[ "$cli_help" == *'--supportemail'* ]]; then cli_optional+=(--supportemail="$ADMIN_EMAIL"); fi
chown www-data:www-data "$MOODLE_DIR"
if ! runuser -u www-data -- /usr/bin/php8.3 -d memory_limit=512M "$CLI_DIR/install.php" \
    --non-interactive --agree-license --lang=es --wwwroot="https://$DOMAIN" \
    --dataroot="$DATA_DIR" --dbtype=mariadb --dbhost=localhost --dbname="$DB_NAME" \
    --dbuser="$DB_USER" --dbpass="$DB_PASS" --prefix=mdl_ \
    --fullname='VYRCAP - Aula virtual' --shortname=VYRCAP \
    --adminuser="$ADMIN_USER" --adminpass="$ADMIN_PASS" --adminemail="$ADMIN_EMAIL" "${cli_optional[@]}"; then
    chown root:www-data "$MOODLE_DIR"
    if [[ -f "$MOODLE_DIR/config.php" ]]; then
        chown root:www-data "$MOODLE_DIR/config.php"
        chmod 0640 "$MOODLE_DIR/config.php"
    fi
    die 'La instalacion CLI de Moodle fallo; no se publicara el sitio.'
fi
unset DB_PASS ADMIN_PASS
chown -R root:www-data "$MOODLE_DIR"
chmod -R go-w "$MOODLE_DIR"
[[ -f "$MOODLE_DIR/config.php" ]] || die 'No se genero config.php.'
chmod 0640 "$MOODLE_DIR/config.php"

# Configurar sesiones Redis antes de cargar lib/setup.php. El servidor Redis
# de Ubuntu escucha en loopback; no abrir el puerto 6379 en el firewall.
python3 - "$MOODLE_DIR/config.php" <<'PY'
import re
import sys
from pathlib import Path

path = Path(sys.argv[1])
content = path.read_text()
match = re.search(r"(?m)^\s*require_once\b[^\n]*setup\.php[^\n]*", content)
if not match:
    raise SystemExit("No se encontro la carga de setup.php en config.php")
redis = r"""
$CFG->session_handler_class = '\\core\\session\\redis';
$CFG->session_redis_host = '127.0.0.1';
$CFG->session_redis_port = 6379;
$CFG->session_redis_database = 0;
$CFG->session_redis_prefix = 'vyrcap_moodle_';
$CFG->session_redis_acquire_lock_timeout = 120;
$CFG->session_redis_lock_expire = 7200;
"""
path.write_text(content[:match.start()] + "\n" + redis + "\n" + content[match.start():])
PY
php8.3 -l "$MOODLE_DIR/config.php"

step 'Publicando exclusivamente /public mediante HTTPS'
cat > "$WORK/nginx-moodle.conf" <<'NGINX'
server {
    listen 80;
    listen [::]:80;
    server_name @DOMAIN@;
    server_tokens off;
    location ^~ /.well-known/acme-challenge/ {
        root /var/www/vyrcap-acme;
        default_type text/plain;
        try_files $uri =404;
    }
    location / { return 301 https://@DOMAIN@$request_uri; }
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name @DOMAIN@;
    root /srv/moodle/public;
    index index.php;
    server_tokens off;
    ssl_certificate /etc/letsencrypt/live/@DOMAIN@/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/@DOMAIN@/privkey.pem;
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_session_cache shared:vyrcap_moodle_tls:10m;
    client_max_body_size 140m;
    add_header X-Content-Type-Options nosniff always;

    location ~ /\.(?!well-known/) { deny all; }
    location ~ /(?:composer\.(?:json|lock)|package(?:-lock)?\.json|phpunit\.xml(?:\.dist)?|config\.php)$ { deny all; }
    location / { try_files $uri $uri/ /r.php$is_args$args; }
    location ~ \.php(/|$) {
        fastcgi_split_path_info ^(.+\.php)(/.*)$;
        set $path_info $fastcgi_path_info;
        try_files $fastcgi_script_name $fastcgi_script_name/ /r.php$is_args$args;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
        include fastcgi_params;
        fastcgi_param PATH_INFO $path_info;
        fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
        fastcgi_param DOCUMENT_ROOT $realpath_root;
        fastcgi_read_timeout 300s;
    }
}
NGINX
sed "s/@DOMAIN@/$DOMAIN/g" "$WORK/nginx-moodle.conf" > "$WORK/nginx-rendered.conf"
install -m 0644 "$WORK/nginx-rendered.conf" "$NGINX_SITE"
nginx -t
systemctl reload nginx

step 'Programando cron de Moodle cada minuto'
cat > "$WORK/cron.service" <<EOF
[Unit]
Description=VYRCAP Moodle cron
After=mariadb.service redis-server.service

[Service]
Type=oneshot
User=www-data
Group=www-data
WorkingDirectory=$MOODLE_DIR
ExecStart=/usr/bin/php8.3 -d memory_limit=512M $CLI_DIR/cron.php
TimeoutStartSec=infinity
EOF
cat > "$WORK/cron.timer" <<'EOF'
[Unit]
Description=Ejecutar cron Moodle cada minuto

[Timer]
OnCalendar=minutely
AccuracySec=1s
Persistent=true

[Install]
WantedBy=timers.target
EOF
install -m 0644 "$WORK/cron.service" /etc/systemd/system/vyrcap-moodle-cron.service
install -m 0644 "$WORK/cron.timer" /etc/systemd/system/vyrcap-moodle-cron.timer

step 'Programando respaldos locales diarios (retencion de 7 dias)'
install -d -m 0700 "$BACKUP_ROOT"
cat > "$WORK/backup.sh" <<'BACKUP'
#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
root=/var/backups/vyrcap-moodle
stamp="$(date -u +%FT%H%M%SZ)"
exec 9>"$root/.lock"
flock -n 9 || exit 0
free="$(df -PB1 "$root" | awk 'NR==2 {print $4}')"
files="$(du -sb /srv/moodle /var/lib/moodledata | awk '{s+=$1} END {printf "%.0f\n", s}')"
db="$(mariadb --protocol=socket -NBe "SELECT COALESCE(SUM(data_length+index_length),0) FROM information_schema.tables WHERE table_schema='moodle'")"
(( free > files + db * 2 + 5 * 1024 * 1024 * 1024 )) || { echo 'Espacio insuficiente para respaldo seguro' >&2; exit 1; }
stage="$(mktemp -d "$root/.partial.XXXXXXXX")"
trap 'rm -rf -- "$stage"' EXIT
mariadb-dump --protocol=socket --single-transaction --quick --skip-lock-tables \
    --routines --events --triggers moodle | gzip -1 > "$stage/moodle.sql.gz"
tar -C / --exclude='var/lib/moodledata/cache' --exclude='var/lib/moodledata/localcache' \
    --exclude='var/lib/moodledata/temp' --exclude='var/lib/moodledata/trashdir' \
    --exclude='var/lib/moodledata/sessions' -czf "$stage/files.tar.gz" srv/moodle var/lib/moodledata
gzip -t "$stage/moodle.sql.gz" "$stage/files.tar.gz"
(cd "$stage" && sha256sum moodle.sql.gz files.tar.gz > SHA256SUMS)
mv -- "$stage" "$root/backup-$stamp"
trap - EXIT
# Eliminar exclusivamente respaldos completos creados por esta tarea.
find "$root" -mindepth 1 -maxdepth 1 -type d -name 'backup-20??-??-??T??????Z' -mtime +7 -exec rm -rf -- {} +
echo "Respaldo completado: $root/backup-$stamp"
BACKUP
install -m 0750 "$WORK/backup.sh" /usr/local/sbin/vyrcap-moodle-backup
cat > "$WORK/backup.service" <<'EOF'
[Unit]
Description=Respaldo local de VYRCAP Moodle
After=mariadb.service

[Service]
Type=oneshot
ExecStart=/usr/local/sbin/vyrcap-moodle-backup
EOF
cat > "$WORK/backup.timer" <<'EOF'
[Unit]
Description=Respaldo diario VYRCAP Moodle

[Timer]
OnCalendar=*-*-* 04:00:00 UTC
Persistent=true

[Install]
WantedBy=timers.target
EOF
install -m 0644 "$WORK/backup.service" /etc/systemd/system/vyrcap-moodle-backup.service
install -m 0644 "$WORK/backup.timer" /etc/systemd/system/vyrcap-moodle-backup.timer
systemctl daemon-reload
systemctl enable --now vyrcap-moodle-cron.timer vyrcap-moodle-backup.timer

step 'Comprobaciones finales'
for service in nginx mariadb redis-server php8.3-fpm fail2ban certbot.timer vyrcap-moodle-cron.timer vyrcap-moodle-backup.timer; do
    systemctl is-active --quiet "$service" || die "Servicio inactivo: $service"
done
curl --fail --silent --show-error --max-time 30 --resolve "$DOMAIN:443:127.0.0.1" \
    -o /dev/null "https://$DOMAIN/login/index.php"
systemctl start --no-block vyrcap-moodle-cron.service
systemctl start --no-block vyrcap-moodle-backup.service
ufw status
printf '\nMoodle %s instalado en https://%s\n' "$MOODLE_VERSION" "$DOMAIN"
printf 'Usuario administrador: %s\n' "$ADMIN_USER"
printf 'Consulta la contrasena inicial localmente con: cat %s\n' "$ADMIN_FILE"
printf 'Cambia esa contrasena al iniciar sesion y elimina el archivo inicial cuando ya no sea necesario. No lo compartas.\n'
printf 'Pendientes antes de produccion: respaldos externos y prueba de restauracion, correo SMTP y Web Services REST.\n'
