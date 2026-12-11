#!/usr/bin/env bash
# Verifica solo el alumno y curso sinteticos de la prueba de integracion.
set -Eeuo pipefail
umask 077
[[ $EUID -eq 0 ]] || { echo 'Ejecutar como root en la VPS.' >&2; exit 1; }
[[ $# -eq 0 ]] || { echo 'Uso: bash verify-moodle-test-student.sh' >&2; exit 1; }
[[ -r /srv/moodle/config.php ]] || { echo 'No se encontro Moodle.' >&2; exit 1; }
php_bin="$(command -v php8.3 || command -v php)"
work="$(mktemp -d /tmp/vyrcap-test-student.XXXXXXXX)"
trap 'rm -f -- "$work/check.php"; rmdir -- "$work"' EXIT
chgrp www-data "$work"
chmod 0750 "$work"
cat > "$work/check.php" <<'PHP'
<?php
define('CLI_SCRIPT', true);
require '/srv/moodle/config.php';
require_once $CFG->libdir . '/enrollib.php';
require_once $CFG->libdir . '/completionlib.php';

function fail_check(string $message): never {
    fwrite(STDERR, '[ERROR] ' . $message . PHP_EOL);
    exit(1);
}
if (rtrim($CFG->wwwroot, '/') !== 'https://aula.vyrcap.cl') fail_check('Instalacion inesperada.');
$course = $DB->get_record('course', ['id'=>3, 'shortname'=>'VYRCAP-PRUEBA-REST', 'idnumber'=>'VYRCAP-INTEGRATION-DEMO']);
if (!$course) fail_check('No se encontro el curso de prueba esperado.');
$user = $DB->get_record('user', [
    'username'=>'vyrcap_7bc910767f304d3e8c0d27b9a6b513f0',
    'email'=>'moodle-prueba-vyrcap@example.invalid',
    'auth'=>'manual', 'mnethostid'=>$CFG->mnet_localhost_id, 'deleted'=>0,
]);
if (!$user) fail_check('El alumno ficticio aun no existe en Moodle. Revisar la sincronizacion de VYRCAP.');
if (!$user->confirmed || $user->suspended || is_siteadmin($user->id)) fail_check('Estado inesperado de la cuenta de prueba.');
printf("[OK] Usuario de prueba creado por la integracion: %s (ID %d)\n", $user->username, $user->id);
$context = context_course::instance($course->id);
$manual = $DB->get_record('enrol', ['courseid'=>$course->id, 'enrol'=>'manual', 'status'=>ENROL_INSTANCE_ENABLED]);
if (!$manual) fail_check('Matricula manual no disponible.');
$membership = $DB->get_record('user_enrolments', ['enrolid'=>$manual->id, 'userid'=>$user->id]);
$student = $DB->get_record('role', ['id'=>5, 'shortname'=>'student', 'archetype'=>'student']);
if (!$student || !$membership || (int)$membership->status !== ENROL_USER_ACTIVE || !is_enrolled($context, $user->id, '', true)) {
    fail_check('No hay una matricula manual activa para el alumno de prueba.');
}
if (!$DB->record_exists('role_assignments', ['contextid'=>$context->id, 'userid'=>$user->id, 'roleid'=>$student->id])) fail_check('El rol Estudiante no esta asignado en el curso.');
printf("[OK] Matricula activa en curso %d con rol Estudiante (5).\n", $course->id);
printf("Vencimiento: %s\n", $membership->timeend ? gmdate('Y-m-d H:i:s', $membership->timeend).' UTC' : 'sin vencimiento');
$resource = $DB->get_record('resource', ['course'=>$course->id, 'name'=>'Material PDF de prueba']);
$cm = $resource ? get_coursemodule_from_instance('resource', $resource->id, $course->id) : false;
if (!$cm) fail_check('No se encontro la actividad PDF.');
$activity = $DB->get_record('course_modules_completion', ['coursemoduleid'=>$cm->id, 'userid'=>$user->id]);
$completion = $DB->get_record('course_completions', ['course'=>$course->id, 'userid'=>$user->id]);
printf("Actividad PDF: %s\n", $activity && (int)$activity->completionstate !== COMPLETION_INCOMPLETE ? 'completada' : 'pendiente');
printf("Finalizacion del curso: %s\n", $completion && $completion->timecompleted ? gmdate('Y-m-d H:i:s', $completion->timecompleted).' UTC' : 'pendiente');
printf("Curso: %s/course/view.php?id=%d\n", $CFG->wwwroot, $course->id);
echo "Comprobacion terminada; no se modificaron usuarios, contrasenas, matriculas ni progresos.\n";
PHP
chgrp www-data "$work/check.php"
chmod 0640 "$work/check.php"
"$php_bin" -l "$work/check.php"
runuser -u www-data -- "$php_bin" "$work/check.php"
