#!/bin/busybox sh
set -eu
PGRST_JWT_SECRET="$(/bin/busybox wget -qO- http://runtime:8081/jwt-secret)"
export PGRST_JWT_SECRET
exec /bin/postgrest
