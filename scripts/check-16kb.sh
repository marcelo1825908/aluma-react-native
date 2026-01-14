#!/usr/bin/env bash
set -euo pipefail

artifact="$(find android/app/build/outputs -type f \( -name "*.apk" -o -name "*.aab" \) -print0 | xargs -0 ls -t 2>/dev/null | head -n1 || true)"
if [ -z "${artifact}" ]; then
  echo "No APK/AAB found under android/app/build/outputs"
  exit 1
fi

readelf_bin=""
if command -v llvm-readelf >/dev/null 2>&1; then
  readelf_bin="llvm-readelf"
elif command -v readelf >/dev/null 2>&1; then
  readelf_bin="readelf"
else
  sdk_root="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/Library/Android/sdk}}"
  if [ -d "$sdk_root/ndk" ]; then
    readelf_bin="$(find "$sdk_root/ndk" -path '*/toolchains/llvm/prebuilt/*/bin/llvm-readelf' -type f 2>/dev/null | sort -V | tail -n1 || true)"
  fi
fi

if [ -z "${readelf_bin}" ]; then
  echo "llvm-readelf/readelf not found. Install NDK or add it to PATH."
  exit 1
fi

tmpdir="$(mktemp -d /tmp/apk.XXXXXX)"
trap 'rm -rf "$tmpdir"' EXIT

unzip -q "$artifact" -d "$tmpdir"

case "$artifact" in
  *.aab) libroot="$tmpdir/base/lib" ;;
  *.apk) libroot="$tmpdir/lib" ;;
  *) echo "Unknown artifact type: $artifact"; exit 1 ;;
esac

if [ ! -d "$libroot/arm64-v8a" ]; then
  echo "No arm64-v8a libs found in $artifact"
  exit 1
fi

extra_abis="$(find "$libroot" -mindepth 1 -maxdepth 1 -type d ! -name arm64-v8a -printf "%f\n" | sort | tr '\n' ' ' | sed 's/ *$//')"
if [ -n "$extra_abis" ]; then
  echo "Unexpected ABIs present: $extra_abis"
  exit 1
fi

fail=0
echo "Artifact: $artifact"
for so in "$libroot/arm64-v8a"/*.so; do
  min_align="$(python3 - <<PY "$readelf_bin" "$so"
import subprocess
import sys

readelf = sys.argv[1]
so = sys.argv[2]
out = subprocess.check_output([readelf, "-lW", so], text=True)
aligns = []
for line in out.splitlines():
    if "LOAD" in line:
        parts = line.split()
        try:
            aligns.append(int(parts[-1], 16))
        except Exception:
            pass
print(min(aligns) if aligns else 0)
PY
)"
  printf "%s min_align=0x%x\n" "$so" "$min_align"
  if [ "$min_align" -lt 16384 ]; then
    fail=1
  fi
done

if [ "$fail" -ne 0 ]; then
  echo "FAIL: Found libraries with p_align < 0x4000"
  exit 1
fi

echo "OK: All arm64-v8a libraries are 16KB compatible"
