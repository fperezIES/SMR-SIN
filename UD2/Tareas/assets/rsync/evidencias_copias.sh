#!/bin/bash
# Recoge las evidencias de la tarea 2.T5 en un fichero de texto.
# Uso (en el servidor, con tu usuario, no con sudo):  bash evidencias_copias.sh

source "$HOME/copias.conf"
SALIDA="$HOME/evidencias_$(hostname -s).txt"

seccion() {
    printf '\n========== %s ==========\n' "$1"
}

{
    seccion "EQUIPO"
    echo "Hostname: $(hostname)"
    echo "Usuario:  $(whoami)"
    echo "Fecha:    $(date '+%F %T %Z')"
    echo "Destino:  $NAS:$DESTINO"

    seccion "PROGRAMACIÓN (crontab)"
    crontab -l

    seccion "SCRIPTS"
    for f in "$HOME"/*.sh; do
        echo "----- $f"
        cat "$f"
    done

    seccion "REGISTRO (últimas 40 líneas)"
    tail -n 40 "$LOG"

    seccion "COPIAS EN EL NAS"
    ssh "$NAS" "ls -la '$DESTINO'"

    seccion "ESPACIO OCUPADO POR CADA COPIA (du cuenta cada enlace duro una sola vez)"
    ssh "$NAS" "cd '$DESTINO' && du -sh 2*"

    seccion "INODOS DE citas.db EN CADA COPIA (mismo número = mismo fichero)"
    ssh "$NAS" "ls -li '$DESTINO'/2*/citas/citas.db"

    seccion "ORIGEN"
    ls -lR "$ORIGEN" | head -n 60
} > "$SALIDA" 2>&1

echo "Evidencias guardadas en: $SALIDA"
