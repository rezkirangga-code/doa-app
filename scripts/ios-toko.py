#!/usr/bin/env python3
# Is everything App Store Connect looks for inside the built iPhone app? scripts/ios-toko.py <App.app> [<sources of Swift packages>]
import os, plistlib, re, sys
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); app = sys.argv[1]; bad = []
def plist(path):
    try:
        with open(path, 'rb') as f: return plistlib.load(f)
    except Exception as e: return f'{type(e).__name__}'
def check(name, ok):
    print('ok   ' if ok else 'error:', name)
    if not ok: bad.append(name)
mine = plist(os.path.join(app, 'PrivacyInfo.xcprivacy'))
check('the privacy manifest is inside the app, the same as in the project', isinstance(mine, dict) and mine == plist(os.path.join(root, 'ios/App/App/PrivacyInfo.xcprivacy')))
check('the reason for UserDefaults is CA92.1', isinstance(mine, dict) and [(x.get('NSPrivacyAccessedAPIType'), x.get('NSPrivacyAccessedAPITypeReasons')) for x in mine.get('NSPrivacyAccessedAPITypes', [])] == [('NSPrivacyAccessedAPICategoryUserDefaults', ['CA92.1'])])
info = plist(os.path.join(app, 'Info.plist'))
check('the answer about encryption is inside the app', isinstance(info, dict) and info.get('ITSAppUsesNonExemptEncryption') is False)
for f in ('Capacitor', 'Cordova'): check(f'{f} brings its own manifest', isinstance(plist(os.path.join(app, f'Frameworks/{f}.framework/PrivacyInfo.xcprivacy')), dict))
# Packages that Xcode fetches itself (the location library) are not in node_modules, so the test on Linux cannot see them.
REASON = re.compile(r'UserDefaults|systemUptime|mach_absolute_time|creationDate|[mM]odificationDate|\b[fl]?stat(at)?\(|getattrlist|volumeAvailableCapacity|systemFreeSize|systemSize|activeInputModes')
if len(sys.argv) > 2:
    packages = sorted(d for d in os.listdir(sys.argv[2]) if os.path.isdir(os.path.join(sys.argv[2], d))) if os.path.isdir(sys.argv[2]) else []
    check('the sources of the Swift packages are there', bool(packages))
    for d in packages:
        uses = set(); has = False
        for folder, _, names in os.walk(os.path.join(sys.argv[2], d)):
            for n in names:
                has |= n.endswith('.xcprivacy')
                if n.endswith(('.swift', '.m', '.mm', '.h')) and 'Tests' not in folder: uses |= {m.group(0) for m in REASON.finditer(open(os.path.join(folder, n), encoding='utf-8', errors='replace').read())}
        check(f'package {d}: {"needs a manifest for " + ", ".join(sorted(uses)) if uses and not has else "no manifest missing"}', has or not uses)
sys.exit(1 if bad else 0)
