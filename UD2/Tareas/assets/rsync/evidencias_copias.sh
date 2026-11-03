#!/bin/bash
# Recoge las evidencias de la tarea 2.T4 en un fichero de texto.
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

    # Reto A: solo si se ha configurado restic
    if [ -f "$HOME/restic.env" ]; then
        source "$HOME/restic.env"
        REPO="${RESTIC_REPOSITORY#sftp:*:}"    # quita "sftp:usuario@equipo:"

        seccion "RESTIC: CONFIGURACIÓN"
        # Oculta la contraseña si se ha escrito directamente en el fichero
        sed -E 's/(RESTIC_PASSWORD=).*/\1*****/' "$HOME/restic.env"
        restic version
        ls -l "$RESTIC_PASSWORD_FILE"

        seccion "RESTIC: INSTANTÁNEAS"
        restic snapshots

        seccion "RESTIC: ESPACIO (cada trozo de datos cuenta una sola vez)"
        restic stats --mode raw-data
        ssh "$NAS" "du -sh '$REPO'"

        seccion "RESTIC: COMPROBACIÓN DEL REPOSITORIO"
        restic check

        seccion "CIFRADO: FICHEROS DEL NAS QUE CONTIENEN EL TEXTO 'Informe'"
        echo "Copias de rsync:    $(ssh "$NAS" "grep -rl Informe '$DESTINO' | wc -l")"
        echo "Repositorio restic: $(ssh "$NAS" "grep -rl Informe '$REPO' | wc -l")"
    fi

    # Reto B: instantáneas de ZFS del dataset de copias, vistas desde el servidor.
    # La carpeta .zfs está oculta, pero se puede entrar en ella (solo lectura).
    SNAPDIR="$(dirname "$DESTINO")/.zfs/snapshot"
    seccion "INSTANTÁNEAS ZFS DEL DATASET DE COPIAS (reto B)"
    if ssh "$NAS" "test -d '$SNAPDIR'"; then
        ssh "$NAS" "ls -l '$SNAPDIR'"
    else
        echo "No hay instantáneas: el destino no es un dataset ZFS o no se ha hecho el reto B."
    fi

    seccion "ORIGEN"
    ls -lR "$ORIGEN" | head -n 60
} > "$SALIDA" 2>&1

echo "Evidencias guardadas en: $SALIDA"
