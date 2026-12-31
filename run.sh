#!/usr/bin/env bash
set -euo pipefail

blood_bin="${BLOOD:-/home/tz/.local/blood/blood}"
blood_src="${BLOOD_SRC:-/home/tz/.local/blood/src}"
preview_height="${PREVIEW_HEIGHT:-360}"
src_file="game/screens/draw.blood" # build.sh wants one file with `draw`
out_dir="game/web"
tmp_dir="game/blood-tmp"
rooms_port="${ROOMS_PORT:-8082}"

cmd_art() {
  python3 assets/build_art.py &
  python3 assets/build_floors.py
  wait $!
}

cmd_build() {
  echo "building ${src_file} -> ${out_dir}/surface.wasm"
  rm -rf "${tmp_dir}"
  # build.sh copies only one file (as view.blood), so put the rest of the game next to it.
  # start empty: a file that is moved or deleted here would stay there, and its functions would exist twice
  local package_dir="${blood_src}/.blood/ui-preview/pkg/preview"
  rm -rf "${package_dir}"
  mkdir -p "${package_dir}"
  rsync -am --exclude=/web --exclude="/${src_file#game/}" --include='*/' --include='*.blood' --exclude='*' game/ "${package_dir}/"
  PREVIEW_HEIGHT="${preview_height}" BLOOD="${blood_bin}" \
    "${blood_src}/tools/ui-preview/build.sh" "${src_file}" "${tmp_dir}"
  cp "${tmp_dir}/surface.wasm" "${out_dir}/"
  rm -rf "${tmp_dir}"
  echo "ok: updated ${out_dir}/surface.wasm"
  bun run --cwd site build:game
}

cmd_serve() {
  # the home page, and the game behind its Play button (site/public/game links to game/web).
  # dev first builds game/web/src into game/web/dist. after an edit there: bun run --cwd site build:game, then reload
  [ -d site/node_modules ] || bun install --cwd site
  # the dev server has no party rooms, so the party server runs next to it, as on Vercel and Railway.
  # it reads surface.wasm once: after ./run.sh build start this again
  export ROOMS_SECRET
  ROOMS_SECRET="$(openssl rand -hex 32)"
  (cd site && ROOMS_ORIGINS=http://localhost:8080 PORT="${rooms_port}" \
    exec bun -e "import { run_server } from './server.ts'; await run_server({ client_dir: 'public' })") &
  trap "kill $! 2>/dev/null || true" EXIT
  ROOMS_URL="http://localhost:${rooms_port}" bun run --cwd site dev
}

cmd_online() {
  local online_port="${PORT:-8081}"
  local image_name="${IMAGE_NAME:-floor-zero}"
  local container_name="${CONTAINER_NAME:-floor-zero-online}"
  local env_args=()

  if [ -n "${ONLINE_ENV:-}" ]; then
    if [ ! -f "${ONLINE_ENV}" ]; then
      echo "error: ONLINE_ENV file not found: ${ONLINE_ENV}" >&2
      exit 1
    fi
    env_args=(--env-file "${ONLINE_ENV}")
  else
    echo "note: ONLINE_ENV is not set; starting without env file (site/.env is not loaded)"
  fi

  docker build -t "${image_name}" .
  docker rm -f "${container_name}" >/dev/null 2>&1 || true
  exec docker run --rm \
    --name "${container_name}" \
    --add-host=host.docker.internal:host-gateway \
    "${env_args[@]}" \
    -e PORT=8080 \
    -p "127.0.0.1:${online_port}:8080" \
    "${image_name}"
}

# makes the finished site in site/.vercel/output. vercel.json runs this too, for the test page of a pull request
cmd_vercel_build() {
  (
    cd site
    [ -d node_modules ] || bun install --frozen-lockfile
    bun run build:game
    # the settings of my own computer must not get into the build
    env -u DATABASE_URL -u BETTER_AUTH_SECRET -u BETTER_AUTH_URL -u ROOMS_SECRET VERCEL=1 bunx vite build
    # nobody needs the tests and the game source there
    (cd .vercel/output/static/game && rm -rf src tsconfig.json dist/audio.js sounds.html)
    if grep -rqE 'neon\.tech|(BETTER_AUTH|ROOMS)_SECRET=' .vercel/output; then
      echo "error: a secret got into the build, nothing was sent" >&2
      exit 1
    fi
  )
}

cmd_vercel() {
  # builds here and sends only the finished site, no sources. how it is set up: docs/online.md
  # without this file vercel would make a new project
  if ! grep -qs '"projectName":"floor-zero"' site/.vercel/project.json; then
    echo "error: first run: cd site && vercel link --project floor-zero --scope 0xdev-team" >&2
    exit 1
  fi
  cmd_vercel_build
  (cd site && vercel deploy --prebuilt "$@")
}

case "${1:-all}" in
  vercel-build)
    cmd_vercel_build
    ;;
  vercel)
    shift
    cmd_vercel "$@"
    ;;
  art)
    cmd_art
    ;;
  build)
    cmd_build
    ;;
  serve | dev)
    cmd_serve
    ;;
  online)
    cmd_online
    ;;
  all)
    cmd_build
    cmd_serve
    ;;
  *)
    echo "usage: ./run.sh [all | art | build | serve | dev | online | vercel [--prod]]"
    exit 1
    ;;
esac
