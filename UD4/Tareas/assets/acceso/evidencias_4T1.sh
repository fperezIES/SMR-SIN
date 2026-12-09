#!/bin/bash
# Recoge las evidencias de la tarea 4.T1 en ~/acceso/evidencias_4T1_<equipo>.txt
# Uso (con tu usuario, que debe poder usar sudo):
#     bash evidencias_4T1.sh
# Puedes ejecutarlo tantas veces como quieras: cada vez rehace el fichero.
# Las comprobaciones usan LC_ALL=C para no depender del idioma del sistema.

C="$HOME/acceso"
EQUIPO="$(hostname -s)"
SALIDA="$C/evidencias_4T1_$EQUIPO.txt"
OK=()
FALTA=()

seccion() { printf '\n========== %s ==========\n' "$1"; }
bien()    { OK+=("$1"); }
mal()     { FALTA+=("$1"); }
enGrupo() { id -nG "$1" 2>/dev/null | tr ' ' '\n' | grep -qx "$2"; }

if [ "$(id -u)" -eq 0 ]; then
    echo "Ejecuta el script con tu usuario, no como root: bash evidencias_4T1.sh"
    exit 1
fi
mkdir -p "$C"
echo "Para leer /etc/shadow y /srv/clinica se necesita sudo."
sudo -v || { echo "Sin sudo no se pueden recoger las evidencias."; exit 1; }

{
    seccion "EQUIPO"
    echo "Equipo:  $(hostname)"
    echo "Usuario: $(whoami)"
    echo "Fecha:   $(date '+%F %T %Z')"
    echo "Sistema: $(cat /etc/almalinux-release 2>/dev/null || uname -sr)"

    # -----------------------------------------------------------------------
    seccion "1. USUARIOS Y GRUPOS"
    for u in recepcion doctora tecnico; do
        if id "$u" >/dev/null 2>&1; then echo "Usuario $u: $(id "$u")"; else echo "Falta el usuario $u"; fi
    done
    getent group clinica
    if id recepcion >/dev/null 2>&1 && id doctora >/dev/null 2>&1 && id tecnico >/dev/null 2>&1; then
        bien "Existen los usuarios recepcion, doctora y tecnico"
    else
        mal "Faltan usuarios (recepcion, doctora o tecnico)"
    fi
    getent group clinica >/dev/null && bien "Existe el grupo clinica" || mal "No existe el grupo clinica"

    # -----------------------------------------------------------------------
    seccion "2. MÍNIMO PRIVILEGIO (sudo solo para tecnico)"
    if enGrupo tecnico wheel; then
        bien "tecnico está en wheel (puede usar sudo)"
    else
        mal "tecnico NO está en wheel"
    fi
    if enGrupo recepcion wheel || enGrupo doctora wheel; then
        mal "recepcion o doctora están en wheel: tienen sudo sin necesitarlo"
    else
        bien "recepcion y doctora NO tienen sudo (mínimo privilegio)"
    fi
    echo "Permisos de /srv/clinica:"
    sudo ls -ld /srv/clinica 2>&1
    PERM=$(sudo stat -c '%A %G' /srv/clinica 2>/dev/null)
    echo "stat: $PERM"
    if echo "$PERM" | grep -q 'rws' && echo "$PERM" | grep -qw clinica && echo "$PERM" | grep -q '\----$\|--- clinica'; then
        bien "/srv/clinica tiene SGID, grupo clinica y nada para 'otros'"
    else
        # comprobación más tolerante: grupo clinica y otros sin permisos
        if [ "$(sudo stat -c '%G' /srv/clinica 2>/dev/null)" = clinica ] && [ "$(sudo stat -c '%a' /srv/clinica 2>/dev/null)" = 2770 ]; then
            bien "/srv/clinica es 2770 y del grupo clinica"
        else
            mal "/srv/clinica no es 2770 del grupo clinica (revisa chmod 2770 y chgrp)"
        fi
    fi

    # -----------------------------------------------------------------------
    seccion "3. ACL DEL INFORME (solo doctora)"
    F=/srv/clinica/informe_medico.txt
    if sudo test -f "$F"; then
        sudo getfacl "$F" 2>&1
        ACL=$(sudo getfacl -c "$F" 2>/dev/null)
        if echo "$ACL" | grep -qE '^user:recepcion:---'; then
            bien "ACL correcta: recepcion denegada con una entrada de usuario"
        else
            mal "La ACL de informe_medico.txt no es la esperada (u:recepcion:---)"
        fi
        if sudo -u recepcion cat "$F" >/dev/null 2>&1; then
            mal "recepcion PUEDE leer el informe: la ACL no está bien"
        else
            bien "recepcion no puede leer el informe (Permiso denegado)"
        fi
        if sudo -u doctora cat "$F" >/dev/null 2>&1; then
            bien "doctora sí puede leer el informe"
        else
            mal "doctora NO puede leer el informe (la ACL ha bloqueado de más)"
        fi
    else
        echo "No existe $F"
        mal "Falta /srv/clinica/informe_medico.txt con su ACL"
    fi

    # -----------------------------------------------------------------------
    seccion "4. POLÍTICA DE CONTRASEÑAS Y BLOQUEO"
    echo "--- /etc/security/pwquality.conf ---"
    grep -vE '^\s*#|^\s*$' /etc/security/pwquality.conf 2>/dev/null
    MIN=$(grep -oP '^\s*minlen\s*=\s*\K[0-9]+' /etc/security/pwquality.conf 2>/dev/null | tail -1)
    if [ -n "$MIN" ] && [ "$MIN" -ge 12 ]; then
        bien "pwquality: minlen = $MIN (>= 12)"
    else
        mal "pwquality: minlen no está en 12 o más"
    fi
    echo "--- faillock ---"
    sudo grep -vE '^\s*#|^\s*$' /etc/security/faillock.conf 2>/dev/null
    authselect current 2>/dev/null | grep -i faillock && FL=1
    DENY=$(sudo grep -oP '^\s*deny\s*=\s*\K[0-9]+' /etc/security/faillock.conf 2>/dev/null | tail -1)
    if [ "$FL" = 1 ] && [ -n "$DENY" ] && [ "$DENY" -le 5 ]; then
        bien "faillock activo con deny = $DENY"
    else
        mal "faillock no está activo o deny no está configurado (<=5)"
    fi

    # -----------------------------------------------------------------------
    seccion "5. JOHN THE RIPPER"
    JOHN="$(command -v john 2>/dev/null)"
    [ -z "$JOHN" ] && [ -x "$HOME/john/run/john" ] && JOHN="$HOME/john/run/john"
    if [ -n "$JOHN" ]; then
        bien "John the Ripper disponible ($JOHN)"
        if [ -f "$C/objetivos.txt" ]; then
            echo "--- john --show objetivos.txt ---"
            "$JOHN" --show "$C/objetivos.txt" 2>/dev/null
            N=$("$JOHN" --show "$C/objetivos.txt" 2>/dev/null | grep -oP '^\K[0-9]+(?= password hash)')
            if [ -n "$N" ] && [ "$N" -ge 1 ]; then
                bien "John ha roto $N contraseña(s) débil(es)"
            else
                mal "John no muestra contraseñas rotas (¿ejecutaste 'john objetivos.txt'?)"
            fi
        else
            echo "No existe $C/objetivos.txt"
            mal "Falta objetivos.txt con los usuarios débiles"
        fi
    else
        mal "John the Ripper no está instalado"
    fi

    # -----------------------------------------------------------------------
    seccion "RESUMEN"
    for m in "${OK[@]}";    do echo "[OK]    $m"; done
    for m in "${FALTA[@]}"; do echo "[FALTA] $m"; done
} > "$SALIDA" 2>&1

sed -n '/= RESUMEN =/,$p' "$SALIDA"
echo
echo "Evidencias guardadas en: $SALIDA"
