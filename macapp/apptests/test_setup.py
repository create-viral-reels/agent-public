#!/usr/bin/env python3
"""The first-run setup, as a new user does it, with clicks only (rules R3, R5, R6, R7, R8, R11, and "no internet").

A test home folder, a stub server and a stand-in for agent/setup.sh. Nothing real is installed, paired or started.
"""
import json, os, subprocess, sys, time
from harness import *

home = new_home(); stub = Stub(home); store = new_store(); app = App(home, stub.url, {'CVR_APP_TEST_STORE': store})
open(os.path.join(home, 'stub-speed'), 'w').write('0.5')
try:
    app.launch()
    s = app.wait(lambda s: s['page'] == 'setup' and s['setup']['signedIn'] is False, 15, 'the setup page, not signed in')
    titles = [x['title'] for x in s['setup']['steps']]
    check('R5', 'the six steps, in the order of the goal', titles == ['Sign in', 'Connect this Mac', 'Get the tools', 'Add the free voice (optional)', 'Sign in to Claude', 'Ready'], str(titles))
    app.wait_js("return document.querySelectorAll('.pairstep').length===6", 10, 'the six cards')
    shown = app.js("return Array.prototype.map.call(document.querySelectorAll('.pairstep h3'), function(h){return h.firstChild.textContent});")
    check('R5', 'the page shows the same five steps', shown == ['Sign in', 'Connect this Mac', 'Get the tools', 'Add the free voice', 'Sign in to Claude', 'Ready'], str(shown))
    check('R5', 'the voice step is marked "Optional"', app.js("return document.querySelector('[data-step=voice] .gtag').textContent") == 'Optional')
    check('R6', 'each download step shows its size before it starts', all(app.step(i, s).get('size') for i in ('connect', 'tools', 'voice')) and
          app.js("return document.querySelectorAll('.pairstep .hint').length") >= 3)
    check('R10', 'menu bar: a new Mac is not connected', s['menu'] == 'This Mac is not connected')

    # ---- sign in, in the window (no browser, no Terminal)
    app.click('signin')
    app.wait(lambda s: s['page'] == 'panel' and '#/login' in s['url'], 10, 'the sign-in page of the panel')
    app.wait_js("return !!document.getElementById('loginbtn') && !document.getElementById('login').hidden", 10, 'the sign-in form')
    app.wait_js("return !!document.getElementById('mac').textContent", 8, 'setMac')
    check('R17', 'a Mac that is not set up: the panel hears "setup" and no agent id', app.js("return document.getElementById('mac').textContent") == '{"state":"setup","agentId":"","update":false}')
    app.js("document.getElementById('loginbtn').click()")
    s = app.wait(lambda s: s['page'] == 'setup' and s['setup']['signedIn'] is True, 15, 'back on the setup page, signed in')
    check('R3', 'after the sign-in the app goes back to the setup by itself', s['setup']['next'] == 'connect' and s['setup']['email'] == EMAIL)

    # ---- no internet: one clear message, one "Try again"
    stub.stop()
    app.click('start', 'connect')
    s = app.wait(lambda s: app.step('connect', s)['status'] == 'failed', 40, 'the connect step fails without a server')
    err = app.step('connect', s)['error']
    check('NET', 'no internet: one clear message', 'internet connection' in err and 'try again' in err.lower(), err)
    app.wait_js("return document.querySelectorAll('[data-step=connect] .errline').length===1", 5, 'the message on the page')
    check('NET', 'no internet: one "Try again" button', app.buttons('connect') == ['Try again'], str(app.buttons('connect')))
    stub.start()

    # ---- a download that fails in the middle (R8), then "Try again" continues it
    stub.drop_bundle = 1; stub.throttle = 0.15
    app.click('start', 'connect')
    seen = []
    def sample(s):
        c = app.step('connect', s)
        if c['status'] == 'running': seen.append((c['percent'], c['detail']))
        # the failure of the step before ("no internet") can still show until the app gets the click
        return c['status'] == 'failed' and 'internet connection' not in (c.get('error') or '')
    s = app.wait(sample, 30, 'the download of the installer stops')
    err = app.step('connect', s)['error']
    check('R8', 'failed download: one clear message', err.startswith('The download stopped') and len(err) < 200, err)
    app.wait_js("return document.querySelectorAll('[data-step=connect] .errline').length===1", 5, 'the message on the page')
    check('R8', 'failed download: one message on the page and one "Try again" button',
          app.js("return document.querySelectorAll('.errline').length") == 1 and app.buttons('connect') == ['Try again'], str(app.buttons('connect')))
    part = os.path.join(home, 'Library/Application Support/CreateViralReelsApp/downloads/cvr-agent.tar.gz.part')
    kept = os.path.getsize(part) if os.path.exists(part) else 0
    check('R8', 'the part that arrived stays on disk', 0 < kept < len(stub.bundle), str(kept))
    app.click('start', 'connect')
    s = app.wait(lambda s: sample(s) or (s['setup']['pairing'] or {}).get('url'), 40, 'the pairing code')
    ranges = [l[2] for l in stub.log if l[1] == '/install/cvr-agent.tar.gz' and l[2]]
    check('R8', '"Try again" continues at the byte where the download stopped', ranges == ['bytes=%d-' % kept], str(ranges))
    pcts = [p for p, _ in seen]
    check('R6', 'connect: the percent goes up while it runs', len(set(pcts)) >= 3 and pcts == sorted(pcts), str(pcts[:20]))
    check('R6', 'connect: the size that is done and the total size show', any(' MB of ' in d for _, d in seen), str(seen[:3]))

    # ---- the pairing: the code in the app, "Approve" in the panel inside the same window
    code = s['setup']['pairing']['code']
    check('R3', 'the pairing code shows in the app', code == 'WDJB-MJHT' and app.js("return document.querySelector('.paircode').textContent") == code)
    check('R3', 'the installer got "leave the browser closed"', 'noopen=1' in open(os.path.join(home, 'stub-setup.log')).read())
    app.click('approve')
    app.wait(lambda s: s['page'] == 'panel' and 'agents/pair?code=WDJB-MJHT' in s['url'], 10, 'the approval page of the panel')
    app.wait_js("return document.getElementById('code').textContent==='WDJB-MJHT'", 10, 'the code on the approval page')
    app.js("document.getElementById('approve').click()")
    s = app.wait(lambda s: s['page'] == 'setup' and app.step('connect', s)['status'] == 'done', 20, 'connected, back on the setup page')
    check('R3', 'one click on "Approve" connects the Mac, then the setup page returns', s['setup']['next'] == 'tools' and 'Test Mac' in app.step('connect', s)['detail'])
    check('R3', 'the browser of the user did not open', s['externalOpens'] == [])

    # ---- the render tools; quit in the middle (R7)
    open(os.path.join(home, 'stub-speed'), 'w').write('1.2')
    app.click('start', 'tools')
    tools = []
    def tsample(s):
        t = app.step('tools', s)
        if t['status'] == 'running': tools.append((t['percent'], t['detail']))
        return t['status'] == 'running' and t['percent'] >= 12
    app.wait(tsample, 40, 'the tools step runs')
    before_quit = tools[-1][0]
    code_ = app.quit()
    saved = json.load(open(os.path.join(home, 'Library/Application Support/CreateViralReelsApp/setup.json')))
    check('R7', 'quit in the middle: the app remembers the step', saved.get('running') == 'tools', str(saved))
    time.sleep(0.5)
    left = subprocess.run(['pgrep', '-f', home + '/Library/Application Support/CreateViralReels-Setup/agent/setup.sh'], capture_output=True, text=True).stdout.split()
    check('R7', 'quit in the middle: the installer stops with the app', left == [], str(left))
    app.launch()
    s = app.wait(lambda s: s['page'] == 'setup' and app.step('tools', s)['status'] == 'running', 20, 'the tools step continues without a click')
    check('R7', 'after the next start the same step continues by itself', True)
    s = app.wait(lambda s: s['setup']['signedIn'] is True, 10, 'the sign-in after the restart')
    check('R7', 'the steps before it stay done (the sign-in too)', app.step('connect', s)['status'] == 'done' and app.step('signin', s)['status'] == 'done')
    s = app.wait(lambda s: tsample(s) and False or app.step('tools', s)['status'] == 'done', 60, 'the tools step finishes')
    runs = [l.split()[0] for l in open(os.path.join(home, 'stub-setup.log')).read().splitlines()]
    check('R7', 'the installer ran again from the same step (it is idempotent)', runs == ['connect', 'install', 'install', 'reelcreator-install'], str(runs))
    check('R6', 'tools: the percent goes up', len(set(p for p, _ in tools)) >= 4, str(sorted(set(p for p, _ in tools))))
    check('R6', 'tools: the size or the time that stays shows, and a measured size says "about"', any('about ' in d and ' left' in d for _, d in tools) and any(' MB of about 29 MB' in d for _, d in tools) and not any(' MB of 29 MB' in d for _, d in tools), str(tools[:4]))
    check('R10', 'menu bar: Connected after the tools step', app.wait(lambda s: s['menu'] == 'Connected', 10, 'menu Connected')['menu'] == 'Connected')
    check('R3', 'the voice was left out of the tools step (it is optional)', 'install skipvoice=1' in open(os.path.join(home, 'stub-setup.log')).read())

    # ---- the free voice: optional, fails one time, then works
    open(os.path.join(home, 'stub-speed'), 'w').write('0.6')
    open(os.path.join(home, 'stub-fail-voice'), 'w').close()
    check('R5', 'the voice step offers "Skip"', 'Skip' in app.buttons('voice'), str(app.buttons('voice')))
    app.click('start', 'voice')
    voice = []
    def vsample(s):
        v = app.step('voice', s)
        if v['status'] == 'running': voice.append((v['percent'], v['detail']))
        return v['status'] == 'failed'
    s = app.wait(vsample, 30, 'the voice download fails')
    err = app.step('voice', s)['error']
    check('R8', 'voice: one clear message', err.startswith('The free voice did not install') and 'Reels still work' in err, err)
    app.wait_js("return document.querySelectorAll('[data-step=voice] .errline').length===1", 5, 'the voice message')
    check('R8', 'voice: one "Try again" button', app.buttons('voice').count('Try again') == 1 and app.js("return document.querySelectorAll('.errline').length") == 1, str(app.buttons('voice')))
    app.click('start', 'voice')
    s = app.wait(lambda s: vsample(s) and False or s['setup']['next'] == 'claude', 30, 'the voice installs, then the Claude sign-in is open')
    check('R5', 'not ready before Claude answers', not s['setup']['complete'] and app.step('ready', s)['status'] == 'pending')
    check('R6', 'voice: percent and size while it runs', len(set(p for p, _ in voice)) >= 3 and any('MB of about 651 MB' in d or 'MB of about 593 MB' in d for _, d in voice), str(voice[:5]))
    app.click('start', 'claude')
    s = app.wait(lambda s: s['setup']['complete'], 30, 'Claude answers, the setup is complete')
    check('R5', 'the last step is "Ready" and the bar is at 100 %', app.step('ready', s)['status'] == 'done' and s['setup']['overallPercent'] == 100)
    check('R3', 'the whole setup needed only clicks in the app', True)
    app.click('openPanel')
    app.wait(lambda s: s['page'] == 'panel', 10, 'the panel after "Open Create Viral Reels"')

    # ---- quit of the app: the agent continues (R11)
    pid = int(open(os.path.join(home, 'fake-agent.pid')).read())
    def last_poll():
        import sqlite3
        c = sqlite3.connect(db_of(home)); v = c.execute("SELECT value FROM settings WHERE key='last_poll_at'").fetchone(); c.close(); return int(v[0]) if v else 0
    app.quit()
    a = last_poll(); time.sleep(2.5); b = last_poll()
    alive = subprocess.run(['kill', '-0', str(pid)], capture_output=True).returncode == 0
    check('R11', 'after the quit of the app the agent process still runs', alive)
    check('R11', 'after the quit of the app the agent still polls', b > a, f'{a} {b}')
    logtxt = open(os.path.join(home, 'Library/Application Support/CreateViralReelsApp/app.log')).read()
    check('R11', 'the log of the app holds no pairing code and no cookie', 'WDJB' not in logtxt and 'cvr_session' not in logtxt)
finally:
    cleanup(home, app); stub.stop(); remove_store(store)
finish()
