#!/bin/sh
# usage: run.sh name
D=scripts/generated/bughunt/character
node_modules/.bin/esbuild $D/$1.ts --bundle --platform=node --format=esm --packages=external --log-level=error '--define:import.meta.env={"DEV":false,"BASE_URL":"/"}' --outfile=$D/out/$1.mjs && node --max-old-space-size=6000 $D/out/$1.mjs
