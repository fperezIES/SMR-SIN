#!/bin/bash
# Comprueba las medidas de defensa de la tarea 4.T2 en AlmaLinux.
# Uso (con tu usuario, que debe poder usar sudo):
#     bash comprobar_4T2.sh
# Informa de si GRUB está protegido con contraseña y de si hay cifrado LUKS.

SALIDA="$HOME/fisico/comprobar_4T2.txt"
mkdir -p "$HOME/fisico"
OK=()
FALTA=()
seccion() { printf '\n========== %s ==========\n' "$1"; }
bien() { OK+=("$1"); }
mal()  { FALTA+=("$1"); }

echo "Se necesita sudo para leer la configuración de GRUB."
sudo -v || { echo "Sin sudo no se puede comprobar."; exit 1; }

{
    seccion "EQUIPO"
    echo "Equipo:  $(hostname)"
    echo "Fecha:   $(date '+%F %T %Z')"
    echo "Sistema: $(cat /etc/almalinux-release 2>/dev/null || uname -sr)"

    seccion "1. CONTRASEÑA DE GRUB"
    if sudo test -f /boot/grub2/user.cfg && sudo grep -q 'GRUB2_PASSWORD' /boot/grub2/user.cfg; then
        echo "/boot/grub2/user.cfg contiene GRUB2_PASSWORD (hash de la contraseña)."
        bien "GRUB protegido con contraseña (grub2-setpassword)"
    else
        echo "No se encuentra una contraseña de GRUB en /boot/grub2/user.cfg"
        mal "GRUB sin contraseña: ejecuta 'sudo grub2-setpassword'"
    fi
    # Comprueba que la configuración exige autenticación para editar
    GCFG=$(sudo find /boot -name grub.cfg 2>/dev/null | head -1)
    if [ -n "$GCFG" ] && sudo grep -q 'superusers' "$GCFG"; then
        echo "$GCFG define 'superusers' (edición protegida)."
    fi

    seccion "2. CIFRADO DE DISCO (LUKS)"
    lsblk 2>/dev/null
    if sudo blkid 2>/dev/null | grep -qi crypto_LUKS; then
        echo "Hay al menos un volumen cifrado con LUKS."
        bien "Volumen LUKS presente"
    else
        echo "No hay volúmenes LUKS en este sistema."
        echo "(Informativo: el cifrado de disco se trabaja en la UD03; no es obligatorio aquí.)"
    fi

    seccion "RESUMEN"
    for m in "${OK[@]}";    do echo "[OK]    $m"; done
    for m in "${FALTA[@]}"; do echo "[FALTA] $m"; done
} > "$SALIDA" 2>&1

sed -n '/= RESUMEN =/,$p' "$SALIDA"
echo
echo "Resultado guardado en: $SALIDA"
