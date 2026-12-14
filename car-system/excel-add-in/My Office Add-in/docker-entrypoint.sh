#!/bin/sh
set -eu

if [ ! -s /etc/nginx/certs/addin.crt ] || [ ! -s /etc/nginx/certs/addin.key ]; then
    host="${CAR_ADDIN_HOST:-localhost}"
    openssl req -x509 -nodes -days 825 -newkey rsa:2048 \
        -keyout /etc/nginx/certs/addin.key \
        -out /etc/nginx/certs/addin.crt \
        -subj "/CN=${host}" \
        -addext "subjectAltName=DNS:${host},IP:127.0.0.1"
    chmod 600 /etc/nginx/certs/addin.key
    chmod 644 /etc/nginx/certs/addin.crt
fi

exec nginx -g "daemon off;"
