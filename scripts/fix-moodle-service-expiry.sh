#!/usr/bin/env bash
# Corrige la comparación de fecha de Moodle 5.3 para el usuario técnico ya creado.
# No edita el código de Moodle, no regenera el token y no amplía sus capacidades.
set -Eeuo pipefail
umask 077
[[ $EUID -eq 0 ]] || { echo 'Ejecutar como root en la VPS.' >&2; exit 1; }
mode="${1:---apply}"
[[ $# -le 1 && ( "$mode" == --check || "$mode" == --apply ) ]] || { echo 'Uso: bash fix-moodle-service-expiry.sh [--check|--apply]' >&2; exit 1; }
readonly ENV_FILE='/root/vyrcap-moodle-integration.env'
[[ -r "$ENV_FILE" && -r /srv/moodle/config.php ]] || { echo 'No se encuentra la configuración existente.' >&2; exit 1; }
php_bin="$(command -v php8.3 || command -v php)"
token="$(sed -n 's/^MOODLE_TOKEN=//p' "$ENV_FILE")"
[[ "$token" =~ ^[A-Za-z0-9_-]+$ ]] || { echo 'Token privado inválido.' >&2; exit 1; }
work="$(mktemp -d /tmp/vyrcap-moodle-expiry.XXXXXXXX)"
trap 'rm -f -- "$work/fix.php"; rmdir -- "$work"' EXIT
chgrp www-data "$work"
chmod 0750 "$work"
cat > "$work/fix.php" <<'PHP'
<?php
$token = trim(stream_get_contents(STDIN));
define('CLI_SCRIPT', true);
require '/srv/moodle/config.php';
require_once $CFG->dirroot . '/webservice/lib.php';

function vyrcap_abort(string $message): never { fwrite(STDERR, 'ERROR: ' . $message . PHP_EOL); exit(1); }
$mode = $argv[1] ?? '--check';
if (rtrim($CFG->wwwroot, '/') !== 'https://aula.vyrcap.cl') vyrcap_abort('Esta no es la instalación esperada.');

// Confirmar el defecto en el código realmente instalado, no únicamente su versión.
$method = new ReflectionMethod('webservice_base_server', 'load_function_info');
$source = file($method->getFileName());
if ($source === false) vyrcap_abort('No se pudo inspeccionar el código de autorización.');
$function = implode('', array_slice($source, $method->getStartLine() - 1, $method->getEndLine() - $method->getStartLine() + 1));
if (!preg_match('/\bsu\.validuntil\s*<\s*:now\b/', $function)) {
    vyrcap_abort('La comparación invertida no está presente en esta versión instalada. No se aplicará la corrección.');
}
echo "[OK] Confirmado el defecto de comparación de fecha en load_function_info().\n";

$system = context_system::instance();
$service = $DB->get_record('external_services', ['shortname' => 'vyrcap_integration']);
$user = $DB->get_record('user', ['username' => 'vyrcap_integration', 'mnethostid' => $CFG->mnet_localhost_id]);
if (!$service || !$user || !empty($user->deleted) || !empty($user->suspended) || empty($user->confirmed) || is_siteadmin($user->id)) {
    vyrcap_abort('No se pudo confirmar la cuenta técnica no administrativa.');
}
if (empty($service->enabled) || empty($service->restrictedusers) || $service->requiredcapability !== 'webservice/rest:use' || !has_capability('webservice/rest:use', $system, $user->id)) {
    vyrcap_abort('El servicio no tiene las restricciones y permisos esperados.');
}
if (has_capability('moodle/webservice:createtoken', $system, $user->id)) {
    vyrcap_abort('La cuenta puede generar sus propios tokens; no se eliminará el límite de su autorización.');
}
$stored = $DB->get_record('external_tokens', ['token' => $token]);
if (!$stored || (int)$stored->userid !== (int)$user->id || (int)$stored->externalserviceid !== (int)$service->id || (int)$stored->contextid !== (int)$system->id || (int)$stored->tokentype !== EXTERNAL_TOKEN_PERMANENT || empty($stored->validuntil) || $stored->validuntil <= time() || !empty($stored->sid)) {
    vyrcap_abort('El token existente no cumple las condiciones de seguridad esperadas.');
}
$allowed = $DB->get_record('external_services_users', ['externalserviceid' => $service->id, 'userid' => $user->id]);
if (!$allowed) vyrcap_abort('No existe la autorización del usuario técnico.');
printf("[OK] Token vigente hasta %s UTC; no se modificará.\n", gmdate('Y-m-d H:i:s', $stored->validuntil));

// No ampliar el acceso de otros tokens de esta cuenta. Solo aceptar el límite
// que el instalador original fijó de manera idéntica en usuario y token.
$tokens = $DB->get_records('external_tokens', ['userid' => $user->id, 'externalserviceid' => $service->id], '', 'id,validuntil');
foreach ($tokens as $other) {
    if (empty($other->validuntil) || $other->validuntil > $stored->validuntil) {
        vyrcap_abort('Existe otro token sin vencimiento o con una vigencia mayor. No se aplicará la corrección.');
    }
}
if ($allowed->validuntil === null) {
    echo "La autorización ya tiene el valor compatible. No hay cambios que realizar.\n";
    exit(0);
}
if ((int)$allowed->validuntil !== (int)$stored->validuntil) {
    vyrcap_abort('La autorización tiene una fecha distinta de la del token. No se cambiará una restricción independiente.');
}
printf("[OK] La autorización y el token tienen la misma fecha: %s UTC.\n", gmdate('Y-m-d H:i:s', $allowed->validuntil));
echo "Se requiere dejar sin fecha la autorización de este usuario, conservando la caducidad efectiva del token.\n";
if ($mode === '--check') exit(0);
if ($mode !== '--apply') vyrcap_abort('Modo inválido.');

$tx = $DB->start_delegated_transaction();
try {
    // NULL es la representación documentada de una autorización sin plazo
    // separado. Esta actualización afecta exclusivamente a la relación técnica.
    $DB->set_field('external_services_users', 'validuntil', null, [
        'id' => $allowed->id, 'externalserviceid' => $service->id,
        'userid' => $user->id, 'validuntil' => $allowed->validuntil,
    ]);
    $updated = $DB->get_record('external_services_users', ['id' => $allowed->id], '*', MUST_EXIST);
    $unchanged = $DB->get_record('external_tokens', ['id' => $stored->id], 'id,validuntil', MUST_EXIST);
    if ($updated->validuntil !== null || (int)$unchanged->validuntil !== (int)$stored->validuntil) {
        throw new RuntimeException('No se pudo confirmar la corrección.') ;
    }
    $tx->allow_commit();
} catch (Throwable $e) {
    // No imprimir el registro del token ni los datos de la excepción.
    $tx->rollback($e);
}
echo "[OK] Autorización corregida. El token, sus permisos y su fecha de vencimiento siguen intactos.\n";
PHP
chgrp www-data "$work/fix.php"
chmod 0640 "$work/fix.php"
"$php_bin" -l "$work/fix.php"
printf '%s\n' "$token" | runuser -u www-data -- "$php_bin" "$work/fix.php" --check
if [[ "$mode" == --check ]]; then exit 0; fi
read -r -p 'Escribe CORREGIR para actualizar exclusivamente la autorización de VYRCAP: ' confirmation
[[ "$confirmation" == CORREGIR ]] || { echo 'Cancelado sin cambios.'; exit 1; }
printf '%s\n' "$token" | runuser -u www-data -- "$php_bin" "$work/fix.php" --apply
unset token
if [[ -r /root/verify-moodle-integration.sh ]]; then
    echo 'Verificando REST con el token original...'
    bash /root/verify-moodle-integration.sh
fi
