#!/usr/bin/env bash
# Diagnóstico de autorización Moodle. No cambia roles, servicios ni credenciales.
set -Eeuo pipefail
umask 077
[[ $EUID -eq 0 ]] || { echo 'Ejecutar como root en la VPS.' >&2; exit 1; }
readonly ENV_FILE='/root/vyrcap-moodle-integration.env'
[[ -r "$ENV_FILE" && -r /srv/moodle/config.php ]] || { echo 'No se encuentra Moodle o el archivo privado de integración.' >&2; exit 1; }
php_bin="$(command -v php8.3 || command -v php)"
token="$(sed -n 's/^MOODLE_TOKEN=//p' "$ENV_FILE")"
[[ "$token" =~ ^[A-Za-z0-9_-]+$ ]] || { echo 'El token del archivo privado no tiene el formato esperado.' >&2; exit 1; }
work="$(mktemp -d /tmp/vyrcap-moodle-access.XXXXXXXX)"
trap 'rm -f -- "$work/diagnose.php"; rmdir -- "$work"' EXIT
chgrp www-data "$work"
chmod 0750 "$work"
cat > "$work/diagnose.php" <<'PHP'
<?php
// El token entra por stdin, no por argumentos ni variables del proceso.
$token = trim(stream_get_contents(STDIN));
define('CLI_SCRIPT', true);
require '/srv/moodle/config.php';
require_once $CFG->dirroot . '/webservice/lib.php';

$shortname = 'vyrcap_integration';
$system = context_system::instance();
$now = time();
$issues = [];
function check_vyrcap(string $label, bool $ok): void {
    global $issues;
    printf("%s %s\n", $ok ? '[OK]' : '[ERROR]', $label);
    if (!$ok) $issues[] = $label;
}

echo "Configuración efectiva de Moodle\n";
check_vyrcap('Web Services habilitados', !empty($CFG->enablewebservices));
$protocols = array_map('trim', explode(',', (string)($CFG->webserviceprotocols ?? '')));
check_vyrcap('REST habilitado', in_array('rest', $protocols, true));
check_vyrcap('Fuera del modo mantenimiento', empty($CFG->maintenance_enabled));

$service = $DB->get_record('external_services', ['shortname' => $shortname]);
$user = $DB->get_record('user', ['username' => $shortname, 'mnethostid' => $CFG->mnet_localhost_id]);
$role = $DB->get_record('role', ['shortname' => $shortname]);
check_vyrcap('Servicio técnico presente', (bool)$service);
check_vyrcap('Usuario técnico presente', (bool)$user);
check_vyrcap('Rol técnico presente', (bool)$role);
if (!$service || !$user || !$role) exit(1);

echo "\nEstado de usuario y servicio\n";
check_vyrcap('Servicio habilitado', !empty($service->enabled));
check_vyrcap('Servicio restringido a usuarios autorizados', !empty($service->restrictedusers));
check_vyrcap('Cuenta confirmada, no suspendida ni eliminada', !empty($user->confirmed) && empty($user->suspended) && empty($user->deleted));
check_vyrcap('Cuenta de autenticación manual', $user->auth === 'manual');
check_vyrcap('Cuenta sin rol administrador', !is_siteadmin($user->id));
$assignment = $DB->record_exists('role_assignments', ['roleid' => $role->id, 'userid' => $user->id, 'contextid' => $system->id]);
check_vyrcap('Rol técnico asignado en contexto de sistema', $assignment);
$cap = $DB->get_record('role_capabilities', ['roleid' => $role->id, 'capability' => 'webservice/rest:use', 'contextid' => $system->id]);
check_vyrcap('Permiso REST explícito en el rol', $cap && (int)$cap->permission === CAP_ALLOW);
check_vyrcap('Permiso REST efectivo del usuario', has_capability('webservice/rest:use', $system, $user->id));
$requiredcapability = (string)($service->requiredcapability ?? '');
check_vyrcap('Capacidad requerida por el servicio disponible', $requiredcapability === '' || has_capability($requiredcapability, $system, $user->id));
$allowed = $DB->get_record('external_services_users', ['externalserviceid' => $service->id, 'userid' => $user->id]);
check_vyrcap('Usuario autorizado en el servicio', (bool)$allowed);
if ($allowed) {
    check_vyrcap('Autorización vigente', empty($allowed->validuntil) || $allowed->validuntil > $now);
    check_vyrcap('Autorización sin restricción IP', empty($allowed->iprestriction));
}
check_vyrcap('Función core_webservice_get_site_info incluida en el servicio', $DB->record_exists('external_services_functions', ['externalserviceid' => $service->id, 'functionname' => 'core_webservice_get_site_info']));

echo "\nToken existente\n";
// No se imprime el registro ni el valor del token.
$record = $DB->get_record('external_tokens', ['token' => $token]);
check_vyrcap('El token del archivo existe en Moodle', (bool)$record);
if ($record) {
    check_vyrcap('Token asociado al usuario técnico', (int)$record->userid === (int)$user->id);
    check_vyrcap('Token asociado al servicio correcto', (int)$record->externalserviceid === (int)$service->id);
    check_vyrcap('Tipo de token permanente', (int)$record->tokentype === EXTERNAL_TOKEN_PERMANENT);
    check_vyrcap('Contexto del token de sistema', (int)$record->contextid === (int)$system->id);
    check_vyrcap('Token vigente', empty($record->validuntil) || $record->validuntil > $now);
    check_vyrcap('Token sin restricción IP', empty($record->iprestriction));
    check_vyrcap('Token independiente de sesión de navegador', empty($record->sid));
}

if ($issues) {
    echo "\nHay comprobaciones de autorización que fallaron. No se modificó Moodle.\n";
    exit(1);
}
echo "\nComprobaciones internas correctas; falta verificar el motivo exacto del rechazo HTTP.\n";
// Emula las dos comprobaciones del servidor REST sin ejecutar ninguna función
// del servicio. Solo si el archivo contiene el token vigente del usuario y
// del servicio esperados. Puede actualizar la fecha de último acceso del token.
// No activar depuración global ni mostrar excepciones completas.
require_once $CFG->dirroot . '/webservice/rest/locallib.php';
$_SERVER['REMOTE_ADDR'] = '127.0.0.1';
try {
    $server = new class(WEBSERVICE_AUTHMETHOD_PERMANENT_TOKEN) extends webservice_rest_server {
        public function diagnose(string $token): void {
            $this->token = $token;
            $this->functionname = 'core_webservice_get_site_info';
            $this->authenticate_user();
            echo "[OK] Autenticación del servidor REST (CLI)\n";
            $this->load_function_info();
            echo "[OK] Función REST autorizada (CLI)\n";
        }
    };
    $server->diagnose($token);
} catch (Throwable $e) {
    $errorcode = (string)($e->errorcode ?? '');
    $detail = (string)($e->debuginfo ?? '');
    // Clasificar el detalle interno sin imprimirlo ni revelar datos del usuario.
    $text = strtolower($detail . ' ' . $e->getMessage());
    $reason = match (true) {
        str_contains($text, 'webservice/rest:use') => 'Permiso de protocolo REST',
        str_contains($text, 'not enabled') || str_contains($text, 'not available') => 'Servicio o protocolo no habilitado',
        str_contains($text, 'not allowed for this service') || str_contains($text, 'allowed users') => 'Usuario no autorizado en el servicio',
        str_contains($text, 'access to the function') => 'Función no autorizada por el servicio',
        str_contains($text, 'expired') => 'Token o autorización caducados',
        str_contains($text, 'capability') => 'Permiso requerido insuficiente',
        str_contains($text, 'session') => 'Restricción de sesión',
        str_contains($text, 'ip') && str_contains($text, 'restrict') => 'Restricción de IP',
        default => 'Otra comprobación del servidor REST',
    };
    $safeCode = preg_match('/^[a-zA-Z0-9_-]{1,80}$/', $errorcode) && !str_contains($errorcode, $token) ? $errorcode : '(sin código público)';
    printf("[ERROR] Autorización REST (CLI): %s / %s\n", $safeCode, $reason);
    exit(1);
}
echo "\nEl token y la función pasan las comprobaciones CLI. Comparar la configuración efectiva de PHP-FPM y caché de Moodle.\n";
PHP
chgrp www-data "$work/diagnose.php"
chmod 0640 "$work/diagnose.php"
"$php_bin" -l "$work/diagnose.php"
printf '%s\n' "$token" | runuser -u www-data -- "$php_bin" "$work/diagnose.php"
unset token
