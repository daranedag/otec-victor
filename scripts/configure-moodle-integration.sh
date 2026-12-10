#!/usr/bin/env bash
# Configura exclusivamente la integración VYRCAP en un Moodle ya instalado.
# Ejecutar como root en la VPS. No reinstala Moodle ni modifica el servidor web.
set -Eeuo pipefail
umask 077

mode="${1:---check}"
[[ "$mode" == --check || "$mode" == --apply ]] || { echo 'Uso: bash configure-moodle-integration.sh [--check|--apply]' >&2; exit 1; }
[[ $# -le 1 && $EUID -eq 0 ]] || { echo 'Ejecutar como root en la VPS.' >&2; exit 1; }
readonly MOODLE_ROOT='/srv/moodle'
readonly EXPECTED_URL='https://aula.vyrcap.cl'
readonly ENV_FILE='/root/vyrcap-moodle-integration.env'
[[ -r "$MOODLE_ROOT/config.php" ]] || { echo 'No se encuentra /srv/moodle/config.php.' >&2; exit 1; }
php_bin="$(command -v php8.3 || command -v php)"
id www-data >/dev/null
command -v openssl >/dev/null

if [[ "$mode" == --apply ]]; then
    [[ ! -e "$ENV_FILE" && ! -L "$ENV_FILE" ]] || { echo "Ya existe $ENV_FILE. No se reemplaza ni rota el token." >&2; exit 1; }
    echo 'Se habilitará REST y se creará una cuenta técnica, un rol limitado y un servicio exclusivo para VYRCAP.'
    echo 'El token permite crear usuarios, matricular/desmatricular alumnos y consultar cursos y progreso.'
    echo 'No se otorgará acceso de administrador ni se enviarán correos durante la configuración.'
    read -r -p 'Escribe CONFIGURAR para continuar: ' confirmation
    [[ "$confirmation" == CONFIGURAR ]] || { echo 'Cancelado sin cambios.'; exit 1; }
fi

work="$(mktemp -d /tmp/vyrcap-moodle-integration.XXXXXXXX)"
trap 'rm -f -- "$work/setup.php"; rmdir -- "$work"' EXIT
chgrp www-data "$work"
chmod 0750 "$work"
cat > "$work/setup.php" <<'PHP'
<?php
// Solo CLI; utiliza el bootstrap y las APIs de la instalación existente.
// Algunos avisos del bootstrap se imprimen por stdout; reservarlo para el .env.
ob_start();
define('CLI_SCRIPT', true);
require '/srv/moodle/config.php';
require_once $CFG->dirroot . '/webservice/lib.php';
require_once $CFG->dirroot . '/user/lib.php';
require_once $CFG->libdir . '/enrollib.php';

$mode = $argv[1] ?? '--check';
$expected = $argv[2] ?? '';
$shortname = 'vyrcap_integration';
$username = 'vyrcap_integration';
$email = 'integracion-moodle@vyrcap.cl';
$serviceName = 'VYRCAP - Integración Next.js';
$functions = [
    'core_webservice_get_site_info',
    'core_course_get_courses',
    'core_user_get_users_by_field',
    'core_user_create_users',
    'enrol_manual_enrol_users',
    'enrol_manual_unenrol_users',
    'core_enrol_get_users_courses',
    'gradereport_user_get_grade_items',
    'core_completion_get_activities_completion_status',
];
// Conjunto deliberadamente limitado: no gestionar administradores, plugins,
// contraseñas de terceros, calificaciones, configuración ni borrar usuarios.
$capabilities = [
    'webservice/rest:use',
    'moodle/user:create',
    'moodle/user:viewdetails',
    'moodle/user:viewalldetails',
    'moodle/course:view',
    'moodle/course:viewparticipants',
    'moodle/role:assign',
    'enrol/manual:enrol',
    'enrol/manual:unenrol',
    'moodle/grade:viewall',
    'gradereport/user:view',
    'report/progress:view',
    'moodle/site:accessallgroups',
];
function vyrcap_message(string $text): void { fwrite(STDERR, $text . PHP_EOL); }
function vyrcap_fail(string $text): never { vyrcap_message('ERROR: ' . $text); exit(1); }

if (rtrim($CFG->wwwroot, '/') !== $expected) {
    // Mostrar únicamente protocolo, host y puerto; nunca credenciales ni parámetros de URL.
    $actual = parse_url((string)$CFG->wwwroot);
    $actualOrigin = is_array($actual) && isset($actual['host'])
        ? ($actual['scheme'] ?? '(sin protocolo)') . '://' . $actual['host'] . (isset($actual['port']) ? ':' . $actual['port'] : '')
        : '(URL no válida)';
    vyrcap_message('wwwroot actual (origen): ' . $actualOrigin);
    vyrcap_fail('El wwwroot de Moodle no coincide con ' . $expected . '. Comprueba /srv/moodle/config.php y HTTPS antes de continuar.');
}
if (!class_exists('webservice') || !method_exists('\core_external\util', 'generate_token') || !defined('EXTERNAL_TOKEN_PERMANENT')) {
    vyrcap_fail('Esta instalación no expone las APIs de Web Services esperadas. No se realizaron cambios.');
}
$student = $DB->get_record('role', ['shortname' => 'student', 'archetype' => 'student']);
if (!$student) vyrcap_fail('No se encontró el rol estándar Estudiante. No se asignarán roles por suposición.');
if (!enrol_get_plugin('manual')) vyrcap_fail('El método de matrícula manual no está instalado.');
if (!array_key_exists('manual', enrol_get_plugins(true))) vyrcap_fail('Habilita primero el método de matrícula manual en Moodle.');
$known = $DB->get_records_list('external_functions', 'name', $functions);
$knownNames = array_column(array_values($known), 'name');
$missing = array_diff($functions, $knownNames);
if ($missing) vyrcap_fail('Faltan funciones REST: ' . implode(', ', $missing));
foreach ($capabilities as $capability) {
    if (!$DB->record_exists('capabilities', ['name' => $capability])) vyrcap_fail('No existe la capacidad esperada: ' . $capability);
}
$existing = [
    'servicio' => $DB->record_exists('external_services', ['shortname' => $shortname]),
    'rol' => $DB->record_exists('role', ['shortname' => $shortname]),
    'usuario' => $DB->record_exists('user', ['username' => $username, 'mnethostid' => $CFG->mnet_localhost_id]),
    'correo' => $DB->record_exists('user', ['email' => $email, 'deleted' => 0]),
];
vyrcap_message('Moodle: ' . $CFG->wwwroot);
vyrcap_message('Rol Estudiante confirmado: ' . $student->id);
vyrcap_message('Funciones encontradas: ' . count($knownNames) . '/' . count($functions));
foreach ($known as $function) {
    vyrcap_message('  ' . $function->name . ' — capacidades declaradas: ' . ($function->capabilities ?: 'ninguna'));
}
vyrcap_message('Cursos existentes (ID, nombre, matrícula manual, seguimiento de finalización):');
foreach ($DB->get_records_select('course', 'id <> :siteid', ['siteid' => SITEID], 'fullname', 'id,fullname,visible,enablecompletion') as $course) {
    $manual = $DB->record_exists('enrol', ['courseid' => $course->id, 'enrol' => 'manual', 'status' => ENROL_INSTANCE_ENABLED]);
    $name = preg_replace('/[\r\n\t]+/', ' ', $course->fullname);
    vyrcap_message(sprintf('  %d | %s | manual: %s | finalización: %s | %s', $course->id, $name, $manual ? 'sí' : 'no', $course->enablecompletion ? 'sí' : 'no', $course->visible ? 'visible' : 'oculto'));
}
if (in_array(true, $existing, true)) {
    vyrcap_message('Ya existen elementos con los identificadores reservados: ' . implode(', ', array_keys(array_filter($existing))));
    if ($mode === '--apply') vyrcap_fail('No se modifican cuentas, roles, servicios o tokens existentes. Revisar la configuración anterior.');
}
if ($mode === '--check') { vyrcap_message('Comprobación terminada. No se modificó Moodle.'); exit(0); }
if ($mode !== '--apply') vyrcap_fail('Modo inválido.');

$admin = get_admin();
if (!$admin || empty($admin->id)) vyrcap_fail('No se pudo determinar un administrador de Moodle.');
\core\session\manager::set_user($admin);
$context = context_system::instance();
$ws = new webservice();
$transaction = $DB->start_delegated_transaction();
try {
    // Conserva protocolos previamente habilitados; añade REST únicamente.
    $protocols = array_filter(explode(',', (string)($CFG->webserviceprotocols ?? '')));
    if (!in_array('rest', $protocols, true)) $protocols[] = 'rest';
    set_config('enablewebservices', 1);
    set_config('webserviceprotocols', implode(',', $protocols));
    set_config('enablecompletion', 1);

    $roleid = create_role('Integración VYRCAP', $shortname, 'Cuenta técnica para matricular estudiantes y consultar avance desde Next.js.', '');
    set_role_contextlevels($roleid, [CONTEXT_SYSTEM]);
    foreach ($capabilities as $capability) assign_capability($capability, CAP_ALLOW, $roleid, $context->id, true);
    // La cuenta solo puede asignar el rol Estudiante, nunca Manager o Admin.
    $DB->insert_record('role_allow_assign', (object)['roleid' => $roleid, 'allowassign' => $student->id]);

    $user = (object)[
        'auth' => 'manual', 'username' => $username, 'confirmed' => 1,
        'mnethostid' => $CFG->mnet_localhost_id, 'firstname' => 'Integración',
        'lastname' => 'VYRCAP', 'email' => $email, 'maildisplay' => 0,
        // Contraseña aleatoria no utilizada ni compartida. Solo se entrega el token limitado.
        'password' => 'A!a7' . bin2hex(random_bytes(32)),
    ];
    $userid = user_create_user($user, true, true);
    role_assign($roleid, $userid, $context->id);

    $serviceid = $ws->add_external_service((object)[
        'name' => $serviceName, 'shortname' => $shortname, 'enabled' => 1,
        'restrictedusers' => 1, 'requiredcapability' => 'webservice/rest:use',
        'downloadfiles' => 0, 'uploadfiles' => 0,
    ]);
    foreach ($functions as $function) $ws->add_external_function_to_service($function, $serviceid);
    $validuntil = time() + 365 * DAYSECS;
    // Algunas versiones de Moodle 5.3 comparan la vigencia del usuario con
    // el operador invertido. Detectar el código instalado y mantener la
    // fecha de expiración en el token (la cuenta no puede crear sus tokens).
    $authorizationUntil = $validuntil;
    $method = new ReflectionMethod('webservice_base_server', 'load_function_info');
    $source = file($method->getFileName());
    if ($source !== false) {
        $functionSource = implode('', array_slice($source, $method->getStartLine() - 1, $method->getEndLine() - $method->getStartLine() + 1));
        if (preg_match('/\bsu\.validuntil\s*<\s*:now\b/', $functionSource)) {
            if (has_capability('moodle/webservice:createtoken', $context, $userid)) throw new RuntimeException('La cuenta técnica puede generar tokens.');
            $authorizationUntil = null;
            vyrcap_message('Compatibilidad con la comprobación de vigencia de Moodle: el vencimiento se aplica al token.');
        }
    }
    $ws->add_ws_authorised_user((object)[
        'externalserviceid' => $serviceid, 'userid' => $userid,
        'iprestriction' => '', 'validuntil' => $authorizationUntil,
    ]);
    $service = $ws->get_external_service_by_id($serviceid, MUST_EXIST);
    // Vercel no garantiza una única IP saliente. La cuenta, el servicio y las funciones son exclusivos.
    $token = \core_external\util::generate_token(EXTERNAL_TOKEN_PERMANENT, $service, $userid, $context, $validuntil, '', 'Vercel VYRCAP production');
    if (!is_string($token) || !preg_match('/^[a-zA-Z0-9_-]+$/', $token)) throw new RuntimeException('Token no válido.');
    $transaction->allow_commit();
} catch (Throwable $e) {
    vyrcap_message('La configuración falló; no volver a intentar sin revisar. Tipo de error: ' . get_class($e));
    $transaction->rollback($e);
}

// STDOUT va exclusivamente al archivo privado de root, nunca al terminal.
ob_end_clean();
echo 'MOODLE_BASE_URL=' . $expected . PHP_EOL;
echo 'MOODLE_ROLE_ID=' . $student->id . PHP_EOL;
echo 'MOODLE_TOKEN=' . $token . PHP_EOL;
vyrcap_message('Servicio creado. Token válido hasta ' . gmdate('Y-m-d', $validuntil) . ' UTC.');

// Verifica la conexión usando POST y TLS; no imprime respuestas ni credenciales.
if (function_exists('curl_init')) {
    $ch = curl_init($expected . '/webservice/rest/server.php');
    curl_setopt_array($ch, [CURLOPT_POST => true, CURLOPT_POSTFIELDS => http_build_query([
        'wstoken' => $token, 'wsfunction' => 'core_webservice_get_site_info', 'moodlewsrestformat' => 'json',
    ]), CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15, CURLOPT_FOLLOWLOCATION => false]);
    $body = curl_exec($ch);
    $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    $result = is_string($body) ? json_decode($body, true) : null;
    $listed = is_array($result) && isset($result['functions']) && is_array($result['functions']) ? array_column($result['functions'], 'name') : [];
    if ($code === 200 && !array_diff($functions, $listed)) vyrcap_message('REST conectado: se confirmaron las nueve funciones autorizadas.');
    else vyrcap_message('AVISO: no se pudo verificar el servicio completo por HTTPS. Revisa URL, nginx y permisos. El token se guardará igualmente.');
}
PHP
chgrp www-data "$work/setup.php"
chmod 0640 "$work/setup.php"
"$php_bin" -l "$work/setup.php"

if [[ "$mode" == --check ]]; then
    runuser -u www-data -- "$php_bin" "$work/setup.php" "$mode" "$EXPECTED_URL"
else
    tmp_env="$(mktemp /root/.vyrcap-moodle-integration.XXXXXXXX)"
    if runuser -u www-data -- "$php_bin" "$work/setup.php" "$mode" "$EXPECTED_URL" > "$tmp_env"; then
        # No publicar un archivo con salida inesperada del bootstrap de Moodle.
        if [[ "$(wc -l < "$tmp_env")" -eq 3 ]] && grep -qxF "MOODLE_BASE_URL=$EXPECTED_URL" "$tmp_env" && grep -qxE 'MOODLE_ROLE_ID=[1-9][0-9]*' "$tmp_env" && grep -qxE 'MOODLE_TOKEN=[A-Za-z0-9_-]+' "$tmp_env"; then
            printf 'CRON_SECRET=%s\n' "$(openssl rand -hex 32)" >> "$tmp_env"
            chmod 0600 "$tmp_env"
            # Creación exclusiva: jamás sobrescribir otro archivo privado.
            ln -- "$tmp_env" "$ENV_FILE"
            rm -f -- "$tmp_env"
            echo "Credenciales guardadas en $ENV_FILE (solo root). No copiar a Git ni al chat."
            echo 'En Vercel Production, configura MOODLE_ROLE_ID y los secretos MOODLE_TOKEN y CRON_SECRET. Después realiza un despliegue nuevo.'
        else
            echo "La salida no coincide con el formato esperado; se conserva de forma privada en $tmp_env para revisión." >&2
            exit 1
        fi
    else
        echo "Falló el proceso. Se conserva la salida privada en $tmp_env; revisa Moodle antes de reintentar." >&2
        exit 1
    fi
fi
