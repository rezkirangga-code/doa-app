#!/bin/bash
# Runs the iPhone tests in a simulator (GitHub's Mac only: it changes the time zone and cuts the internet for a while).
# scripts/ios-check.sh "<iPhone model>" <safe area top> <safe area bottom> <test> [<test> ...]
set -uo pipefail
cd "$(dirname "$0")/.."
MODEL="$1"; export TEST_RUNNER_SAFE_TOP="$2" TEST_RUNNER_SAFE_BOTTOM="$3"; shift 3
OUT=hasil-ios; BUILD="$PWD/build-ios"; ID=id.doaharian.uji; mkdir -p "$OUT"
APP="$BUILD/Build/Products/Debug-iphonesimulator/App.app"

RUNTIME=$(xcrun simctl list runtimes -j | jq -r '[.runtimes[]|select(.isAvailable and .platform=="iOS")]|sort_by(.version|split(".")|map(tonumber))|last|.identifier')
SIM=$(xcrun simctl create uji "$MODEL" "$RUNTIME") || exit 1
echo "simulator: $MODEL, $RUNTIME"
xcrun simctl bootstatus "$SIM" -b > /dev/null
# Notification Center and the first launch are slow on a fresh simulator; do not test the machine's warm-up.
sleep 15

offline() { # Everything on this Mac loses the internet, the simulator included. It returns by itself after 9 minutes.
  printf 'set skip on lo0\nblock drop quick proto { tcp udp } from any to any\npass quick on lo0 all\n' | sudo pfctl -q -f - -e 2>/dev/null
  sudo pfctl -q -F states 2>/dev/null
  (sleep 540; sudo pfctl -q -d) > /dev/null 2>&1 & GUARD=$!
  curl -sS -m 8 -o /dev/null https://github.com 2>&1 && { echo "the internet is still on"; return 1; } || echo "internet is off"
}
online() { sudo pfctl -q -d 2>/dev/null; kill "${GUARD:-0}" 2>/dev/null; curl -sS -m 30 --retry 5 --retry-all-errors -o /dev/null https://github.com && echo "internet is back"; }

FAIL=0
for T in "$@"; do
  xcrun simctl uninstall "$SIM" $ID; xcrun simctl location "$SIM" set -7.57,110.82
  unset TEST_RUNNER_OFFLINE; cp ios/App/App/public/release.json "$OUT/release.json"
  if [ "$T" = testContentUpdate ]; then echo '{"serial":0,"version":"lama","sha256":""}' > "$APP/public/release.json"; fi
  if [ "$T" = testScreens ]; then offline || FAIL=1; export TEST_RUNNER_OFFLINE=1; fi
  echo "== $T"
  xcodebuild test-without-building -quiet -xctestrun "$(ls "$BUILD"/Build/Products/*.xctestrun | head -1)" \
    -destination "id=$SIM" -only-testing:"AppUITests/AppUITests/$T" -resultBundlePath "$OUT/$T.xcresult" > "$OUT/$T.log" 2>&1
  CODE=$?
  if [ "$T" = testScreens ]; then online; fi
  cp "$OUT/release.json" "$APP/public/release.json"
  grep -E "error:|ARRIVAL|Fatal" "$OUT/$T.log" | sort -u | head -20
  [ $CODE = 0 ] || { xcrun xcresulttool get test-results summary --path "$OUT/$T.xcresult" 2>/dev/null | jq -r '.testFailures[]?|"error: " + .failureText'; tail -5 "$OUT/$T.log"; }
  [ $CODE = 0 ] && echo "PASS $T" || { echo "FAIL $T"; FAIL=1; }
  if [ "$T" = testReminder ]; then
    # What iOS itself has waiting, read from the simulator's disk.
    find "$HOME/Library/Developer/CoreSimulator/Devices/$SIM/data/Library/UserNotifications" -name 'PendingNotifications.plist' 2>/dev/null | while read -r f; do echo "waiting in iOS: $(plutil -p "$f" | grep -c 'Waktunya dzikir pagi') morning reminders"; done
  fi
  mkdir -p "$OUT/$T"; xcrun xcresulttool export attachments --path "$OUT/$T.xcresult" --output-path "$OUT/$T" > /dev/null 2>&1
  # Give the pictures their own names.
  [ -f "$OUT/$T/manifest.json" ] && jq -r '.[].attachments[]|[.exportedFileName,.suggestedHumanReadableName]|@tsv' "$OUT/$T/manifest.json" | while IFS=$'\t' read -r a b; do
    case "$a" in *.png|*.jpg|*.heic) b="${b%%_*}"; mkdir -p "$OUT/gambar"; mv "$OUT/$T/$a" "$OUT/gambar/$b.${a##*.}";; esac; done
done
exit $FAIL
