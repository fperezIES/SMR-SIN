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

seccion() {
    printf '\n========== %s ==========\n' "$1"
}

{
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

# Mismo propietario que la carpeta compartida, para poder abrirlo desde el cliente
chown --reference="$DESTINO" "$SALIDA" 2>/dev/null
echo "Evidencias guardadas en: $SALIDA"
