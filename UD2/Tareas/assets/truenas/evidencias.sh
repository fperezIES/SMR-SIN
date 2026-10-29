#!/bin/bash
# Recoge las evidencias de la práctica de TrueNAS en un fichero de texto.
# Uso (en System > Shell de TrueNAS):
#   sudo sh -c "cd /mnt/datos/clinica && tr -d '\r' < evidencias.sh | bash"

POOL="datos"
# Si el pool tiene otro nombre, se busca el que contiene el dataset clinica
if ! zpool list "$POOL" >/dev/null 2>&1; then
    POOL=$(zfs list -H -o name | grep -m1 '/clinica$' | cut -d/ -f1)
fi
DATASET="${POOL}/clinica"
# El resultado se guarda junto al script (la carpeta desde la que se ejecuta)
DESTINO="$PWD"
[ -f "$DESTINO/evidencias.sh" ] || DESTINO="/mnt/${DATASET}"
[ -d "$DESTINO" ] || DESTINO="/tmp"
SALIDA="${DESTINO}/evidencias_$(hostname -s).txt"
# Clave de la firma: si se modifica el fichero, la firma deja de coincidir
CLAVE_FIRMA="a57a901e59d8da51f3adcad36abdcebfc00b5ee85a6a55a8f65e216087c09fc4"

seccion() {
    printf '\n========== %s ==========\n' "$1"
}

# Uso: comprobar obligatorio|opcional "descripción" orden...
# Escribe [OK] si la orden tiene éxito; si no, [FALTA] o [ -- ] (opcional)
comprobar() {
    local tipo="$1" texto="$2"
    shift 2
    if "$@" >/dev/null 2>&1; then
        echo "[OK]    $texto"
    elif [ "$tipo" = "opcional" ]; then
        echo "[ -- ]  $texto"
    else
        echo "[FALTA] $texto"
    fi
}

# Éxito si la expresión de Python es cierta para la respuesta (d) de midclt
midclt_cumple() {
    local expr="$1"
    shift
    midclt call "$@" 2>/dev/null \
        | python3 -c "import json, sys; d = json.load(sys.stdin); sys.exit(0 if ($expr) else 1)"
}

nombre_nas() {
    hostname -s | grep -Eq '^nas-[a-z]+$' && [ "$(hostname -s)" != "nas-tuapellido" ]
}

pool_online() {
    [ "$(zpool list -H -o health "$POOL")" = "ONLINE" ]
}

# Cuenta los miembros del VDEV raidz1 en zpool status (un grupo spare-N o replacing-N cuenta como uno)
raidz1_3_discos() {
    zpool status "$POOL" | awk '
        /raidz1-/ { ind = match($0, /[^ \t]/); dentro = 1; next }
        dentro { i = match($0, /[^ \t]/); if (NF == 0 || i <= ind) dentro = 0; else if (i == ind + 2) n++ }
        END { exit !(n == 3) }'
}

propietario_recepcion() {
    [ "$(stat -c %U "/mnt/${DATASET}")" = "recepcion" ]
}

# El resilver termina con "scan done errors=0" después de la sustitución
replace_y_resilver() {
    zpool history -i "$POOL" | awk '
        /vdev attach replace|zpool replace/ { r = 1 }
        r && /scan done errors=0/ { ok = 1 }
        END { exit !ok }'
}

spare_anadido() {
    zpool status "$POOL" | grep -Eq '^[[:space:]]*spares' \
        || zpool history -i "$POOL" | grep -Eq 'vdev attach spare in|zpool add .*spare'
}

spare_automatico() {
    zpool history -i "$POOL" | grep -q 'vdev attach spare in'
}

spare_disponible() {
    zpool status "$POOL" | awk '
        /^[ \t]*spares/ { s = 1; next }
        s && /AVAIL/ { ok = 1 }
        END { exit !ok }'
}

# El rollback de la interfaz queda en el historial como "zfs rollback -f datos/clinica@..."
rollback_antes_del_desastre() {
    zpool history -i "$POOL" | grep -Eq "zfs rollback .*${DATASET}@antes_del_desastre"
}

zvol_5gib() {
    zfs list -Hp -t volume -o volsize -r "$POOL" | grep -qx 5368709120
}

resumen() {
    echo "Resumen automático y orientativo: la nota la pone el profesor."
    echo
    echo "--- Parte 1 ---"
    comprobar obligatorio "Hostname con tu apellido ($(hostname -s))" nombre_nas
    comprobar obligatorio "Zona horaria Europe/Madrid" \
        midclt_cumple 'd["timezone"] == "Europe/Madrid"' system.general.config
    comprobar obligatorio "Pool llamado datos" zpool list datos
    comprobar obligatorio "Pool RAIDZ1 de 3 discos" raidz1_3_discos
    comprobar obligatorio "Pool ONLINE" pool_online
    comprobar obligatorio "Usuario recepcion con SMB activado" \
        midclt_cumple 'any(u["smb"] for u in d)' user.query '[["username","=","recepcion"]]'
    comprobar obligatorio "Recurso SMB clinica activado" \
        midclt_cumple 'any(r["name"] == "clinica" and r["enabled"] for r in d)' sharing.smb.query
    comprobar obligatorio "Carpeta clinica con propietario recepcion" propietario_recepcion
    comprobar obligatorio "Servicio SMB en marcha" \
        midclt_cumple 'len(d) > 0' service.query '[["service","=","cifs"],["state","=","RUNNING"]]'
    comprobar obligatorio "Disco sustituido (replace) y resilver terminado sin errores" replace_y_resilver
    comprobar obligatorio "Tarea de instantáneas cada hora de ${DATASET}" \
        midclt_cumple "any(t['dataset'] == '${DATASET}' and t['enabled'] and t['schedule']['hour'] == '*' for t in d)" \
        pool.snapshottask.query
    comprobar obligatorio "Las instantáneas programadas se guardan 2 semanas" \
        midclt_cumple "any(t['dataset'] == '${DATASET}' and t['lifetime_value'] == 2 and t['lifetime_unit'] == 'WEEK' for t in d)" \
        pool.snapshottask.query
    comprobar obligatorio "Instantánea antes_del_desastre" \
        zfs list -t snapshot "${DATASET}@antes_del_desastre"
    comprobar obligatorio "Rollback de clinica a antes_del_desastre" rollback_antes_del_desastre
    echo
    echo "--- Reto A: disco de reserva ---"
    comprobar obligatorio "Disco de reserva (spare) añadido al pool" spare_anadido
    comprobar obligatorio "El spare entró solo al fallar un disco" spare_automatico
    comprobar opcional "Queda otro disco de reserva disponible (AVAIL)" spare_disponible
    echo
    echo "--- Reto B: iSCSI ---"
    comprobar obligatorio "Zvol de 5 GiB en el pool" zvol_5gib
    comprobar obligatorio "Target iSCSI creado" midclt_cumple 'len(d) > 0' iscsi.target.query
    comprobar obligatorio "Extent de tipo disco (zvol)" \
        midclt_cumple 'any(e["type"] == "DISK" for e in d)' iscsi.extent.query
    comprobar obligatorio "Target y extent asociados" midclt_cumple 'len(d) > 0' iscsi.targetextent.query
    comprobar obligatorio "Servicio iSCSI en marcha" \
        midclt_cumple 'len(d) > 0' service.query '[["service","=","iscsitarget"],["state","=","RUNNING"]]'
    comprobar opcional "Cliente conectado ahora (solo si la MV cliente está encendida)" \
        midclt_cumple 'len(d) > 0' iscsi.global.sessions
}

RESUMEN=$(resumen)

{
    seccion "RESUMEN"
    echo "$RESUMEN"

    seccion "EQUIPO"
    echo "Hostname: $(hostname)"
    echo "Fecha:    $(date '+%F %T %Z')"
    echo "Versión:  $(cat /etc/version 2>/dev/null)"
    free -h

    seccion "POOL (zpool status)"
    zpool status -v "$POOL"
    zpool list -v "$POOL"

    seccion "HISTORIAL DEL POOL (creación, sustituciones, resilver, instantáneas)"
    # "zpool add" registra el disco de reserva; "scan done" es el final del resilver
    zpool history -il "$POOL" \
        | grep -Ei 'create|replace|attach|detach|zpool add|remove|scan|spare|snapshot|rollback|clone|destroy' \
        | grep -Ev '@auto-boot|/\.system|ioctl '

    seccion "DATASETS Y ZVOLS"
    zfs list -r -o name,type,used,avail,volsize,mountpoint "$POOL"

    seccion "INSTANTÁNEAS"
    zfs list -t snapshot -r -o name,creation,used "$POOL"

    seccion "TAREAS DE INSTANTÁNEAS PERIÓDICAS"
    midclt call pool.snapshottask.query

    seccion "USUARIOS LOCALES"
    midclt call user.query '[["builtin","=",false]]' '{"select":["username","smb","home"]}'

    seccion "RECURSOS SMB"
    midclt call sharing.smb.query

    seccion "ISCSI (targets y extents)"
    midclt call iscsi.target.query
    midclt call iscsi.extent.query '[]' '{"select":["name","type","disk","path"]}'

    seccion "SERVICIOS ACTIVOS"
    midclt call service.query '[["state","=","RUNNING"]]' '{"select":["service"]}'
} > "$SALIDA" 2>&1

# Firma HMAC-SHA256 de todo lo anterior. La comprueba tools/verificar_evidencias.py
FIRMA=$(openssl dgst -sha256 -hmac "$CLAVE_FIRMA" < "$SALIDA" | awk '{print $NF}')
{
    seccion "FIRMA"
    echo "HMAC-SHA256: $FIRMA"
} >> "$SALIDA"

# Mismo propietario que la carpeta compartida, para poder abrirlo desde el cliente
chown --reference="$DESTINO" "$SALIDA" 2>/dev/null
echo "$RESUMEN"
echo
echo "Evidencias guardadas en: $SALIDA"
