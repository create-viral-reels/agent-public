#!/bin/bash
# All automatic tests of the Mac app, then a table of rule, test and result.
#
#   bash macapp/scripts/test-all.sh            build the app, then run all tests (about 3 minutes)
#   CVR_SKIP_BUILD=1 bash …/test-all.sh        use the app that is in dist/
#
# The tests use a test home folder and a stub server. They never touch the real agent, launchd, the Keychain or the
# live server. Each test file can run alone: python3 macapp/apptests/test_setup.py
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$HERE"
RES="$(mktemp)"; trap 'rm -f "$RES"' EXIT
export CVR_TEST_RESULTS="$RES"
fail=0

# test_design compares with the CSS of the panel. Without it the run cannot pass, so say that now and not after 5 minutes.
(cd apptests && python3 -c 'from panel_rules import panel_css; panel_css()') || { echo "SOME TESTS FAILED"; exit 1; }

echo "==> unit tests (swift test)"
if out="$(swift test 2>&1)"; then
  echo "$out" | grep -E "Test run with" | tail -1
  echo "$out" | sed -n 's/^✔ Test \(.*\)() passed.*/\1/p' | while read -r t; do printf '{"rule":"unit","test":"swift test: %s","ok":true}\n' "$t" >> "$RES"; done
else
  echo "$out" | grep -E "✘|error" | head -20; fail=1
  printf '{"rule":"unit","test":"swift test","ok":false}\n' >> "$RES"
fi

if [ "${CVR_SKIP_BUILD:-0}" != "1" ]; then echo "==> build"; bash scripts/build-app.sh | tail -2 || exit 1; fi
# The app tests drive a test build (debug): only that build has the test home and the stub server. The release build
# gets the bundle checks, which also prove that it ignores the variables of the tests.
echo "==> test build"; CVR_APP_VARIANT=test bash scripts/build-app.sh | tail -1 || exit 1
export CVR_APP_BIN="$HERE/dist/test/Create Viral Reels.app/Contents/MacOS/CreateViralReels"

echo "==> the bundle"
bash scripts/check-app.sh || fail=1

for t in test_design test_setup test_restart test_existing test_states test_window test_freeze; do
  echo "==> $t"
  s=$(date +%s)
  rows=$(wc -l < "$RES")
  if ! python3 "apptests/$t.py"; then
    fail=1
    # A test that stopped before or between its checks has no failed line of its own: the table must show it.
    tail -n "+$((rows + 1))" "$RES" | grep -q '"ok": false' || printf '{"rule":"stopped","test":"%s: it stopped with an error, see its text above","ok":false}\n' "$t" >> "$RES"
  fi
  echo "    ($(( $(date +%s) - s )) s)"
done

echo
echo "==> rules"
python3 - "$RES" <<'PY'
import json, sys, collections
rows = [json.loads(l) for l in open(sys.argv[1]) if l.strip()]
by = collections.OrderedDict()
for r in rows: by.setdefault(r['rule'], []).append(r)
order = ['R3', 'R4', 'R5', 'R6', 'R7', 'R8', 'R9', 'R10', 'R11', 'R13', 'R14', 'R15', 'R16', 'R17', 'FREEZE', 'B1', 'B2', 'B3', 'B4', 'B5', 'B6', 'B7', 'B', 'NET', 'bundle', 'unit']
for k in order + [k for k in by if k not in order]:
    if k not in by: continue
    ok = sum(1 for r in by[k] if r['ok']); n = len(by[k])
    files = sorted({r['test'].split(':')[0] for r in by[k]})
    print(f"  {k:7} {'PASS' if ok == n else 'FAIL'}  {ok}/{n} checks  {', '.join(files)}")
    for r in by[k]:
        if not r['ok']: print('          failed: ' + r['test'])
PY
[ "$fail" = 0 ] && echo "ALL TESTS PASSED" || { echo "SOME TESTS FAILED"; exit 1; }
