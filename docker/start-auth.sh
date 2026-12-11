#!/bin/sh
set -eu
GOTRUE_JWT_SECRET="$(wget -qO- http://runtime:8081/jwt-secret)"
export GOTRUE_JWT_SECRET
exec /usr/local/bin/auth
