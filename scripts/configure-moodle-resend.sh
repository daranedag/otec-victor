#!/usr/bin/env bash
# Configura SMTP de Resend en el Moodle existente, sin editar config.php.
set +x
set -Eeuo pipefail
umask 077
mode="${1:---check}"
port="${2:-587}"
[[ $# -le 2 && ( "$mode" == --check || "$mode" == --apply ) && ( "$port" == 587 || "$port" == 465 ) ]] || {
    echo 'Uso: bash configure-moodle-resend.sh [--check|--apply] [587|465]' >&2; exit 1;
}
[[ $EUID -eq 0 ]] || { echo 'Ejecutar como root en la VPS.' >&2; exit 1; }
[[ -r /srv/moodle/config.php ]] || { echo 'No se encontro Moodle en /srv/moodle.' >&2; exit 1; }
php_bin="$(command -v php8.3 || command -v php)"
command -v openssl >/dev/null
command -v timeout >/dev/null
id www-data >/dev/null
work="$(mktemp -d /tmp/vyrcap-moodle-resend.XXXXXXXX)"
trap 'unset api_key; rm -f -- "$work/smtp.php"; rmdir -- "$work"' EXIT
chgrp www-data "$work"
chmod 0750 "$work"

cat > "$work/smtp.php" <<'PHP'
<?php
define('CLI_SCRIPT', true);
require '/srv/moodle/config.php';

function abort_smtp(string $message): never {
    fwrite(STDERR, 'ERROR: ' . $message . PHP_EOL);
    exit(1);
}

$mode = $argv[1] ?? '--check';
$port = (int)($argv[2] ?? 587);
if (!in_array($mode, ['--check', '--apply'], true) || !in_array($port, [465, 587], true)) abort_smtp('Argumentos invalidos.');
if (rtrim($CFG->wwwroot, '/') !== 'https://aula.vyrcap.cl') abort_smtp('El dominio de Moodle no coincide con https://aula.vyrcap.cl.');
if (!empty($CFG->noemailever)) abort_smtp('Moodle tiene bloqueado el correo (noemailever). Revisar antes de continuar.');
if (!empty($CFG->debugsmtp)) abort_smtp('La depuracion SMTP esta activa. Desactivarla antes de utilizar una clave real.');

$settings = [
    'smtphosts' => 'smtp.resend.com:' . $port,
    'smtpsecure' => $port === 587 ? 'tls' : 'ssl',
    'smtpauthtype' => 'LOGIN',
    'smtpuser' => 'resend',
    'noreplyaddress' => 'aula@vyrcap.cl',
    // No permitir que Moodle utilice direcciones de alumnos de otros dominios como remitentes.
    'allowedemaildomains' => '',
];
foreach (array_merge(array_keys($settings), ['smtppass']) as $name) {
    if (array_key_exists($name, (array)($CFG->config_php_settings ?? []))) {
        abort_smtp('El ajuste ' . $name . ' esta forzado en config.php. No se sobrescribira.');
    }
}

if ($mode === '--check') {
    echo "[OK] Moodle: https://aula.vyrcap.cl\n";
    echo "SMTP actual: " . (empty($CFG->smtphosts) ? 'sin servidor externo' : 'servidor configurado') . PHP_EOL;
    echo "Clave SMTP actual: " . (empty($CFG->smtppass) ? 'no configurada' : 'configurada (oculta)') . PHP_EOL;
    printf("Configuracion propuesta: smtp.resend.com:%d, %s, LOGIN, resend, aula@vyrcap.cl.\n", $port, strtoupper($settings['smtpsecure']));
    echo "No se modificaron ajustes de Moodle ni se enviaron correos.\n";
    exit(0);
}

// La clave llega por stdin privado, nunca en argv, en variables de entorno o archivos.
$key = rtrim((string)fgets(STDIN), "\r\n");
if (!preg_match('/^re_[A-Za-z0-9_-]{10,200}$/D', $key)) abort_smtp('Formato de clave Resend no valido.');

try {
    // Reutilizar el transporte PHPMailer incluido en Moodle. SMTPConnect solo
    // negocia TLS y autentica; no se ejecutan MAIL FROM, RCPT TO ni DATA.
    $lib = $CFG->libdir . '/phpmailer/src/';
    if (!class_exists(\PHPMailer\PHPMailer\Exception::class)) require_once $lib . 'Exception.php';
    if (!class_exists(\PHPMailer\PHPMailer\SMTP::class)) require_once $lib . 'SMTP.php';
    if (!class_exists(\PHPMailer\PHPMailer\PHPMailer::class)) require_once $lib . 'PHPMailer.php';

    $mail = new \PHPMailer\PHPMailer\PHPMailer(true);
    $mail->isSMTP();
    $mail->Host = 'smtp.resend.com';
    $mail->Port = $port;
    $mail->SMTPSecure = $settings['smtpsecure'];
    $mail->SMTPAutoTLS = false;
    $mail->SMTPAuth = true;
    $mail->AuthType = 'LOGIN';
    $mail->Username = 'resend';
    $mail->Password = $key;
    $mail->Timeout = 15;
    $mail->SMTPDebug = 0;
    $mail->SMTPOptions = ['ssl' => [
        'verify_peer' => true, 'verify_peer_name' => true,
        'allow_self_signed' => false, 'peer_name' => 'smtp.resend.com',
    ]];
    try {
        if (!$mail->smtpConnect()) throw new RuntimeException('SMTP no disponible');
    } finally {
        $mail->smtpClose();
    }
    unset($mail);
} catch (Throwable $e) {
    // Nunca mostrar detalles SMTP que puedan incluir credenciales.
    abort_smtp('No se pudo autenticar con Resend por SMTP seguro. Comprobar la clave, su permiso de envio y conectividad. No se guardo nada.');
}
echo "[OK] Autenticacion SMTP segura con Resend. No se envio ningun correo de prueba.\n";

// API oficial de configuracion de Moodle (la misma configuracion que el panel).
// Guardar todos los parametros juntos antes de que Moodle empiece a usarlos.
try {
    $tx = $DB->start_delegated_transaction();
    try {
        foreach ($settings as $name => $value) {
            if (!set_config($name, $value)) throw new RuntimeException('No se pudo guardar el ajuste SMTP.');
        }
        if (!set_config('smtppass', $key)) throw new RuntimeException('No se pudo guardar la clave SMTP.');
        $tx->allow_commit();
    } catch (Throwable $e) {
        $tx->rollback($e);
    }
} catch (Throwable $e) {
    abort_smtp('No se guardaron todos los ajustes SMTP. Revisar configuracion y estado de la base de datos.');
}
unset($key);
echo "[OK] Configuracion SMTP de Moodle guardada.\n";
echo "[OK] Remitente: aula@vyrcap.cl.\n";
echo "Prueba de entrega: https://aula.vyrcap.cl/admin/testoutgoingmailconf.php\n";
echo "Usar exclusivamente un buzon propio para la prueba y comprobar el resultado en Resend.\n";
PHP

chgrp www-data "$work/smtp.php"
chmod 0640 "$work/smtp.php"
"$php_bin" -l "$work/smtp.php"
runuser -u www-data -- "$php_bin" "$work/smtp.php" --check "$port"

# Confirmar ruta TCP y certificado antes de pedir el secreto.
tls_args=()
if [[ "$port" == 587 ]]; then tls_args=(-starttls smtp); fi
if ! timeout 25s openssl s_client "${tls_args[@]}" -connect "smtp.resend.com:$port" \
    -servername smtp.resend.com -verify_hostname smtp.resend.com -verify_return_error -brief \
    </dev/null >/dev/null 2>&1; then
    echo "ERROR: no se pudo establecer TLS verificado con smtp.resend.com:$port." >&2
    if [[ "$port" == 587 ]]; then echo 'Si la VPS bloquea el puerto 587, probar --check 465.' >&2; fi
    echo 'No se guardaron cambios. Revisar DNS, firewall de salida, certificados y proveedor de VPS.' >&2
    exit 1
fi
echo "[OK] Conectividad y certificado TLS de Resend en el puerto $port."
[[ "$mode" == --apply ]] || exit 0

echo 'Se guardaran exclusivamente los ajustes SMTP y el remitente. La clave anterior, si existe, se reemplazara.'
echo 'Moodle podra enviar o reintentar sus notificaciones pendientes al finalizar. Revisar la cola de tareas si hay mensajes de prueba.'
read -r -p 'Escribe CONFIGURAR para confirmar: ' confirmation
[[ "$confirmation" == CONFIGURAR ]] || { echo 'Cancelado sin cambios.'; exit 1; }
read -r -s -p 'Pega la API Key exclusiva de Resend para Moodle (entrada oculta): ' api_key
printf '\n'
[[ "$api_key" =~ ^re_[A-Za-z0-9_-]{10,200}$ ]] || { echo 'Formato de clave invalido; no se guardaron cambios.' >&2; exit 1; }
printf '%s\n' "$api_key" | runuser -u www-data -- "$php_bin" \
    -d display_errors=0 -d log_errors=0 -d zend.exception_ignore_args=1 "$work/smtp.php" --apply "$port"
unset api_key
