#!/usr/bin/env python3
"""The percent of the setup never goes back: after a quit, after a lost download and after a network loss in npm.

The tools step gets the bundle itself here (as after an update of the server), with the real size in the manifest.
The parts of the step thus have their real proportions: ffmpeg starts at about 32 %.
"""
import json, os, sqlite3, time
from harness import *

home = new_home(); stub = Stub(home); stub.bundle_claim = 186_750_152
root = root_of(home)
for f in ('runtime/node/bin/node', 'reelcreator/reelcreator.mjs', 'bin/reelcreator'):
    os.makedirs(os.path.dirname(os.path.join(root, f)), exist_ok=True); open(os.path.join(root, f), 'w').write('fake\n')
os.makedirs(os.path.dirname(db_of(home)))
c = sqlite3.connect(db_of(home))
c.executescript('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL); CREATE TABLE jobs (id TEXT PRIMARY KEY, type TEXT, status TEXT, stage TEXT, pct INT, created_at INT);')
c.executemany('INSERT INTO settings VALUES (?,?)', [('agent_id', '11111111-2222-3333-4444-555555555555'), ('server_url', stub.url), ('name', 'Test Mac')]); c.commit(); c.close()
app = App(home, stub.url)
SAVED = os.path.join(home, 'Library/Application Support/CreateViralReelsApp/setup.json')
shown = []            # (step percent, percent of the setup, status, text), each state that the app writes
def see(s):
    t = app.step('tools', s); row = (t['percent'], s['setup']['overallPercent'], t['status'], t['detail'])
    if not shown or shown[-1] != row: shown.append(row)
    return t
def until(pred, timeout, what): return app.wait(lambda s: pred(see(s)), timeout, what)
def failed(what): return app.step('tools', until(lambda t: t['status'] == 'failed', 40, what))
def one_message(text): return app.js("return document.querySelectorAll('.errline').length") == 1 and text in app.js("return document.querySelector('.errline').textContent") and app.buttons('tools') == ['Try again']
def flag(name): open(os.path.join(home, name), 'w').close()
try:
    open(os.path.join(home, 'stub-speed'), 'w').write('1.2')
    app.launch()
    until(lambda t: t['enabled'], 15, 'the tools step is open')
    app.click('start', 'tools')
    until(lambda t: t['status'] == 'running' and t['percent'] >= 33, 40, 'the tools step at 33 %')
    last = shown[-1]
    app.native('quit'); app.proc.wait(15); app.proc = None
    kept = int(json.load(open(SAVED))['progress']['tools']['fraction'] * 100)
    check('R7', 'quit at about 33 %: the app saves the percent that it showed', 33 <= last[0] <= kept <= 37, f'{last[0]} shown, {kept} saved')

    n = len(shown); flag('stub-fail-install')
    app.launch()
    until(lambda t: t['status'] == 'running', 20, 'the step continues')
    until(lambda t: 'ffmpeg again' in t['detail'], 20, 'the text about the second download')
    e = failed('the download of ffmpeg stops')['error']
    check('R7', 'after the restart each percent is the saved one or higher', len(shown) > n and min(r[0] for r in shown[n:]) >= kept, str([r[0] for r in shown[n:]]))
    check('R7', 'a part that loads again says so: "Downloading ffmpeg again"', any(r[3].startswith('Downloading ffmpeg again') for r in shown[n:]) and not any('Node runtime again' in r[3] or 'reel engine again' in r[3] for r in shown), str(shown[n:]))
    T1 = 'The download of “ffmpeg” stopped. Check your internet connection, then try again.'
    check('R8', 'a lost download: the message names the part and says what to do', e == T1, e)
    app.wait_js("return document.querySelectorAll('.errline').length===1", 6, 'the message')
    check('R8', 'a lost download: the page shows this one message and one "Try again"', one_message(T1))

    flag('stub-fail-npm')
    app.click('start', 'tools')
    until(lambda t: t['status'] == 'running', 10, 'the step runs again')
    e = failed('npm stops')['error']
    T2 = 'The installation of “Claude Code” stopped (code 126). Check your internet connection, then try again.'
    check('R8', 'a network loss in npm: the message names the part and says what to do', e == T2, e)
    app.wait_js("return document.querySelectorAll('.errline').length===1", 6, 'the message')
    check('R8', 'a network loss in npm: the page shows this one message and one "Try again"', one_message(T2))

    open(os.path.join(home, 'stub-speed'), 'w').write('0.4')
    app.click('start', 'tools')
    until(lambda t: t['status'] == 'done', 60, 'the tools step ends')
    for i, name in ((0, 'the tools step'), (1, 'the setup')):
        p = [r[i] for r in shown]
        check('R6', f'the percent of {name} never goes back: one quit, two failures, three new tries', p == sorted(p) and len(set(p)) >= 8, str(p))
    check('R6', 'a finished step keeps no old percent', 'tools' not in (json.load(open(SAVED)).get('progress') or {}))
finally:
    cleanup(home, app); stub.stop()
finish()
