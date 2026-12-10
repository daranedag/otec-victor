#!/usr/bin/env bash
# Diagnóstico de solo lectura del token ya creado. No genera/rota credenciales.
set -Eeuo pipefail
umask 077
[[ $EUID -eq 0 ]] || { echo 'Ejecutar como root en la VPS.' >&2; exit 1; }
[[ -r /root/vyrcap-moodle-integration.env ]] || { echo 'No se encuentra el archivo privado de integración.' >&2; exit 1; }
php_bin="$(command -v php8.3 || command -v php)"

"$php_bin" <<'PHP'
<?php
$file = '/root/vyrcap-moodle-integration.env';
$config = [];
foreach (file($file, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES) as $line) {
    $parts = explode('=', $line, 2);
    if (count($parts) === 2) $config[$parts[0]] = $parts[1];
}
$base = rtrim($config['MOODLE_BASE_URL'] ?? '', '/');
$token = $config['MOODLE_TOKEN'] ?? '';
if ($base !== 'https://aula.vyrcap.cl' || !preg_match('/^[A-Za-z0-9_-]+$/', $token)) {
    fwrite(STDERR, "URL o token no válidos en el archivo privado.\n"); exit(1);
}
if (!function_exists('curl_init')) { fwrite(STDERR, "PHP cURL no disponible.\n"); exit(1); }
$required = [
    'core_webservice_get_site_info', 'core_course_get_courses',
    'core_user_get_users_by_field', 'core_user_create_users',
    'enrol_manual_enrol_users', 'enrol_manual_unenrol_users',
    'core_enrol_get_users_courses', 'gradereport_user_get_grade_items',
    'core_completion_get_activities_completion_status',
];

// Never emit the response body, token, personal information, or HTTP headers.
function request(string $base, string $token, string $function, array $params, bool $loopback): array {
    $ch = curl_init($base . '/webservice/rest/server.php');
    $options = [
        CURLOPT_POST => true, CURLOPT_POSTFIELDS => http_build_query([
            'wstoken' => $token, 'wsfunction' => $function, 'moodlewsrestformat' => 'json',
        ] + $params),
        CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_TIMEOUT => 20, CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
    ];
    if ($loopback) $options[CURLOPT_RESOLVE] = ['aula.vyrcap.cl:443:127.0.0.1'];
    curl_setopt_array($ch, $options);
    $body = curl_exec($ch);
    $errno = curl_errno($ch);
    $http = curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $type = curl_getinfo($ch, CURLINFO_CONTENT_TYPE) ?: '';
    curl_close($ch);
    $decoded = is_string($body) ? json_decode($body, true) : null;
    $errorCode = is_array($decoded) ? ($decoded['errorcode'] ?? '') : '';
    $exception = is_array($decoded) ? ($decoded['exception'] ?? '') : '';
    $safe = static fn($v) => is_string($v) && !str_contains($v, $token) && preg_match('/^[a-zA-Z0-9_\\\\-]{1,100}$/', $v) ? $v : '(no disponible)';
    printf("  %s: HTTP %d; error cURL %d; JSON %s\n", $function, $http, $errno, is_array($decoded) ? 'sí' : 'no');
    if ($errno) printf("  Error de transporte: %s\n", curl_strerror($errno));
    if (!is_array($decoded) && $type) {
        $mediaType = strtok($type, ';');
        if (preg_match('/^[a-zA-Z0-9.+\/-]{1,80}$/', $mediaType)) printf("  Tipo de respuesta: %s\n", $mediaType);
    }
    if ($errorCode || $exception) printf("  Moodle: %s / %s\n", $safe($errorCode), $safe($exception));
    return ['ok' => !$errno && $http === 200 && is_array($decoded) && !$errorCode && !$exception, 'data' => $decoded];
}

function verify(string $base, string $token, array $required, bool $loopback): bool {
    printf("\nPrueba %s\n", $loopback ? 'HTTPS local (127.0.0.1, certificado y dominio intactos)' : 'HTTPS por DNS público');
    $site = request($base, $token, 'core_webservice_get_site_info', [], $loopback);
    if (!$site['ok']) return false;
    $listed = is_array($site['data']['functions'] ?? null) ? array_column($site['data']['functions'], 'name') : [];
    $missing = array_diff($required, $listed);
    printf("  Funciones autorizadas encontradas: %d/%d\n", count($required) - count($missing), count($required));
    if ($missing) printf("  Faltan: %s\n", implode(', ', $missing));
    $ok = !$missing;
    if (in_array('core_course_get_courses', $listed, true)) {
        $courses = request($base, $token, 'core_course_get_courses', [], $loopback);
        if ($courses['ok'] && array_is_list($courses['data'])) {
            printf("  Cursos accesibles (sin portada): %d\n", count(array_filter($courses['data'], static fn($c) => (int)($c['id'] ?? 0) > 1)));
        } else { $ok = false; }
    }
    if (in_array('core_user_get_users_by_field', $listed, true)) {
        $users = request($base, $token, 'core_user_get_users_by_field', ['field' => 'email', 'values[0]' => 'integracion-moodle@vyrcap.cl'], $loopback);
        if ($users['ok'] && array_is_list($users['data'])) {
            printf("  Cuenta técnica encontrada por correo: %s\n", count($users['data']) === 1 ? 'sí' : 'no');
            if (count($users['data']) !== 1) $ok = false;
        } else { $ok = false; }
    }
    return $ok;
}

printf("Moodle: %s\n", $base);
printf("Rol de estudiante: %s\n", preg_match('/^[1-9][0-9]*$/', $config['MOODLE_ROLE_ID'] ?? '') ? $config['MOODLE_ROLE_ID'] : '(no válido)');
if (verify($base, $token, $required, false)) {
    echo "\nREST verificado correctamente. El token existe y responde.\n";
    exit(0);
}
if (verify($base, $token, $required, true)) {
    echo "\nLa API responde localmente por HTTPS, pero no por DNS público desde la VPS. Revisar DNS o conectividad externa.\n";
    exit(2);
}
echo "\nNo se completó la verificación. Revisar los códigos informados; no vuelvas a ejecutar --apply.\n";
exit(1);
PHP
