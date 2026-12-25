#!/usr/bin/env python3
"""The long test: the app works for 20 minutes or more, and a watchdog measures the answer time of the main thread.

    python3 macapp/apptests/long_run.py [minutes]        (not in test-all.sh)

It mixes all 32 state combinations with job progress, an agent that stops and starts, page reloads, an open menu, a
closed window, network changes, a sign that the Mac woke up, and pauses of the whole app (SIGSTOP) as in a sleep.
"""
import collections, itertools, os, random, signal, sys, time
from harness import *
from test_freeze import slow_launchctl, watchdog

MIN = float(sys.argv[1]) if len(sys.argv) > 1 else 21
AID = '11111111-2222-3333-4444-555555555555'
rnd = random.Random(104)
home = new_home(); stub = Stub(home); install_fake_agent(home, stub.url)
SD = os.path.join(home, 'Library/Application Support/CreateViralReels-Setup'); os.makedirs(SD)
app = App(home, stub.url, {'CVR_APP_LAUNCHCTL': slow_launchctl(home, 0.3), 'CVR_APP_WATCHDOG': os.path.join(home, 'watchdog.json')})
done = collections.Counter(); bad = []; stops = 0; combos = set()


def write(rel, text):
    p = os.path.join(home, rel); open(p + '.t', 'w').write(text); os.replace(p + '.t', p)


def put(paired, running, contact, job, update, pct=30):
    c = sqlite3.connect(db_of(home), timeout=5); c.execute("DELETE FROM settings WHERE key IN ('agent_id','last_poll_at')"); c.execute('DELETE FROM jobs')
    if paired: c.execute("INSERT INTO settings VALUES ('agent_id',?)", (AID,))
    c.execute("INSERT INTO settings VALUES ('last_poll_at',?)", (str(int((time.time() - (0 if contact else 900)) * 1000)),))
    if job: c.execute("INSERT INTO jobs (id,type,status,stage,pct,created_at) VALUES ('t','render','running','voice',?,1)", (pct,))
    c.commit(); c.close()
    write('fake-launchd-state', 'running' if running else 'stopped')
    write(os.path.relpath(os.path.join(SD, 'VERSION'), home), 'agent old0000, engine old1111\n' if update else stub.bundle_version + '\n')
    return ('This Mac is not connected' if not paired else 'Offline' if not running or not contact
            else f'Working on a reel: voice {pct}%' if job else 'Needs update' if update else 'Connected')


def expect(want, what, t=14):
    try: app.wait(lambda s: s['menu'] == want, t, want)
    except AssertionError: bad.append(f'{what}: want {want}, got {app.state().get("menu")}')


def disturb():
    global stops
    what = rnd.choice(['reload', 'openmenu', 'window', 'network', 'wake', 'setup', 'home', 'pause', 'slow', 'dblock'])
    done[what] += 1
    if what == 'openmenu': app.native('openmenu real' if done[what] in (1, 4, 7) else 'openmenu')
    elif what == 'window': app.native('closewindow'); time.sleep(1); app.native('openwindow')
    elif what == 'pause':
        app.proc.send_signal(signal.SIGSTOP); stops += 1; time.sleep(rnd.uniform(4, 15)); app.proc.send_signal(signal.SIGCONT); app.native('wake')
    elif what == 'slow': slow_launchctl(home, rnd.choice([0.05, 0.3, 0.8, 2]))
    elif what == 'dblock':
        c = sqlite3.connect(db_of(home)); c.execute('BEGIN EXCLUSIVE'); time.sleep(1.5); c.rollback(); c.close()
    else: app.native(what)


try:
    put(True, True, True, False, False); app.launch(); app.wait(lambda s: s['page'] == 'panel', 15, 'the panel')
    end = time.time() + MIN * 60; order = []
    while time.time() < end or len(combos) < 32:
        if not order: order = list(itertools.product([True, False], repeat=5)); rnd.shuffle(order); done['passes'] += 1
        k = order.pop(); want = put(*k); disturb(); put(*k); expect(want, str(k)); combos.add(k); done['states'] += 1
        if want.startswith('Working'):
            for pct in (45, 60, 90): expect(put(*k, pct=pct), 'progress'); done['progress'] += 1
        w = watchdog(home)
        if w.get('waiting', 0) > 5 or app.proc.poll() is not None: bad.append('the app froze or stopped'); break
        if done['states'] % 16 == 0: print(f'  {int((time.time() - end) / 60 + MIN)} min: worst {w["max"]:.3f} s, {w["n"]} answers, {len(bad)} wrong states, {dict(done)}', flush=True)
    time.sleep(2); w = watchdog(home)
    print(f'worst answer of the main thread {w["max"]:.3f} s, {w["n"]} answers, over 1 s: {len(w["over"])}, pauses {w["paused"]} of {stops}, {dict(done)}')
    check('LONG', f'{MIN:g} minutes: the main thread always answers in less than 1 second', w['max'] < 1 and not w['over'] and w['waiting'] < 1, str(w)[:400])
    check('LONG', 'only the pauses that the test made are left out', w['paused'] <= stops, f'{w["paused"]} of {stops}')
    check('LONG', 'all 32 combinations, and the menu shows the right state each time', len(combos) == 32 and not bad, str(bad[:4]))
finally:
    if app.proc:
        try: app.proc.send_signal(signal.SIGCONT)
        except OSError: pass
    cleanup(home, app); stub.stop()
finish()
