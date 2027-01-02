#!/usr/bin/env python3
"""The state of this Mac in the real app (rules R10, R17): all 32 combinations, the version of the bundle, and the free voice.

The unit test everyCombinationHasOneState has the same table. Here the menu bar item, the Dock, the setup page and the
message to the panel are read from the app that runs.
"""
import itertools, os, time
from harness import *

AID = '11111111-2222-3333-4444-555555555555'
home = new_home(); stub = Stub(home); app = App(home, stub.url)
install_fake_agent(home, stub.url, voice=False)
SD = os.path.join(home, 'Library/Application Support/CreateViralReels-Setup')
LD = os.path.join(home, 'fake-launchd-state')


def put(rel, text):
    p = os.path.join(SD, rel); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'w').write(text)


def content_version():
    """The rule of the server (build-bundle.sh, content_id), written a second time for this test."""
    def cid(top, take):
        rows = []
        for d, _, files in os.walk(os.path.join(SD, top)):
            for f in files:
                p = os.path.join(d, f); rel = './' + os.path.relpath(p, os.path.join(SD, top))
                if take(rel): rows.append((rel.encode(), hashlib.sha256(open(p, 'rb').read()).hexdigest()))
        return hashlib.sha256(b''.join(h.encode() + b'  ' + r + b'\n' for r, h in sorted(rows))).hexdigest()[:12]
    a = cid('agent', lambda r: not r.startswith(('./macapp/', './macapp-install/', './reelcreator/test/')) and r not in ('./README.md', './.gitignore'))
    return 'agent sha256:%s, engine sha256:%s' % (a, cid('engine', lambda r: not r.startswith('./test/')))


try:
    os.makedirs(SD); open(os.path.join(SD, 'VERSION'), 'w').write(stub.bundle_version + '\n')
    app.launch(); app.wait(lambda s: s['page'] == 'panel' and s['menu'] == 'Connected', 15, 'Connected')
    MAC = "return JSON.parse(document.getElementById('mac').textContent)"
    bad = []; n = 0
    # The setup page is the page that shows. The words for the panel are in the state file ("mac").
    app.native('setup'); app.wait(lambda s: s['page'] == 'setup', 10, 'the setup page'); app.wait_js("return !!document.querySelector('h1')", 10, 'the setup page is drawn')
    for paired, running, contact, job, update in itertools.product([True, False], repeat=5):
        c = sqlite3.connect(db_of(home)); c.execute("DELETE FROM settings WHERE key IN ('agent_id','last_poll_at')"); c.execute('DELETE FROM jobs')
        if paired: c.execute("INSERT INTO settings VALUES ('agent_id',?)", (AID,))
        c.execute("INSERT INTO settings VALUES ('last_poll_at',?)", (str(int((time.time() - (0 if contact else 900)) * 1000)),))
        if job: c.execute("INSERT INTO jobs (id,type,status,stage,pct,created_at) VALUES ('t','render','running','voice',30,1)")
        c.commit(); c.close()
        open(LD, 'w').write('running\n' if running else 'stopped\n')
        open(os.path.join(SD, 'VERSION'), 'w').write('agent old0000, engine old1111\n' if update else stub.bundle_version + '\n')
        first = ('This Mac is not connected' if not paired else 'Offline' if not running or not contact
                 else 'Working on a reel: voice 30%' if job else 'Needs update' if update else 'Connected')
        second = update and first in ('Offline', 'Working on a reel: voice 30%')
        offer = update and paired and first != 'Working on a reel: voice 30%'
        dock = {'percent': 30} if first.startswith('Working') else None
        told = {'state': 'setup' if not paired else 'update' if first == 'Needs update' else 'ready', 'agentId': AID if paired else '', 'update': bool(update and paired)}
        app.native('menu'); s = app.state()
        got = (s['menu'], s['menuItems'][1] == 'Needs update', 'Update this Mac…' in s['menuItems'], s['dock'], s['mac'], s['setup']['mac']['title'], s['setup']['update'])
        want = (first, second, offer, dock, told, first, offer)
        n += 1
        if got != want: bad.append((dict(paired=paired, running=running, contact=contact, job=job, update=update), got, want))
        if paired and first == 'Offline':
            t = app.js("return document.querySelector('h1').textContent+'|'+document.querySelector('.macstate').textContent")
            if t != 'This Mac is offline|Offline' + (' · Needs update' if update else ''): bad.append((first, update, t))
        if first.startswith('Working'):
            t = app.js("return document.querySelector('.macstate').textContent")
            if t != first + (' · Needs update' if update else ''): bad.append((first, update, t))
    check('R17', 'all 32 combinations: the menu, its second line, the Dock, the setup page and the panel message agree', n == 32 and not bad, str(bad[:3]))

    # ---- the agent stopped: its database is in WAL mode, with no -wal and no -shm file (SQLite of Node deletes them)
    c = sqlite3.connect(db_of(home)); c.execute("INSERT OR REPLACE INTO settings VALUES ('agent_id', ?)", (AID,)); c.execute('DELETE FROM jobs'); c.commit()
    c.execute('PRAGMA journal_mode=WAL'); c.execute("INSERT OR REPLACE INTO settings VALUES ('x','1')"); c.commit(); c.execute('PRAGMA wal_checkpoint(TRUNCATE)'); c.close()
    for e in ('-wal', '-shm'):
        if os.path.exists(db_of(home) + e): os.remove(db_of(home) + e)
    open(LD, 'w').write('stopped\n'); open(os.path.join(SD, 'VERSION'), 'w').write('agent old0000, engine old1111\n')
    app.native('menu'); s = app.state()
    check('R17', 'the agent stopped: the panel still hears which Mac this is, and that an update waits', s['menu'] == 'Offline' and s['mac'] == {'state': 'ready', 'agentId': AID, 'update': True}, str(s['mac']))
    c = sqlite3.connect(db_of(home)); c.execute('PRAGMA journal_mode=DELETE'); c.close()

    # ---- the version of the bundle
    sql(home, 'DELETE FROM jobs'); open(LD, 'w').write('running\n')
    def poll(): sql(home, "INSERT OR REPLACE INTO settings VALUES ('last_poll_at', ?)", (str(int(time.time() * 1000)),))
    sql(home, "INSERT OR REPLACE INTO settings VALUES ('agent_id', ?)", (AID,)); poll()
    put('agent/setup.sh', '#!/bin/bash\n'); put('agent/reelcreator/reelcreator.mjs', '// agent\n'); put('engine/cli.mjs', '// engine\n'); put('VERSION', 'agent 3fdcc22, engine 7ca2a34\n')
    now = content_version()
    def restart(server):
        stub.rebuild_bundle(server); app.quit(); poll(); app.launch(); time.sleep(3.5); poll()
        app.native('menu'); return app.state()['menu']
    r = restart(now)
    check('R10', 'a Mac with the old form of the version and the same files: Connected, not "Needs update"', r == 'Connected', r)
    r = restart(now)
    check('R10', 'a deploy that changes only the panel (a new archive, the same content): Connected', r == 'Connected', r)
    put('VERSION', now + '\n')
    put('engine/cli.mjs', '// engine 2\n'); eng = content_version(); put('engine/cli.mjs', '// engine\n')
    r = restart(eng)
    check('R10', 'a change of the engine: Needs update', r == 'Needs update', r)
    put('agent/reelcreator/reelcreator.mjs', '// agent 2\n'); ag = content_version(); put('agent/reelcreator/reelcreator.mjs', '// agent\n')
    r = restart(ag)
    check('R10', 'a change of the agent: Needs update', r == 'Needs update', r)
    put('VERSION', 'agent 3fdcc22, engine 7ca2a34\n'); r = restart(ag)
    check('R10', 'an old-form Mac with a real update: Needs update', r == 'Needs update', r)
    # an update that stops in the middle does not look up to date, and the next one finishes it
    open(os.path.join(home, 'stub-fail-install'), 'w').close(); open(os.path.join(home, 'stub-speed'), 'w').write('0.2')
    app.native('setup'); app.click('update')
    s = app.wait(lambda s: not s['setup']['busy'] and s['setup']['updateError'] and s['setup']['update'], 60, 'the update stops')
    app.wait_js("return document.querySelector('.updatecard .errline').textContent.indexOf('The update did not finish. The download')===0", 6, 'the reason in the update message')
    poll(); app.native('menu')
    check('R10', 'an update that stops in the middle: still Needs update', app.state()['menu'] == 'Needs update', app.state()['menu'])
    app.click('update')
    s = app.wait(lambda s: s['menu'] == 'Connected' and not s['setup']['busy'], 60, 'the update ends')
    check('R10', 'after the update: Connected, and no endless "Needs update"', open(os.path.join(SD, 'VERSION')).read().strip() == ag and not os.path.exists(os.path.join(SD, 'VERSION.next')))

    # ---- the free voice: no installer folder, then a cut, then "Try again"
    shutil.rmtree(SD); open(os.path.join(home, 'stub-cut-voice'), 'w').close(); open(os.path.join(home, 'stub-speed'), 'w').write('1')
    before = len(stub.paths('/install/cvr-agent.tar.gz'))
    app.click('start', 'voice')
    s = app.wait(lambda s: app.step('voice', s)['status'] == 'failed', 60, 'the voice download stops')
    v = app.step('voice', s)
    check('R7', 'the voice step gets the installer when it is not on this Mac', len(stub.paths('/install/cvr-agent.tar.gz')) == before + 1 and 'not on this Mac' not in v['error'], v['error'])
    check('R7', 'a cut: the message says that the next try continues', 'stopped at 252 MB. The next try continues from there' in v['error'], v['error'])
    check('R10', 'the installer for the voice alone does not say that the agent is up to date', not os.path.exists(os.path.join(SD, 'VERSION')))
    app.click('start', 'voice'); seen = []
    end = time.time() + 60
    while time.time() < end:
        v = app.step('voice')
        if v.get('status') == 'running': seen.append(v['detail'])
        if v.get('status') == 'done': break
        time.sleep(0.15)
    check('R7', '"Try again" continues at 252 MB and the text does not say "again"', v['status'] == 'done' and any('252 MB of about 651 MB' in d for d in seen) and not any('again' in d for d in seen), str(sorted(set(seen))))
    check('R7', '"Try again" does not get the installer a second time', len(stub.paths('/install/cvr-agent.tar.gz')) == before + 1)
finally:
    cleanup(home, app); stub.stop()
finish()
