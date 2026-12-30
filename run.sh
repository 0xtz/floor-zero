#!/usr/bin/env bash
set -euo pipefail

blood_bin="${BLOOD:-/home/tz/.local/blood/blood}"
blood_src="${BLOOD_SRC:-/home/tz/.local/blood/src}"
preview_height="${PREVIEW_HEIGHT:-360}"
src_file="game/floor_zero_ui.blood"
out_dir="game/web"
tmp_dir="game/blood-tmp"

cmd_art() {
  python3 assets/build_art.py
}

cmd_build() {
  echo "building ${src_file} -> ${out_dir}/surface.wasm"
  rm -rf "${tmp_dir}"
  # build.sh stages only one view file, so put the other game files next to it
  mkdir -p "${blood_src}/.blood/ui-preview/pkg/preview"
  cp game/content.blood game/map.blood game/dungeon.blood "${blood_src}/.blood/ui-preview/pkg/preview/"
  PREVIEW_HEIGHT="${preview_height}" BLOOD="${blood_bin}" \
    "${blood_src}/tools/ui-preview/build.sh" "${src_file}" "${tmp_dir}"
  cp "${tmp_dir}/surface.wasm" "${tmp_dir}/view.txt" "${out_dir}/"
  rm -rf "${tmp_dir}"
  echo "ok: updated ${out_dir}/surface.wasm and ${out_dir}/view.txt"
}

cmd_serve() {
  # the home page, and the game behind its Play button (site/public/game links to game/web)
  [ -d site/node_modules ] || bun install --cwd site
  exec bun run --cwd site dev
}

case "${1:-all}" in
  art)
    cmd_art
    ;;
  build)
    cmd_build
    ;;
  serve | dev)
    cmd_serve
    ;;
  all)
    cmd_build
    cmd_serve
    ;;
  *)
    echo "usage: ./run.sh [all | art | build | serve | dev]"
    exit 1
    ;;
esac
