#!/usr/bin/env python3
"""A Mac that already has a paired agent (rule R9), and the menu bar item (rules R10, R17).

The test home looks like a Mac where the Terminal command installed the agent. The app must show "This Mac is
connected", start no installer, and change no file. Then the test changes the state of that fake agent and
reads what the menu bar item and the Dock show.
"""
import os, time
from harness import *

home = new_home(); stub = Stub(home); app = App(home, stub.url)
install_fake_agent(home, stub.url)
skip = ('app-state.json', 'test-', 'Library/Application Support/CreateViralReelsApp/')
try:
    before = checksums(home, skip)
    app.launch()
    s = app.wait(lambda s: s['page'] == 'panel' and s['menu'] == 'Connected', 15, 'the panel and the menu state Connected')
    check('R9', 'the app opens the panel, not the setup', s['page'] == 'panel' and s['url'].startswith(stub.url))
    MAC = "return document.getElementById('mac') ? document.getElementById('mac').textContent : ''"
    app.wait_js(MAC.replace('return ', 'return !!(') + ')', 10, 'the panel knows this Mac')
    check('R17', 'the app tells the panel which Mac this is (cvrApp.setMac: ready, agent id)', app.js(MAC) == '{"state":"ready","agentId":"11111111-2222-3333-4444-555555555555","update":false}')
    check('R10', 'menu bar: Connected', s['menu'] == 'Connected')
    app.native('setup')
    s = app.wait(lambda s: s['page'] == 'setup' and s['setup']['existingAgent'], 10, 'the setup page of a connected Mac')
    app.wait_js("return !!document.querySelector('.okline')", 10, 'the page')
    check('R9', 'the page says "This Mac is connected"', app.js("return document.querySelector('h1').textContent") == 'This Mac is connected'
          and app.js("return document.querySelector('.okline').textContent") == 'This Mac is connected' and 'Studio Mac' in app.step('connect', s)['detail'])
    check('R9', 'no button starts an installer', app.js("return document.querySelectorAll('[data-act=start]').length") == 0 and not s['setup']['busy'])
    HINT = "return document.querySelector('.overall').textContent"
    check('R5', 'signed out: the percent and the text name the open step', s['setup']['next'] == 'signin' and not s['setup']['complete'] and app.js(HINT) == '95%Next step: Sign in', app.js(HINT))
    time.sleep(2)
    after = checksums(home, skip)
    check('R9', f'all {len(before)} files of the agent are identical (checksum and time)', before == after and len(before) >= 8,
          str([k for k in set(before) | set(after) if before.get(k) != after.get(k)]))
    check('R9', 'no installer ran and no bundle was downloaded', not os.path.exists(os.path.join(home, 'stub-setup.log')) and not stub.paths('/install/cvr-agent')
          and not os.path.exists(os.path.join(home, 'Library/Application Support/CreateViralReels-Setup')))
    items = s['menuItems']
    check('R10', 'the menu has Open, Setup, Start at login and Quit', all(i in items for i in ['Open Create Viral Reels', 'Setup of this Mac…', 'Start at login', 'Quit Create Viral Reels']), str(items))
    check('R10', 'no "Pause rendering" item (the agent has no pause of its own)', not any('Pause' in i for i in items))

    # ---- the state of the agent changes: the menu bar item follows in a few seconds (R10, R17)
    now = int(time.time() * 1000)
    def poll(): sql(home, "INSERT OR REPLACE INTO settings VALUES ('last_poll_at', ?)", (str(int(time.time() * 1000)),))
    sql(home, "INSERT INTO jobs (id,type,status,stage,pct,created_at) VALUES ('job-1','render','running','voice',30,?)", (now,))
    t0 = time.time()
    s = app.wait(lambda s: s['menu'].startswith('Working on a reel'), 8, 'menu: Working on a reel')
    check('R10', 'menu bar: Working on a reel, with the step and the percent', s['menu'] == 'Working on a reel: voice 30%', s['menu'])
    check('R17', 'the menu follows the agent in less than 5 seconds', time.time() - t0 < 5, '%.1f s' % (time.time() - t0))
    check('B3', 'the Dock icon shows the percent of the reel', s['dock'] == {'percent': 30}, str(s['dock']))
    sql(home, "UPDATE jobs SET stage='render_final', pct=72 WHERE id='job-1'")
    s = app.wait(lambda s: '72%' in s['menu'], 8, 'the new step and percent')
    check('R17', 'a new step and percent of the agent show in the menu', s['menu'] == 'Working on a reel: render final 72%' and s['dock'] == {'percent': 72}, s['menu'])
    sql(home, "UPDATE jobs SET status='done', pct=100 WHERE id='job-1'"); poll()
    s = app.wait(lambda s: s['menu'] == 'Connected' and s['notifications'], 8, 'the reel is ready')
    check('B2', 'a finished reel gives the notification "Your reel is ready"', s['notifications'] == ['Your reel is ready'] and s['dock'] is None, str(s['notifications']))
    app.native('clicknotification')
    s2 = app.wait(lambda s: s['page'] == 'panel' and s['url'].endswith('#/jobs/job-1'), 10, 'the page of the reel')
    check('B2', 'a click on the notification opens the page of that reel', s['notificationRoutes'] == ['jobs/job-1'] and s2['url'] == stub.url + '/#/jobs/job-1', s2['url'])
    sql(home, "INSERT INTO jobs (id,type,status,stage,pct,created_at) VALUES ('job-2','render','running','script',5,?)", (now,))
    app.wait(lambda s: s['menu'].startswith('Working'), 8, 'a second reel')
    sql(home, "UPDATE jobs SET status='failed' WHERE id='job-2'"); poll()
    s = app.wait(lambda s: s['menu'] == 'Connected', 8, 'the failed reel ends')
    check('B2', 'a failed reel gives no "ready" notification', s['notifications'] == ['Your reel is ready'])

    os.remove(os.path.join(home, 'fake-launchd-state'))
    s = app.wait(lambda s: s['menu'] == 'Offline', 12, 'menu: Offline')
    check('R10', 'menu bar: Offline when the agent does not run', s['menu'] == 'Offline')
    open(os.path.join(home, 'fake-launchd-state'), 'w').write('running\n'); poll()
    s = app.wait(lambda s: s['menu'] == 'Connected', 12, 'menu: Connected again')
    check('R17', 'the menu recovers by itself when the agent runs again', True)
    sql(home, "INSERT OR REPLACE INTO settings VALUES ('last_poll_at', ?)", (str(int((time.time() - 900) * 1000)),))
    s = app.wait(lambda s: s['menu'] == 'Offline', 12, 'menu: Offline without a poll')
    check('R10', 'menu bar: Offline when the agent did not reach the server for minutes', True)
    poll()
    app.wait(lambda s: s['menu'] == 'Connected', 12, 'Connected')

    # ---- the server has a newer agent than this Mac
    sd = os.path.join(home, 'Library/Application Support/CreateViralReels-Setup'); os.makedirs(sd)
    open(os.path.join(sd, 'VERSION'), 'w').write('agent old0000, engine old1111\n')
    s = app.wait(lambda s: s['menu'] == 'Needs update', 12, 'menu: Needs update')
    check('R10', 'menu bar: Needs update, with the item "Update the agent on this Mac…"', 'Update the agent on this Mac…' in s['menuItems'], str(s['menuItems']))
    app.wait_js("return document.getElementById('mac').textContent.indexOf('\"update\"')>0", 8, 'the panel hears "update"')
    check('R17', 'the panel hears "Needs update" for this Mac (setMac: update)', app.js(MAC) == '{"state":"update","agentId":"11111111-2222-3333-4444-555555555555","update":true}')
    # a job runs while the update waits: the work wins in the menu, in the Dock and in the panel
    sql(home, "INSERT INTO jobs (id,type,status,stage,pct,created_at) VALUES ('job-3','render','running','voice',44,?)", (now,))
    s = app.wait(lambda s: s['menu'].startswith('Working'), 8, 'menu: Working, with an update that waits')
    check('R10', 'an update waits and a reel is in work: the menu shows the reel, its step and its percent', s['menu'] == 'Working on a reel: voice 44%', s['menu'])
    check('B3', 'an update waits and a reel is in work: the Dock shows the same percent', s['dock'] == {'percent': 44}, str(s['dock']))
    check('R10', 'under the reel, a second line says "Needs update"', s['menuItems'][:2] == ['Working on a reel: voice 44%', 'Needs update'], str(s['menuItems']))
    check('R10', 'the menu does not offer the update while the reel is in work', 'Update the agent on this Mac…' not in s['menuItems'], str(s['menuItems']))
    app.wait_js("return document.getElementById('mac').textContent.indexOf('\"ready\"')>0", 8, 'the panel hears "ready" during the work')
    check('R17', 'the panel hears "ready" for this Mac, so "Your Macs" shows the work', app.js(MAC) == '{"state":"ready","agentId":"11111111-2222-3333-4444-555555555555","update":true}')
    sql(home, "UPDATE jobs SET status='done', pct=100 WHERE id='job-3'"); poll()
    s = app.wait(lambda s: s['menu'] == 'Needs update', 8, 'menu: Needs update after the work')
    check('R10', 'after the work the menu says Needs update again, and the Dock shows no percent', 'Update the agent on this Mac…' in s['menuItems'] and s['dock'] is None)
    app.wait_js("return document.getElementById('mac').textContent.indexOf('\"update\"')>0", 8, 'the panel hears "update" again')
    check('R9', 'the update does not start by itself', not os.path.exists(os.path.join(home, 'stub-setup.log')))

    # ---- the panel sends the user to the setup ("Open the setup"): the page asks the update question
    UPD = "return Array.prototype.map.call(document.querySelectorAll('.updatecard button'), function(b){return b.textContent.trim()});"
    OPEN = "window.webkit.messageHandlers.cvr.postMessage({action:'openSetup'})"
    app.js(OPEN)
    app.wait(lambda s: s['page'] == 'setup' and s['setup']['update'] is True, 10, 'the setup page with the update question')
    app.wait_js("return document.querySelectorAll('.updatecard').length===1", 6, 'the update card')
    check('R10', 'Needs update: the setup page has one message with "Update now" and "Later"', app.js(UPD) == ['Update now', 'Later'], str(app.js(UPD)))
    app.click('updateLater')
    s = app.wait(lambda s: s['page'] == 'panel', 10, 'back on the panel after "Later"')
    check('R9', '"Later" starts nothing, and the menu still says Needs update', not os.path.exists(os.path.join(home, 'stub-setup.log')) and s['menu'] == 'Needs update')
    app.wait_js("return !!document.getElementById('mac')", 8, 'the panel page')
    app.js(OPEN)
    app.wait(lambda s: s['page'] == 'setup' and s['setup']['update'] is True, 10, 'the question shows again')
    app.click('update')
    s = app.wait(lambda s: s['menu'] == 'Connected' and not s['setup']['busy'], 90, 'the update finishes')
    runs = [l.split()[0] for l in open(os.path.join(home, 'stub-setup.log')).read().splitlines()]
    check('R10', '"Update now" runs the installer (install, then reelcreator-install), then the menu says Connected', runs == ['install', 'reelcreator-install'] and s['setup']['update'] is False, str(runs))
    check('R9', 'the update keeps the pairing', sqlite3.connect(db_of(home)).execute("SELECT value FROM settings WHERE key='agent_id'").fetchone()[0] == '11111111-2222-3333-4444-555555555555')
    open(os.path.join(sd, 'VERSION'), 'w').write('agent old0000, engine old1111\n')
    app.native('home'); app.wait(lambda s: s['page'] == 'panel' and s['menu'] == 'Needs update', 12, 'Needs update again, on the panel')
    open(os.path.join(sd, 'VERSION'), 'w').write(stub.bundle_version + '\n')
    s = app.wait(lambda s: s['menu'] == 'Connected', 12, 'Connected with the same version')
    check('R10', 'the same version as the server: no update item', 'Update the agent on this Mac…' not in s['menuItems'])
    app.wait_js("return document.getElementById('mac').textContent.indexOf('\"ready\"')>0", 8, 'the panel hears "ready" again')
    app.native('reload')
    app.wait_js("return window.__macCalls===1 && document.getElementById('mac').textContent.indexOf('\"ready\"')>0", 10, 'setMac after a new load')
    check('R17', 'the app tells the panel again after each page load', True)

    app.native('login'); on = app.state()['startAtLogin']; app.native('login'); off = app.state()['startAtLogin']
    check('R10', '"Start at login" switches on and off', on is True and off is False)
finally:
    cleanup(home, app); stub.stop()
finish()
