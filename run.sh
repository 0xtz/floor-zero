#!/usr/bin/env bash
set -euo pipefail

blood_bin="${BLOOD:-/home/tz/.local/blood/blood}"
blood_src="${BLOOD_SRC:-/home/tz/.local/blood/src}"
preview_height="${PREVIEW_HEIGHT:-360}"
port="${PORT:-8080}"
src_file="game/floor_zero_ui.blood"
out_dir="game/web"
tmp_dir="game/blood-tmp"

cmd_build() {
  echo "building ${src_file} -> ${out_dir}/surface.wasm"
  rm -rf "${tmp_dir}"
  PREVIEW_HEIGHT="${preview_height}" BLOOD="${blood_bin}" \
    "${blood_src}/tools/ui-preview/build.sh" "${src_file}" "${tmp_dir}"
  cp "${tmp_dir}/surface.wasm" "${tmp_dir}/view.txt" "${out_dir}/"
  rm -rf "${tmp_dir}"
  echo "ok: updated ${out_dir}/surface.wasm and ${out_dir}/view.txt"
}

cmd_serve() {
  echo "serving ${out_dir} at http://localhost:${port}"
  exec python3 -m http.server "${port}" -d "${out_dir}"
}

case "${1:-all}" in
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
    echo "usage: ./run.sh [all | build | serve | dev]"
    exit 1
    ;;
esac
