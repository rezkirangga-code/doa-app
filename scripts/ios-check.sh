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

offline() { # Everything on this Mac loses the internet, the simulator included. It returns by itself after 20 minutes.
  printf 'set skip on lo0\nblock drop quick proto { tcp udp } from any to any\npass quick on lo0 all\n' | sudo pfctl -q -f - -e 2>/dev/null
  sudo pfctl -q -F states 2>/dev/null
  (sleep 1200; sudo pfctl -q -d) > /dev/null 2>&1 & GUARD=$!
  curl -sS -m 8 -o /dev/null https://github.com 2>&1 && { echo "the internet is still on"; return 1; } || echo "internet is off"
}
online() { curl -s -m 8 -o /dev/null https://github.com && { echo "error: the internet came back during the test"; FAIL=1; }; sudo pfctl -q -d 2>/dev/null; kill "${GUARD:-0}" 2>/dev/null; curl -sS -m 30 --retry 5 --retry-all-errors -o /dev/null https://github.com && echo "internet is back"; }

FAIL=0
for T in "$@"; do
  xcrun simctl uninstall "$SIM" $ID; xcrun simctl location "$SIM" set -7.57,110.82
  unset TEST_RUNNER_OFFLINE; cp ios/App/App/public/release.json "$OUT/release.json"
  if [ "$T" = testContentUpdate ]; then echo '{"serial":0,"version":"lama","sha256":""}' > "$APP/public/release.json"; fi
  case "$T" in testScreens|testDzikir) NONET=1;; *) NONET=0;; esac
  if [ $NONET = 1 ]; then offline || FAIL=1; export TEST_RUNNER_OFFLINE=1; fi
  echo "== $T"
  xcodebuild test-without-building -quiet -xctestrun "$(ls "$BUILD"/Build/Products/*.xctestrun | head -1)" \
    -destination "id=$SIM" -only-testing:"AppUITests/AppUITests/$T" -resultBundlePath "$OUT/$T.xcresult" > "$OUT/$T.log" 2>&1
  CODE=$?
  if [ $NONET = 1 ]; then online; fi
  cp "$OUT/release.json" "$APP/public/release.json"
  grep -E "error:|ARRIVAL|Fatal" "$OUT/$T.log" | sort -u | head -20
  [ $CODE = 0 ] || { xcrun xcresulttool get test-results summary --path "$OUT/$T.xcresult" 2>/dev/null | jq -r '.testFailures[]?|"error: " + .failureText'; tail -5 "$OUT/$T.log"; }
  [ $CODE = 0 ] && echo "PASS $T" || { echo "FAIL $T"; FAIL=1; }
  if [ "$T" = testReminder ]; then
    # What iOS itself has waiting, read from the simulator's disk.
PENDING=$(find "$HOME/Library/Developer/CoreSimulator/Devices/$SIM/data/Library/UserNotifications" -name 'PendingNotifications.plist' -exec plutil -convert xml1 -o - {} \; 2>/dev/null | grep -oE '<string>1[0-9]{5}</string>' | sort -u | wc -l | tr -d ' ')
    echo "waiting in iOS: $PENDING morning reminders"
    [ "$PENDING" -ge 28 ] && [ "$PENDING" -le 63 ] || { echo "FAIL number of waiting reminders"; FAIL=1; }
  fi
  mkdir -p "$OUT/$T"; xcrun xcresulttool export attachments --path "$OUT/$T.xcresult" --output-path "$OUT/$T" > /dev/null 2>&1
  # Give the pictures their own names.
  [ -f "$OUT/$T/manifest.json" ] && jq -r '.[].attachments[]|[.exportedFileName,.suggestedHumanReadableName]|@tsv' "$OUT/$T/manifest.json" | while IFS=$'\t' read -r a b; do
    case "$a" in *.png|*.jpg|*.heic) b="${b%%_*}"; mkdir -p "$OUT/gambar"; mv "$OUT/$T/$a" "$OUT/gambar/$b.${a##*.}";; esac; done
done
exit $FAIL
