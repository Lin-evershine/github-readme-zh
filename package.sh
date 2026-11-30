#!/usr/bin/env bash
# 把 ext/ 打包成可分发的 zip
set -euo pipefail

cd "$(dirname "$0")"

if ! command -v zip >/dev/null 2>&1; then
  echo "需要 zip 命令" >&2
  exit 1
fi

VERSION=$(python3 -c "import json;print(json.load(open('ext/manifest.json'))['version'])")
OUT="gh-reader-zh-v${VERSION}.zip"

rm -f "$OUT"
(cd ext && zip -qr "../$OUT" . -x "*.DS_Store")

echo "已生成: $OUT ($(du -h "$OUT" | cut -f1))"
echo "内容:"
unzip -l "$OUT" | sed -n '4,20p'
