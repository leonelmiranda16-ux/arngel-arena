#!/bin/sh
cd "$(dirname "$0")" || exit 1
command -v node >/dev/null || { echo "Falta Node.js: instálalo desde https://nodejs.org"; exit 1; }
[ -d node_modules/fflate ] || npm install || exit 1
echo "Abre http://localhost:3000"
npm run dev
