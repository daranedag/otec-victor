#!/usr/bin/env bash
# Ejecutar después de guardar CRON_SECRET en Vercel Production y desplegar.
set -Eeuo pipefail
umask 077
[[ $EUID -eq 0 ]] || { echo 'Ejecutar como root.' >&2; exit 1; }
readonly ENV_FILE='/root/vyrcap-moodle-integration.env'
readonly JOB='/usr/local/sbin/vyrcap-nextjs-moodle-sync'
readonly SERVICE='/etc/systemd/system/vyrcap-nextjs-moodle-sync.service'
readonly TIMER='/etc/systemd/system/vyrcap-nextjs-moodle-sync.timer'
[[ -r "$ENV_FILE" ]] || { echo "No existe $ENV_FILE." >&2; exit 1; }
secret="$(sed -n 's/^CRON_SECRET=//p' "$ENV_FILE")"
[[ "$secret" =~ ^[a-f0-9]{64}$ ]] || { echo 'CRON_SECRET inválido.' >&2; exit 1; }
unset secret
for path in "$JOB" "$SERVICE" "$TIMER"; do
    [[ ! -e "$path" && ! -L "$path" ]] || { echo "Ya existe $path; no se sobrescribirá." >&2; exit 1; }
done

echo 'Se configurarán reintentos de matrícula y sincronización de progreso en VYRCAP cada 15 minutos.'
read -r -p 'Escribe ACTIVAR para continuar: ' confirmation
[[ "$confirmation" == ACTIVAR ]] || { echo 'Cancelado.'; exit 1; }

work="$(mktemp -d /tmp/vyrcap-nextjs-jobs.XXXXXXXX)"
trap 'rm -f -- "$work/job" "$work/service" "$work/timer"; rmdir -- "$work"' EXIT
cat > "$work/job" <<'JOB'
#!/usr/bin/env bash
set -Eeuo pipefail
umask 077
secret="$(sed -n 's/^CRON_SECRET=//p' /root/vyrcap-moodle-integration.env)"
[[ "$secret" =~ ^[a-f0-9]{64}$ ]] || exit 1
failed=0
for endpoint in moodle moodle-progress; do
    # El secreto llega a curl por stdin, no en el historial o argumentos del proceso.
    if response="$(printf 'header = "Authorization: Bearer %s"\n' "$secret" | curl --config - --request POST --fail --silent --show-error --max-time 70 "https://vyrcap.cl/api/jobs/$endpoint")" && printf '%s' "$response" | php -r '$r=json_decode(stream_get_contents(STDIN),true); exit(is_array($r)&&!isset($r["error"])&&($r["status"]??"")!=="disabled"&&(isset($r["processed"])||($r["status"]??"")==="ok")?0:1);'; then
        printf 'Sincronización %s: solicitud aceptada.\n' "$endpoint"
    else
        printf 'Error en sincronización %s; revisar Vercel y token.\n' "$endpoint" >&2
        failed=1
    fi
done
exit "$failed"
JOB
cat > "$work/service" <<'UNIT'
[Unit]
Description=VYRCAP - Reintentos de matrícula y progreso Next.js
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
User=root
ExecStart=/usr/local/sbin/vyrcap-nextjs-moodle-sync
TimeoutStartSec=150
NoNewPrivileges=true
PrivateTmp=true
UNIT
cat > "$work/timer" <<'UNIT'
[Unit]
Description=VYRCAP - Sincronizar Moodle cada 15 minutos

[Timer]
OnCalendar=*:0/15
Persistent=true

[Install]
WantedBy=timers.target
UNIT
install -m 0750 "$work/job" "$JOB"
install -m 0644 "$work/service" "$SERVICE"
install -m 0644 "$work/timer" "$TIMER"
systemctl daemon-reload
if ! systemctl start vyrcap-nextjs-moodle-sync.service; then
    echo 'La primera llamada falló. No se activará el timer; comprueba CRON_SECRET y el despliegue de Vercel.' >&2
    echo 'Tras resolverlo, prueba: systemctl start vyrcap-nextjs-moodle-sync.service && systemctl enable --now vyrcap-nextjs-moodle-sync.timer' >&2
    exit 1
fi
systemctl enable --now vyrcap-nextjs-moodle-sync.timer
systemctl list-timers --all vyrcap-nextjs-moodle-sync.timer
