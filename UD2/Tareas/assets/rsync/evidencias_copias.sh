#!/bin/bash
# Recoge las evidencias de la tarea 2.T4 en un fichero de texto.
# Uso (en el servidor, con tu usuario, no con sudo):  bash evidencias_copias.sh

source "$HOME/copias.conf"
SALIDA="$HOME/evidencias_$(hostname -s).txt"
ESPEJO="$(dirname "$DESTINO")/espejo"
# Carpeta oculta de ZFS con las instantáneas del dataset de copias (reto B).
# Se puede entrar en ella (solo lectura) y existe siempre en un dataset ZFS.
SNAPDIR="$(dirname "$DESTINO")/.zfs/snapshot"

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

# Orden en el NAS sin pedir contraseña: si hace falta, falla en lugar de esperar
nas() {
    ssh -o BatchMode=yes -o ConnectTimeout=5 "$NAS" "$@"
}

# --- Comprobaciones de la parte 1 ---

nombre_servidor() {
    hostname -s | grep -Eq '^srv-[a-z]+$' && [ "$(hostname -s)" != "srv-tuapellido" ]
}

datos_clinica() {
    [ "$(stat -c %s "$ORIGEN/citas/citas.db")" = 52428800 ] &&
        [ "$(ls "$ORIGEN"/documentos/informe_*.txt | wc -l)" -ge 29 ]
}

espejo_con_delete() {
    nas "test -d '$ESPEJO/documentos' && test ! -e '$ESPEJO/documentos/informe_1.txt'"
}

copias_versionadas() {
    [ "$(nas "ls -d '$DESTINO'/2*" | wc -l)" -ge 2 ]
}

ultima_correcta() {
    local ultima reciente
    ultima=$(nas "readlink '$DESTINO/ultima'") || return 1
    reciente=$(nas "ls -d '$DESTINO'/2*" | tail -n 1)
    [ -n "$ultima" ] && [ "$ultima" = "$(basename "$reciente")" ]
}

# Algún citas.db de las copias tiene más de un nombre (enlace duro)
enlace_duro() {
    nas "find '$DESTINO' -path '*/citas/citas.db' -links +1" | grep -q .
}

# Línea "0 23 * * * .../copia.sh" (no cuenta las líneas comentadas)
cron_diario() {
    crontab -l | grep -Eq '^[[:space:]]*0[[:space:]]+23[[:space:]]+\*[[:space:]]+\*[[:space:]]+\*[[:space:]]+[^#]*copia\.sh([[:space:]]|$)'
}

sin_prueba_5_minutos() {
    ! crontab -l | grep -Eq '^[[:space:]]*\*/5[[:space:]][^#]*copia\.sh'
}

copias_ok() {
    [ "$(grep -c 'OK copia' "$LOG")" -ge 2 ]
}

# cron lanza las copias en un minuto múltiplo de 5 y en los primeros segundos.
# Cuenta las copias OK cuya línea de inicio cumple eso.
copias_automaticas() {
    awk '
        / Inicio de la copia / { split($2, t, ":"); if (t[2] % 5 == 0 && t[3] <= 5) auto[$NF] = 1 }
        / OK copia / { if (auto[$NF]) n++ }
        END { exit !(n >= 2) }' "$LOG"
}

restauracion_completa() {
    [ -f /tmp/restauracion/citas/citas.db ] && [ -d /tmp/restauracion/documentos ]
}

# --- Comprobaciones del reto A (restic) ---

pass_privada() {
    case "$(stat -c %a "$RESTIC_PASSWORD_FILE")" in
        600|400) return 0 ;;
        *) return 1 ;;
    esac
}

cron_restic() {
    crontab -l | grep -Eq '^[[:space:]]*30[[:space:]]+23[[:space:]]+\*[[:space:]]+\*[[:space:]]+\*[[:space:]]+[^#]*copia_restic\.sh'
}

script_rotacion() {
    local s="$HOME/copia_restic.sh"
    grep -Eq 'keep-daily[ =]7' "$s" && grep -Eq 'keep-weekly[ =]4' "$s" &&
        grep -Eq 'keep-monthly[ =]12' "$s" && grep -q -- '--prune' "$s"
}

script_check() {
    grep -Eq '^[^#]*restic[[:space:]]+check' "$HOME/copia_restic.sh"
}

# Instantáneas de restic en 8 días distintos o más (las 40 falsas de la prueba)
instantaneas_rotacion() {
    [ "$(echo "$RESTIC_SNAPS" | awk '$1 ~ /^[0-9a-f]{8}$/ { print $2 }' | sort -u | wc -l)" -ge 8 ]
}

# La simulación de la rotación ya no borraría nada
rotacion_aplicada() {
    echo "$RESTIC_DRY" | grep -Eq '^keep [0-9]+ snapshots' &&
        ! echo "$RESTIC_DRY" | grep -Eq '^remove [0-9]+ snapshots'
}

# Hay al menos dos versiones distintas de citas.db en las copias de rsync
citas_modificado() {
    [ "$(nas "ls -i '$DESTINO'/2*/citas/citas.db" | awk '{ print $1 }' | sort -u | wc -l)" -ge 2 ]
}

# --- Comprobaciones del reto B (instantáneas ZFS) ---

hay_instantaneas() {
    nas "ls '$SNAPDIR'" | grep -q .
}

instantanea_automatica() {
    nas "ls '$SNAPDIR'" | grep -q '^auto-'
}

# --- Datos de restic: se consultan una sola vez y se usan en el resumen y en el fichero ---

if [ -f "$HOME/restic.env" ]; then
    source "$HOME/restic.env"
    REPO="${RESTIC_REPOSITORY#sftp:*:}"    # quita "sftp:usuario@equipo:"
    RESTIC_SNAPS=$(restic snapshots 2>&1)
    RESTIC_DRY=$(restic forget --keep-daily 7 --keep-weekly 4 --keep-monthly 12 --dry-run 2>&1)
    RESTIC_CHECK=$(restic check 2>&1)
    INFORME_RSYNC=$(nas "grep -rl Informe '$DESTINO' | wc -l")
    INFORME_RESTIC=$(nas "grep -rl Informe '$REPO' | wc -l")
fi

resumen() {
    echo "Resumen automático y orientativo: la nota la pone el profesor."
    echo
    echo "--- Parte 1 ---"
    comprobar obligatorio "Hostname con tu apellido ($(hostname -s))" nombre_servidor
    comprobar obligatorio "rsync instalado" command -v rsync
    comprobar obligatorio "Servicio crond activo" systemctl is-active --quiet crond
    comprobar obligatorio "Datos de la clínica (citas.db de 50 MB e informes)" datos_clinica
    comprobar obligatorio "Clave SSH del servidor (~/.ssh/id_ed25519)" test -f "$HOME/.ssh/id_ed25519"
    comprobar obligatorio "Acceso al NAS sin contraseña ($NAS)" nas true
    comprobar obligatorio "Copia espejo con --delete (sin informe_1.txt)" espejo_con_delete
    comprobar obligatorio "Dos copias versionadas o más en el NAS" copias_versionadas
    comprobar obligatorio "El enlace ultima apunta a la copia más reciente" ultima_correcta
    comprobar obligatorio "citas.db compartido por enlace duro entre copias" enlace_duro
    comprobar obligatorio "Registro con dos copias OK o más" copias_ok
    comprobar obligatorio "Dos copias automáticas (lanzadas por cron) o más" copias_automaticas
    comprobar obligatorio "crontab: copia.sh todos los días a las 23:00" cron_diario
    comprobar obligatorio "crontab: quitada la prueba cada 5 minutos" sin_prueba_5_minutos
    comprobar opcional "Restauración completa en /tmp/restauracion (se borra al reiniciar)" restauracion_completa
    echo
    echo "--- Reto A: restic ---"
    if [ ! -f "$HOME/restic.env" ]; then
        echo "[FALTA] Configuración en ~/restic.env (sin ella no se comprueba el resto del reto)"
    else
        comprobar obligatorio "restic instalado" command -v restic
        comprobar obligatorio "Contraseña en ~/.restic-pass que solo lee tu usuario" pass_privada
        comprobar obligatorio "Repositorio accesible con instantáneas" grep -Eq '^[0-9a-f]{8} ' <<< "$RESTIC_SNAPS"
        comprobar obligatorio "Script ~/copia_restic.sh" test -f "$HOME/copia_restic.sh"
        comprobar obligatorio "El script aplica la rotación 7-4-12 y libera espacio (--prune)" script_rotacion
        comprobar obligatorio "El script comprueba el repositorio (restic check)" script_check
        comprobar obligatorio "crontab: copia_restic.sh todos los días a las 23:30" cron_restic
        comprobar obligatorio "Registro con alguna copia OK restic" grep -q 'OK restic' "$LOG"
        comprobar obligatorio "Instantáneas de prueba de la rotación (8 días distintos o más)" instantaneas_rotacion
        comprobar obligatorio "Rotación aplicada: forget --dry-run ya no borraría nada" rotacion_aplicada
        comprobar obligatorio "restic check sin errores" grep -q 'no errors were found' <<< "$RESTIC_CHECK"
        comprobar obligatorio "citas.db modificado (prueba de deduplicación)" citas_modificado
        comprobar obligatorio "Cifrado: 'Informe' se lee en las copias de rsync" test "${INFORME_RSYNC:-0}" -gt 0
        comprobar obligatorio "Cifrado: 'Informe' no aparece en el repositorio de restic" test "${INFORME_RESTIC:-1}" -eq 0
    fi
    echo
    echo "--- Reto B: instantáneas del dataset de copias ---"
    comprobar obligatorio "El dataset de copias tiene instantáneas" hay_instantaneas
    comprobar opcional "Alguna instantánea de la tarea diaria (auto-...)" instantanea_automatica
}

RESUMEN=$(resumen)

{
    seccion "RESUMEN"
    echo "$RESUMEN"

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
        seccion "RESTIC: CONFIGURACIÓN"
        # Oculta la contraseña si se ha escrito directamente en el fichero
        sed -E 's/(RESTIC_PASSWORD=).*/\1*****/' "$HOME/restic.env"
        restic version
        ls -l "$RESTIC_PASSWORD_FILE"

        seccion "RESTIC: INSTANTÁNEAS"
        echo "$RESTIC_SNAPS"

        seccion "RESTIC: SIMULACIÓN DE LA ROTACIÓN (forget --dry-run)"
        echo "$RESTIC_DRY"

        seccion "RESTIC: ESPACIO (cada trozo de datos cuenta una sola vez)"
        restic stats --mode raw-data
        ssh "$NAS" "du -sh '$REPO'"

        seccion "RESTIC: COMPROBACIÓN DEL REPOSITORIO"
        echo "$RESTIC_CHECK"

        seccion "CIFRADO: FICHEROS DEL NAS QUE CONTIENEN EL TEXTO 'Informe'"
        echo "Copias de rsync:    $INFORME_RSYNC"
        echo "Repositorio restic: $INFORME_RESTIC"
    fi

    # Reto B: instantáneas de ZFS del dataset de copias, vistas desde el servidor.
    seccion "INSTANTÁNEAS ZFS DEL DATASET DE COPIAS (reto B)"
    if ! ssh "$NAS" "test -d '$SNAPDIR'"; then
        echo "El destino no es un dataset ZFS: no hay instantáneas."
    elif [ -z "$(ssh "$NAS" "ls '$SNAPDIR'")" ]; then
        echo "El dataset no tiene instantáneas: no se ha hecho el reto B."
    else
        ssh "$NAS" "ls -lt '$SNAPDIR'"
    fi

    seccion "ORIGEN"
    ls -lR "$ORIGEN" | head -n 60
} > "$SALIDA" 2>&1

echo "$RESUMEN"
echo
echo "Evidencias guardadas en: $SALIDA"
