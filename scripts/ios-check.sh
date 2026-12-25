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
# A fresh simulator sets itself up for minutes, and then loses taps and pictures; do not test the machine's warm-up.
idle() { top -l 2 -n 0 -s 4 | sed -nE 's/^CPU usage:.* ([0-9]+)(\.[0-9]+)?% idle.*/\1/p' | tail -1; }
calm() { # Waits until the Mac is at least half idle three times in a row, at most $1 seconds.
  local n=0 i=0 t=$(date +%s)
  while [ $n -lt 3 ] && [ $(($(date +%s) - t)) -lt "$1" ]; do i=$(idle); [ "${i:-0}" -ge 50 ] && n=$((n+1)) || n=0; done
  echo "the Mac is ${i:-?}% idle after waiting $(($(date +%s) - t)) s"
}
xcrun simctl install "$SIM" "$APP" && xcrun simctl launch "$SIM" $ID > /dev/null; sleep 20; xcrun simctl terminate "$SIM" $ID
calm 600

# The first time the iPhone's own Settings app opens, it makes an index of itself. Interrupted in that, iOS ends it a while later
# (0x2182bad2: a background task that did not finish in time), just when our app may be asking for it. So let it finish first, open and in front.
# This only prepares the phone: the test itself presses our buttons twice, as before.
settle_settings() {
  local t=$(date +%s) a=0 b=0 last=-1 log=/tmp/settings-first.log
  xcrun simctl launch "$SIM" com.apple.Preferences > /dev/null
  while [ $(($(date +%s) - t)) -lt 300 ]; do
    sleep 10
    xcrun simctl spawn "$SIM" log show --last 6m --style compact --predicate 'process == "Preferences" AND category == "Search Indexing" AND eventMessage CONTAINS "Posting event"' > $log 2>/dev/null
    a=$(grep -c DomainIndexingStarted $log); b=$(grep -c DomainIndexingCompleted $log)
    [ "$a" -gt 0 ] && [ "$b" -ge "$a" ] && [ "$b" = "$last" ] && break; last=$b
  done
  echo "the iPhone's Settings did $b of $a parts of its first-time work in $(($(date +%s) - t)) s"
}

# GitHub loses the Mac when it is unreachable for long, so only the connections GitHub steers it with stay open
# (the job's own, those of the machine's caretaker, and name lookup). Everything else is blocked, first of all the address the app gets its texts from.
steering() {
  { sudo lsof -nP -a -c '/^(runner|hosted|provision)/i' -iTCP -sTCP:ESTABLISHED,SYN_SENT 2>/dev/null | sed -nE 's/.*->\[?([0-9a-fA-F.:]+)\]?:[0-9]+ .*/\1/p'
    for h in broker pipelines run results-receiver pipelinesghubeus1 pipelinesghubeus2; do dig +short +time=2 +tries=1 "$h.actions.githubusercontent.com" | grep -E '^[0-9.]+$'; done
  } | grep -vE '^(127\.|::1|185\.199\.)' | sort -u
}
reachable() { curl -s -m 8 -o /dev/null https://www.apple.com || curl -s -m 8 -o /dev/null "https://$(jq -r .contentBase ios/App/App/public/config.json | cut -d/ -f3)/"; }
offline() { # The internet returns by itself after 12 minutes; online() then fails the test, but its results are not lost.
  echo "programs with a connection: $(sudo lsof -nP -iTCP -sTCP:ESTABLISHED 2>/dev/null | awk 'NR>1{print $1}' | sort | uniq -c | xargs)"
  steering > /tmp/steering; echo "kept open for GitHub: $(wc -l < /tmp/steering | tr -d ' ') addresses"
  printf 'table <steering> persist file "/tmp/steering"\nset skip on lo0\nblock drop quick proto { tcp udp } from any to 185.199.108.0/22\npass quick proto { tcp udp } from any to any port 53\npass quick proto tcp from any to <steering> flags any\nblock drop quick proto { tcp udp } from any to any\n' > /tmp/pf.offline
  sudo pfctl -q -e -f /tmp/pf.offline 2>/dev/null; sudo pfctl -q -F states 2>/dev/null
  (END=$(($(date +%s) + 720)); while [ "$(date +%s)" -lt $END ]; do sleep 5; steering > /tmp/steering.more; sudo pfctl -q -t steering -T add -f /tmp/steering.more; done; sudo pfctl -q -d) > /dev/null 2>&1 & GUARD=$!
  reachable && { echo "error: the internet is still on"; return 1; } || echo "internet is off"
}
online() {
  echo "GitHub addresses used meanwhile: $(sudo pfctl -t steering -T show 2>/dev/null | wc -l | tr -d ' ')"
  reachable && { echo "error: the internet came back during the test"; FAIL=1; } || echo "internet was still off at the end"
  kill "${GUARD:-0}" 2>/dev/null; sudo pfctl -q -d 2>/dev/null
  curl -sS -m 30 --retry 5 --retry-all-errors -o /dev/null https://github.com && echo "internet is back"
}

FAIL=0
# What the App Store looks for in an upload: privacy manifests, the answer about encryption.
python3 scripts/ios-toko.py "$APP" "$BUILD/SourcePackages/checkouts" || { echo "FAIL the app is not ready for the App Store"; FAIL=1; }
for T in "$@"; do
  xcrun simctl uninstall "$SIM" $ID; xcrun simctl location "$SIM" set -7.57,110.82; [ "$T" = testPhoneSettings ] && settle_settings; calm 120
  unset TEST_RUNNER_OFFLINE; cp ios/App/App/public/release.json "$OUT/release.json"
  if [ "$T" = testContentUpdate ]; then echo '{"serial":0,"version":"lama","sha256":""}' > "$APP/public/release.json"; fi
  case "$T" in testFirstUse|testScreens|testDzikir|testNight) NONET=1;; *) NONET=0;; esac
  if [ $NONET = 1 ]; then offline || FAIL=1; export TEST_RUNNER_OFFLINE=1; fi
  echo "== $T"; SECONDS=0
  xcodebuild test-without-building -quiet -xctestrun "$(ls "$BUILD"/Build/Products/*.xctestrun | head -1)" \
    -destination "id=$SIM" -only-testing:"AppUITests/AppUITests/$T" -resultBundlePath "$OUT/$T.xcresult" > "$OUT/$T.log" 2>&1
  CODE=$?
  if [ $NONET = 1 ]; then online; fi
  cp "$OUT/release.json" "$APP/public/release.json"
  grep -E "error:|ARRIVAL|SETTINGS|Fatal" "$OUT/$T.log" | sort -u | head -20
  [ $CODE = 0 ] || { xcrun xcresulttool get test-results summary --path "$OUT/$T.xcresult" 2>/dev/null | jq -r '.testFailures[]?|"error: " + .failureText'
    # Every failure with its line in the test, not only the first.
    xcrun xcresulttool get test-results tests --path "$OUT/$T.xcresult" 2>/dev/null | jq -r '..|objects|select(.nodeType?=="Failure Message")|"failed at " + .name'; tail -5 "$OUT/$T.log"; }
  [ $CODE = 0 ] && echo "PASS $T ($SECONDS s)" || { echo "FAIL $T ($SECONDS s)"; FAIL=1; }
  if [ "$T" = testPhoneSettings ]; then
    # What the phone's settings were asked to open, from iOS's own log: each button is pressed twice.
    xcrun simctl spawn "$SIM" log show --last 15m --style compact --predicate 'subsystem == "com.apple.SettingsApp" AND category == "URL Handling"' > "$OUT/settings.log" 2>/dev/null
    asked() { grep -F ' Start (' "$OUT/settings.log" | grep -cF "url: '$1'"; }
    A=$(asked "app-prefs:$ID&target=com.apple.settings.notifications"); B=$(asked "app-prefs:$ID")
    echo "settings asked for: this app's notifications $A times, this app's page $B times"
    [ "$A" = 2 ] && [ "$B" = 2 ] || { echo "FAIL the buttons do not ask for the right settings page"; FAIL=1; }
  fi
  if [ "$T" = testReminder ]; then
    # What iOS itself has waiting, read from the simulator's disk.
    PENDING=$(find "$HOME/Library/Developer/CoreSimulator/Devices/$SIM/data/Library/UserNotifications" -name 'PendingNotifications.plist' -exec plutil -convert xml1 -o - {} \; 2>/dev/null | grep -oE '<string>1[0-9]{5}</string>' | sort -u | wc -l | tr -d ' ')
    echo "waiting in iOS: $PENDING morning reminders"
    if [ $CODE != 0 ]; then # What iOS did with the reminder and the app, to find the cause.
      ls -t "$HOME/Library/Logs/DiagnosticReports" 2>/dev/null | grep -i '^App' | head -5 | sed 's/^/crash report: /'
      xcrun simctl spawn "$SIM" log show --last 6m --style compact --predicate '(process == "SpringBoard" AND eventMessage CONTAINS "'$ID'") OR (process == "App" AND (subsystem BEGINSWITH "com.apple.UIKit" OR subsystem == "com.apple.UserNotifications" OR messageType == fault))' 2>/dev/null | cut -c1-300 | grep -iE 'notif|banner|launch|respon|tap|exit|terminat|crash|foreground|fault| F ' | tail -80 | sed 's/^/ios log: /'
    fi
    [ "$PENDING" -ge 28 ] && [ "$PENDING" -le 63 ] || { echo "FAIL number of waiting reminders"; FAIL=1; }
  fi
  mkdir -p "$OUT/$T"; xcrun xcresulttool export attachments --path "$OUT/$T.xcresult" --output-path "$OUT/$T" > /dev/null 2>&1
  # Give the pictures their own names.
  [ -f "$OUT/$T/manifest.json" ] && jq -r '.[].attachments[]|[.exportedFileName,.suggestedHumanReadableName]|@tsv' "$OUT/$T/manifest.json" | while IFS=$'\t' read -r a b; do
    case "$a" in *.png|*.jpg|*.heic) b="${b%%_*}"; mkdir -p "$OUT/gambar"; mv "$OUT/$T/$a" "$OUT/gambar/$b.${a##*.}";; esac; done
done
exit $FAIL
