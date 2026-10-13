#!/bin/bash
# Cuenta cuántas veces aparece tu marca en el disco de prácticas, leyéndolo
# en bruto (sin pasar por el sistema de ficheros), y lo añade a las evidencias.
# Uso:  sudo bash comprobar.sh "Descripción del paso"
# Por defecto usa /dev/sdb. Para otro disco:  sudo DISCO=/dev/sdc bash comprobar.sh "..."

DISCO="${DISCO:-/dev/sdb}"
USUARIO="${SUDO_USER:-$(id -un)}"
CASA=$(getent passwd "$USUARIO" | cut -d: -f6)
CASA="${CASA:-$HOME}"
SALIDA="$CASA/evidencias_borrado_$(hostname -s).txt"
MARCA="MARCA-$(hostname -s)"

if [ "$(id -u)" -ne 0 ]; then
    echo "Ejecútalo con sudo: sudo bash comprobar.sh \"Descripción del paso\""
    exit 1
fi
if [ ! -b "$DISCO" ]; then
    echo "No existe el disco $DISCO. Comprueba el nombre con lsblk."
    exit 1
fi
# Protección: nunca trabajar sobre el disco del sistema
RAIZ=$(findmnt -n -o SOURCE /)
if lsblk -n -o NAME -p "$DISCO" | grep -qx "$RAIZ"; then
    echo "$DISCO contiene el sistema operativo. Usa el disco de prácticas."
    exit 1
fi

{
    printf '\n========== %s ==========\n' "${1:-Sin descripción}"
    echo "Equipo: $(hostname)   Fecha: $(date '+%F %T')"
    lsblk -o NAME,SIZE,FSTYPE,LABEL,UUID,MOUNTPOINT "$DISCO"
    echo "Marca buscada: $MARCA"
    echo "Apariciones en el disco en bruto: $(grep -a -o "$MARCA" "$DISCO" | wc -l)"
} | tee -a "$SALIDA"
chown "$USUARIO": "$SALIDA"
