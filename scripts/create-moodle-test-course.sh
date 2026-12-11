#!/usr/bin/env bash
# Crea un curso de prueba en Moodle, sin publicar ni vender un curso en Next.js.
set -Eeuo pipefail
umask 077
[[ $EUID -eq 0 ]] || { echo 'Ejecutar como root en la VPS.' >&2; exit 1; }
mode="${1:---apply}"
[[ $# -le 1 && ( "$mode" == --check || "$mode" == --apply ) ]] || { echo 'Uso: bash create-moodle-test-course.sh [--check|--apply]' >&2; exit 1; }
[[ -r /srv/moodle/config.php ]] || { echo 'No se encontró Moodle.' >&2; exit 1; }
php_bin="$(command -v php8.3 || command -v php)"
work="$(mktemp -d /tmp/vyrcap-moodle-course.XXXXXXXX)"
trap 'rm -f -- "$work/course.php"; rmdir -- "$work"' EXIT
chgrp www-data "$work"
chmod 0750 "$work"
cat > "$work/course.php" <<'PHP'
<?php
define('CLI_SCRIPT', true);
require '/srv/moodle/config.php';
require_once $CFG->dirroot . '/course/lib.php';
require_once $CFG->dirroot . '/course/modlib.php';
require_once $CFG->libdir . '/enrollib.php';
require_once $CFG->libdir . '/filelib.php';
require_once $CFG->libdir . '/resourcelib.php';
require_once $CFG->libdir . '/completionlib.php';
require_once $CFG->dirroot . '/completion/criteria/completion_criteria_activity.php';

function vyrcap_course_fail(string $message): never { fwrite(STDERR, 'ERROR: ' . $message . PHP_EOL); exit(1); }
if (rtrim($CFG->wwwroot, '/') !== 'https://aula.vyrcap.cl') vyrcap_course_fail('No es la instalación esperada.');
if (empty($CFG->enablecompletion)) vyrcap_course_fail('El seguimiento de finalización debe estar habilitado.');
$mode = $argv[1] ?? '--check';
$shortname = 'VYRCAP-PRUEBA-REST';
$marker = 'VYRCAP-INTEGRATION-DEMO';
$student = $DB->get_record('role', ['shortname'=>'student','archetype'=>'student']);
$manual = enrol_get_plugin('manual');
$admin = get_admin();
if (!$student || !$manual || !$admin || !array_key_exists('manual', enrol_get_plugins(true))) vyrcap_course_fail('No se encontraron el rol Estudiante, administrador o matrícula manual.');
if (!$DB->record_exists('modules',['name'=>'resource','visible'=>1])) vyrcap_course_fail('El recurso Archivo no está disponible.');
\core\session\manager::set_user($admin);
$PAGE->set_context(context_system::instance());

$existing = $DB->get_record('course', ['shortname'=>$shortname]);
if ($existing) {
    if ($existing->idnumber !== $marker) vyrcap_course_fail('Ya existe un curso con ese nombre corto y no pertenece a esta prueba.');
    $resource = $DB->get_record('resource',['course'=>$existing->id,'name'=>'Material PDF de prueba']);
    $cm = $resource ? get_coursemodule_from_instance('resource',$resource->id,$existing->id) : false;
    $complete = $cm && $existing->enablecompletion && (int)$cm->completion === COMPLETION_TRACKING_AUTOMATIC &&
        (int)$cm->completionview === COMPLETION_VIEW_REQUIRED &&
        get_file_storage()->file_exists(context_module::instance($cm->id)->id,'mod_resource','content',0,'/','material-prueba-vyrcap.pdf') &&
        $DB->record_exists('course_completion_criteria',['course'=>$existing->id,'criteriatype'=>COMPLETION_CRITERIA_TYPE_ACTIVITY,'moduleinstance'=>$cm->id]) &&
        $DB->record_exists('enrol',['courseid'=>$existing->id,'enrol'=>'manual','status'=>ENROL_INSTANCE_ENABLED]);
    if (!$complete) vyrcap_course_fail('Se encontró un curso de prueba incompleto (ID ' . $existing->id . '). No se duplicará ni se eliminará automáticamente.');
    printf("Curso de prueba ya creado y verificado: ID %d\n%s/course/view.php?id=%d\nNo se modificó ni duplicó el curso.\n", $existing->id, $CFG->wwwroot, $existing->id);
    exit(0);
}
$categories = $DB->get_records('course_categories', ['visible'=>1,'parent'=>0], 'sortorder ASC', 'id,name', 0, 1);
$category = reset($categories);
if (!$category) vyrcap_course_fail('No existe una categoría visible. Crea una desde administración de Moodle.');
$format = 'topics';
if (!\core_plugin_manager::instance()->get_plugin_info('format_' . $format)) vyrcap_course_fail('El formato de curso por temas no está instalado.');
printf("[OK] Moodle: %s\n[OK] Rol estudiante: %d\n[OK] Categoría disponible: %s\n", $CFG->wwwroot, $student->id, preg_replace('/[\r\n]+/',' ',$category->name));
echo "Se creará exclusivamente VYRCAP - Curso de prueba de integración, con un PDF de ejemplo y acceso por matrícula manual.\n";
if ($mode === '--check') exit(0);
if ($mode !== '--apply') vyrcap_course_fail('Modo inválido.');

// PDF sintético de una página, sin información personal ni contenido comercial.
function vyrcap_sample_pdf(): string {
    $stream = "BT\n/F1 22 Tf\n65 750 Td\n(VYRCAP - Aula virtual) Tj\n/F1 13 Tf\n0 -40 Td\n(Material de prueba de integracion) Tj\n0 -25 Td\n(Abre este documento para completar la actividad.) Tj\n0 -25 Td\n(Este archivo no es material oficial de capacitacion.) Tj\nET\n";
    $objects = [
        '<< /Type /Catalog /Pages 2 0 R >>',
        '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
        '<< /Length ' . strlen($stream) . ">>\nstream\n" . $stream . 'endstream',
    ];
    $pdf = "%PDF-1.4\n";
    $offsets = [];
    foreach ($objects as $i => $object) {
        $offsets[] = strlen($pdf);
        $pdf .= ($i+1) . " 0 obj\n" . $object . "\nendobj\n";
    }
    $xref = strlen($pdf);
    $pdf .= "xref\n0 6\n0000000000 65535 f \n";
    foreach ($offsets as $offset) $pdf .= sprintf("%010d 00000 n \n", $offset);
    return $pdf . "trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n" . $xref . "\n%%EOF\n";
}

$stage = 'creación del curso';
$tx = $DB->start_delegated_transaction();
try {
    // Curso nuevo, claramente identificado; no se cambian cursos existentes.
    $course = create_course((object)[
        'category'=>$category->id, 'fullname'=>'VYRCAP - Curso de prueba de integración',
        'shortname'=>$shortname, 'idnumber'=>$marker,
        'summary'=>'<p>Curso técnico de prueba. No corresponde a una capacitación comercial ni acredita competencias.</p>',
        'summaryformat'=>FORMAT_HTML, 'format'=>$format, 'numsections'=>1,
        'visible'=>1, 'enablecompletion'=>1, 'showcompletionconditions'=>1,
        'startdate'=>time(), 'enddate'=>0,
    ]);
    $PAGE->set_course($course);
    $PAGE->set_context(context_course::instance($course->id));

    $stage = 'matrícula manual';
    // Habilitar exclusivamente la matrícula manual en el nuevo curso.
    $manualInstance = null;
    foreach (enrol_get_instances($course->id, false) as $instance) {
        if ($instance->enrol === 'manual') {
            $manualInstance = $instance;
            if ((int)$instance->status !== ENROL_INSTANCE_ENABLED) $manual->update_status($instance, ENROL_INSTANCE_ENABLED);
        } else if ((int)$instance->status === ENROL_INSTANCE_ENABLED) {
            $plugin = enrol_get_plugin($instance->enrol);
            if (!$plugin) throw new RuntimeException('No se pudo restringir una matrícula automática del curso de prueba.');
            $plugin->update_status($instance, ENROL_INSTANCE_DISABLED);
        }
    }
    if (!$manualInstance) $manual->add_instance($course, ['status'=>ENROL_INSTANCE_ENABLED,'roleid'=>$student->id]);
    if (!$DB->record_exists('enrol',['courseid'=>$course->id,'enrol'=>'manual','status'=>ENROL_INSTANCE_ENABLED])) throw new RuntimeException('La matrícula manual no quedó habilitada.');

    $stage = 'archivo PDF de prueba';
    $draft = file_get_unused_draft_itemid();
    $fs = get_file_storage();
    $fs->create_file_from_string([
        'contextid'=>context_user::instance($admin->id)->id, 'component'=>'user',
        'filearea'=>'draft', 'itemid'=>$draft, 'filepath'=>'/', 'filename'=>'material-prueba-vyrcap.pdf',
        'userid'=>$admin->id,
    ], vyrcap_sample_pdf());
    // create_module() exige introeditor cuando el módulo soporta descripción.
    // El editor usa su propio borrador vacío, no el borrador del PDF.
    $stage = 'creación de la actividad PDF';
    $introDraft = file_get_unused_draft_itemid();
    $intro = '<p>Abre el PDF para completar la actividad.</p>';
    $resource = create_module((object)[
        'course'=>$course->id, 'modulename'=>'resource', 'section'=>0,
        'name'=>'Material PDF de prueba', 'intro'=>$intro,
        'introeditor'=>['text'=>$intro,'format'=>FORMAT_HTML,'itemid'=>$introDraft],
        'introformat'=>FORMAT_HTML, 'visible'=>1, 'showdescription'=>1,
        'files'=>$draft, 'display'=>RESOURCELIB_DISPLAY_AUTO, 'printintro'=>0,
        'showsize'=>0, 'showtype'=>0, 'showdate'=>0,
        'completion'=>COMPLETION_TRACKING_AUTOMATIC, 'completionview'=>COMPLETION_VIEW_REQUIRED,
    ]);
    $cmid = (int)$resource->coursemodule;
    if (!$cmid || !$fs->file_exists(context_module::instance($cmid)->id,'mod_resource','content',0,'/','material-prueba-vyrcap.pdf')) throw new RuntimeException('No se pudo comprobar el archivo PDF en el curso.');

    $stage = 'criterio de finalización';
    // La visualización de la única actividad también cuenta para completar el curso.
    $criterion = new completion_criteria_activity();
    $criterionData = (object)['id'=>$course->id,'criteria_activity'=>[$cmid=>1]];
    $criterion->update_config($criterionData);
    if (!$DB->record_exists('course_completion_criteria',['course'=>$course->id,'criteriatype'=>COMPLETION_CRITERIA_TYPE_ACTIVITY,'moduleinstance'=>$cmid])) throw new RuntimeException('No se pudo establecer la condición de finalización del curso.');
    $tx->allow_commit();
} catch (Throwable $e) {
    $code = (string)($e->errorcode ?? '');
    $safeCode = preg_match('/^[a-zA-Z0-9_-]{1,80}$/',$code) ? $code : get_class($e);
    fwrite(STDERR, 'No se completó la creación de la prueba en: ' . $stage . ' (' . $safeCode . ').' . PHP_EOL);
    if ($code === 'createmodulemissingattribut' && is_string($e->a ?? null) && preg_match('/^[a-zA-Z0-9_]+$/',$e->a)) {
        fwrite(STDERR, 'Atributo requerido por Moodle: ' . $e->a . PHP_EOL);
    } else if ($e instanceof RuntimeException && !($e instanceof moodle_exception)) {
        fwrite(STDERR, 'Detalle de la comprobación: ' . $e->getMessage() . PHP_EOL);
    }
    $tx->rollback($e);
}
printf("\n[OK] Curso de prueba creado.\nID del curso: %d\nEnlace: %s/course/view.php?id=%d\nActividad PDF: %s/mod/resource/view.php?id=%d\n[OK] Matrícula manual y finalización habilitadas.\n", $course->id,$CFG->wwwroot,$course->id,$CFG->wwwroot,$cmid);
echo "El curso no se ha asociado ni publicado en el catálogo comercial de Next.js.\n";
PHP
chgrp www-data "$work/course.php"
chmod 0640 "$work/course.php"
"$php_bin" -l "$work/course.php"
runuser -u www-data -- "$php_bin" "$work/course.php" --check
if [[ "$mode" == --check ]]; then exit 0; fi
read -r -p 'Escribe CREAR para confirmar el curso de prueba: ' confirmation
[[ "$confirmation" == CREAR ]] || { echo 'Cancelado sin cambios.'; exit 1; }
runuser -u www-data -- "$php_bin" "$work/course.php" --apply
if [[ -r /root/verify-moodle-integration.sh ]]; then bash /root/verify-moodle-integration.sh; fi
