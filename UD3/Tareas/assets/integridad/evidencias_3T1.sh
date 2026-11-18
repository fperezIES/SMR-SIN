#!/bin/bash
# Recoge las evidencias de la tarea 3.T1 en ~/cripto/evidencias_3T1_<equipo>.txt
# Uso (con tu usuario, NO con sudo, y con el contenedor montado en ~/historias):
#     bash evidencias_3T1.sh
# Puedes ejecutarlo tantas veces como quieras: cada vez rehace el fichero.
# Las comprobaciones usan LC_ALL=C para no depender del idioma del sistema
# (en español, sha256sum escribe "La suma coincide" en lugar de "OK").

C="$HOME/cripto"
EQUIPO="$(hostname -s)"
MARCA="MARCA-$EQUIPO"
SALIDA="$C/evidencias_3T1_$EQUIPO.txt"
OK=()
FALTA=()

seccion() { printf '\n========== %s ==========\n' "$1"; }
bien()    { OK+=("$1"); }
mal()     { FALTA+=("$1"); }
marcas()  { grep -a -o "$MARCA" "$1" 2>/dev/null | wc -l; }

if [ "$(id -u)" -eq 0 ]; then
    echo "Ejecuta el script con tu usuario, sin sudo: bash evidencias_3T1.sh"
    exit 1
fi
if [ ! -d "$C" ]; then
    echo "No existe la carpeta $C. Créala y haz la práctica dentro de ella."
    exit 1
fi

{
    seccion "EQUIPO"
    echo "Equipo:  $(hostname)"
    echo "Usuario: $(whoami)"
    echo "Fecha:   $(date '+%F %T %Z')"
    echo "Sistema: $(cat /etc/almalinux-release 2>/dev/null || uname -sr)"
    echo "Marca:   $MARCA"

    # -----------------------------------------------------------------------
    seccion "1. INTEGRIDAD DE LOS PRESUPUESTOS (sha256sum -c)"
    if [ -f "$C/presupuestos/SHA256SUMS" ]; then
        (cd "$C/presupuestos" && sha256sum -c SHA256SUMS 2>&1)
        if (cd "$C/presupuestos" && LC_ALL=C sha256sum -c SHA256SUMS 2>/dev/null | grep -q FAILED); then
            bien "Presupuestos comprobados: se detecta el fichero manipulado"
        else
            mal "Presupuestos: no aparece ningún FAILED (¿has modificado los ficheros?)"
        fi
    else
        echo "No se encuentra $C/presupuestos/SHA256SUMS"
        mal "Presupuestos: no se han descargado y descomprimido en ~/cripto"
    fi

    # -----------------------------------------------------------------------
    seccion "2. INSTALADOR DE VERACRYPT COMPROBADO ANTES DE INSTALAR"
    RPM="$(ls "$C"/veracrypt-console-*.rpm 2>/dev/null | head -1)"
    SUMS="$(ls "$C"/veracrypt-*-sha256sum.txt 2>/dev/null | head -1)"
    if [ -n "$RPM" ] && [ -n "$SUMS" ]; then
        (cd "$C" && sha256sum -c "$(basename "$SUMS")" --ignore-missing 2>/dev/null)
        if (cd "$C" && LC_ALL=C sha256sum -c "$(basename "$SUMS")" --ignore-missing 2>/dev/null | grep -q ': OK'); then
            bien "Hash del instalador de VeraCrypt comprobado"
        else
            mal "El hash del instalador de VeraCrypt no coincide"
        fi
    else
        echo "No están el .rpm y el fichero de hashes de VeraCrypt en $C"
        mal "Falta descargar el instalador de VeraCrypt y su fichero de hashes en ~/cripto"
    fi
    if command -v veracrypt >/dev/null; then
        veracrypt --text --version
        rpm -q veracrypt-console 2>/dev/null
        bien "VeraCrypt instalado"
    else
        mal "VeraCrypt no está instalado"
    fi

    # -----------------------------------------------------------------------
    seccion "3. FICHERO CIFRADO CON GPG"
    GPG="$C/informe_laboratorio.txt.gpg"
    if [ -f "$GPG" ]; then
        ls -l "$GPG"
        file "$GPG"
        echo "Marcas legibles dentro del .gpg: $(marcas "$GPG")"
        if LC_ALL=C file "$GPG" | grep -q 'symmetric key encrypted'; then
            bien "informe_laboratorio.txt.gpg cifrado con contraseña (simétrico)"
        else
            mal "informe_laboratorio.txt.gpg no parece cifrado con gpg -c"
        fi
    else
        echo "No existe $GPG"
        mal "Falta informe_laboratorio.txt.gpg"
    fi
    if [ -f "$C/informe_laboratorio.txt" ]; then
        echo "El original sin cifrar SIGUE en la carpeta: $C/informe_laboratorio.txt"
        mal "El informe original sin cifrar no se ha borrado"
    else
        echo "El original sin cifrar no está en la carpeta."
        [ -f "$GPG" ] && bien "Informe original borrado"
    fi

    # -----------------------------------------------------------------------
    seccion "4. CONTENEDOR VERACRYPT"
    HC="$C/historias.hc"
    if [ -f "$HC" ]; then
        ls -l "$HC"
        file "$HC"
        echo "Marcas legibles en el fichero .hc (en bruto): $(marcas "$HC")"
        [ "$(marcas "$HC")" -eq 0 ] && bien "En el contenedor en bruto no se lee ninguna historia"
    else
        echo "No existe $HC"
        mal "Falta el contenedor historias.hc"
    fi
    echo
    echo "Volúmenes montados:"
    veracrypt --text --list 2>&1
    if veracrypt --text --list 2>/dev/null | grep -q "$HC"; then
        echo
        ls -l "$HOME/historias"
        N=$(cat "$HOME"/historias/* 2>/dev/null | grep -a -o "$MARCA" | wc -l)
        echo "Marcas dentro del contenedor montado: $N"
        if [ "$N" -ge 3 ]; then
            bien "Contenedor montado con $N historias dentro"
        else
            mal "El contenedor montado tiene menos de 3 historias con tu marca"
        fi
        echo
        echo "Fichero de hashes de las historias:"
        if [ -f "$HOME/historias/SHA256SUMS" ]; then
            cat "$HOME/historias/SHA256SUMS"
            (cd "$HOME/historias" && sha256sum -c SHA256SUMS 2>&1)
            if (cd "$HOME/historias" && LC_ALL=C sha256sum -c SHA256SUMS >/dev/null 2>&1) \
                && [ "$(grep -c 'paciente_' "$HOME/historias/SHA256SUMS")" -ge 3 ]; then
                bien "SHA256SUMS de las historias generado y correcto"
            else
                mal "El SHA256SUMS de las historias no incluye las 3 historias o alguna no coincide: genéralo de nuevo"
            fi
        else
            echo "No existe $HOME/historias/SHA256SUMS"
            mal "Falta generar el fichero SHA256SUMS de las historias"
        fi
    else
        mal "El contenedor no está montado en ~/historias: móntalo y vuelve a ejecutar el script"
    fi

    # -----------------------------------------------------------------------
    seccion "RESUMEN"
    for m in "${OK[@]}";    do echo "[OK]    $m"; done
    for m in "${FALTA[@]}"; do echo "[FALTA] $m"; done
} > "$SALIDA" 2>&1

sed -n '/= RESUMEN =/,$p' "$SALIDA"
echo
echo "Evidencias guardadas en: $SALIDA"
