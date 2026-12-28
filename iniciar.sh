#!/bin/sh
cd "$(dirname "$0")" || exit 1
command -v npm >/dev/null || { echo "Instala Node.js desde https://nodejs.org"; exit 1; }
[ -f node_modules/.package-lock.json ] || npm install || exit 1
npm run dev
