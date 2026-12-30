#!/bin/sh
# Starts the whole project: ./start.sh
set -e
cd "$(dirname "$0")"
case "$(node -v 2>/dev/null)" in
  v22.*) ;;
  *) echo "Node 22 is needed (found: $(node -v 2>/dev/null || echo none)). With nvm: nvm install 22 && nvm use 22"; exit 1 ;;
esac
if ! docker info >/dev/null 2>&1; then
  echo "Docker is not running. Install and open Docker Desktop, then try again."; exit 1
fi
[ -f .env ] || cp .env.example .env
grep -q '^TOKEN_KEY=.' .env || printf '\nTOKEN_KEY=%s\n' "$(openssl rand -base64 32)" >> .env
npm install
npm run db:up
npm run db:migrate
npm run dev
