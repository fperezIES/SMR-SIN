#!/bin/bash
# Copia versionada de ORIGEN en el NAS con rsync y enlaces duros.
# Cada ejecución crea una carpeta con la fecha y la hora. Los ficheros que
# no han cambiado desde la copia anterior no se transfieren ni ocupan espacio:
# son enlaces duros a la copia anterior (opción --link-dest).

source "$HOME/copias.conf"
FECHA=$(date +%F_%H%M)

registrar() {
    echo "$(date '+%F %T') $1" >> "$LOG"
}

registrar "Inicio de la copia $FECHA"

# Crea la carpeta del equipo en el NAS (solo hace algo la primera vez)
ssh "$NAS" "mkdir -p '$DESTINO'" >> "$LOG" 2>&1

if rsync -a --stats --link-dest="$DESTINO/ultima" \
        "$ORIGEN" "$NAS:$DESTINO/$FECHA" >> "$LOG" 2>&1; then
    # El enlace simbólico "ultima" apunta siempre a la copia más reciente
    ssh "$NAS" "ln -sfn '$FECHA' '$DESTINO/ultima'"
    registrar "OK copia $FECHA"
else
    registrar "ERROR en la copia $FECHA"
    exit 1
fi
