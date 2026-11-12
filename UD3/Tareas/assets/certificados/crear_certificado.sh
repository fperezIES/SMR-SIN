#!/bin/bash
# Tarea 3.T2: crea una CA de pruebas y tu certificado personal (.p12) firmado por ella.
# Uso (con tu usuario, no con sudo):  bash crear_certificado.sh "Nombre Apellido1 Apellido2" correo@ejemplo.com
#
# Los certificados de verdad los emite una CA reconocida (FNMT, ACCV, Policía Nacional...)
# después de comprobar tu identidad. Aquí la CA es de mentira y vive en tu máquina:
# sirve para ver qué hay dentro de un certificado y cómo funciona la cadena de confianza.

set -e

NOMBRE="$1"
CORREO="$2"
if [ -z "$NOMBRE" ] || [ -z "$CORREO" ]; then
    echo "Uso: bash $0 \"Nombre Apellido1 Apellido2\" correo@ejemplo.com"
    exit 1
fi

EQUIPO="$(hostname -s)"
DIR="$HOME/certificado"
mkdir -p "$DIR"
cd "$DIR"
umask 077    # los ficheros que se crean solo los puede leer tu usuario

paso() {
    printf '\n\033[1;34m==> %s\033[0m\n' "$1"
}
ejecuta() {
    # Muestra el comando (con comillas en los argumentos que tienen espacios) y lo ejecuta
    local linea="" a
    for a in "$@"; do
        case "$a" in *" "*) linea+=" \"$a\"" ;; *) linea+=" $a" ;; esac
    done
    printf '\033[0;32m$%s\033[0m\n' "$linea"
    "$@"
}

# ---------------------------------------------------------------------------
paso "1. La CA de pruebas crea su par de claves y su certificado raíz (autofirmado)"
if [ -f ca_pruebas.crt ]; then
    echo "Ya existe ca_pruebas.crt: se reutiliza."
else
    ejecuta openssl req -x509 -utf8 -quiet -newkey rsa:3072 -noenc -days 730 \
        -keyout ca_pruebas.key -out ca_pruebas.crt \
        -subj "/C=ES/O=IES - Pruebas SMR/CN=CA de pruebas SMR ($EQUIPO)" \
        -addext "basicConstraints=critical,CA:TRUE" \
        -addext "keyUsage=critical,keyCertSign,cRLSign"
fi

# ---------------------------------------------------------------------------
paso "2. Tú creas tu par de claves y una solicitud de certificado (CSR)"
ejecuta openssl req -new -utf8 -quiet -newkey rsa:3072 -noenc \
    -keyout usuario.key -out usuario.csr \
    -subj "/C=ES/O=IES - Pruebas SMR/CN=$NOMBRE - PRUEBAS/emailAddress=$CORREO"

# ---------------------------------------------------------------------------
paso "3. La CA comprueba la solicitud y firma tu certificado (válido 1 año)"
cat > usuario.ext <<EOF
basicConstraints = critical, CA:FALSE
keyUsage = critical, digitalSignature, nonRepudiation, keyEncipherment
extendedKeyUsage = clientAuth, emailProtection
subjectAltName = email:$CORREO
EOF
ejecuta openssl x509 -req -in usuario.csr -days 365 \
    -CA ca_pruebas.crt -CAkey ca_pruebas.key -CAcreateserial \
    -extfile usuario.ext -out usuario.crt

# ---------------------------------------------------------------------------
paso "4. Se empaquetan tu certificado y tu clave privada en un .p12 protegido con contraseña"
echo "Elige una contraseña para el .p12 (te la pedirá dos veces; no se ve al escribir)."
ejecuta openssl pkcs12 -export -inkey usuario.key -in usuario.crt -certfile ca_pruebas.crt \
    -name "$NOMBRE - PRUEBAS" -out "certificado_$EQUIPO.p12"

# La clave privada suelta ya no hace falta: está dentro del .p12
rm -f usuario.key usuario.csr usuario.ext ca_pruebas.srl

# ---------------------------------------------------------------------------
paso "5. Resultado"
ls -l "$DIR"
echo
openssl x509 -in usuario.crt -noout -nameopt utf8,sep_comma_plus_space -subject -issuer -dates -fingerprint -sha256
echo
echo "Ficheros para llevar a tu equipo (con scp):"
echo "  - $DIR/certificado_$EQUIPO.p12   -> tu certificado y tu clave privada (¡secreto!)"
echo "  - $DIR/ca_pruebas.crt              -> el certificado raíz de la CA (público)"
