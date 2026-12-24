#!/usr/bin/env python3
"""The window (rules R4, R14, R15, R16 and the desktop behaviour): the panel loads, the sign-in stays, "Add a video"
opens a file window, "Download" saves the reel, a change in a browser shows in the app, a new panel build loads
when the page is idle, links to other sites go to the browser, the menus and shortcuts are there.
"""
import hashlib, json, os, time, urllib.request
from harness import *

home = new_home(); stub = Stub(home); store = new_store()
install_fake_agent(home, stub.url)
video = os.path.join(home, 'my clip.mp4'); open(video, 'wb').write(os.urandom(70_000))
app = App(home, stub.url, {'CVR_APP_TEST_STORE': store, 'CVR_APP_TEST_PICK': video, 'CVR_APP_VERSION_CHECK_S': '3'})
try:
    app.launch()
    s = app.wait(lambda s: s['page'] == 'panel' and s['title'] == 'Create Viral Reels', 15, 'the panel in the window')
    app.wait_js("return document.getElementById('ver').textContent==='build-1'", 10, 'the panel page')
    check('R4', 'the window shows the page of the server, with its title', s['url'].startswith(stub.url) and stub.paths('/app.js'))
    check('R13', 'the panel can see that it runs in the app (flag and user agent)', app.js("return document.getElementById('flag').textContent") == '{"app":"mac","version":"%s"}' % APP_VERSION
          and s['userAgent'].endswith('CreateViralReelsMac/' + APP_VERSION), s['userAgent'])

    # ---- R14: the sign-in stays
    check('R14', 'a new window is signed out', app.js("return document.getElementById('who').textContent") == 'signed out')
    app.js("document.getElementById('loginbtn').click()")
    app.wait_js("return document.getElementById('who').textContent==='%s'" % EMAIL, 10, 'signed in')
    app.native('frame 140 160 1010 705')
    placed = app.state()['frame']
    app.quit(); app.launch()
    s = app.wait(lambda s: s['page'] == 'panel', 15, 'the panel after a restart')
    check('B6', 'the window keeps its size and position after quit and start', placed == [140, 160, 1010, 705] and s['frame'] == placed, f"{placed} {s['frame']}")
    app.wait_js("return document.getElementById('who').textContent==='%s'" % EMAIL, 10, 'still signed in')
    check('R14', 'after quit and start the user is still signed in', True)
    check('B6', 'the sign-in stays (website data on disk)', True)

    # ---- R14: "Add a video" opens the file window, the file goes to the server
    app.js("document.getElementById('addvideo').click()")
    app.wait_js("return document.getElementById('uploaded').textContent==='my clip.mp4 70000'", 10, 'the upload')
    s = app.state()
    check('R14', '"Add a video" opens the file window of macOS', s['filePanels'] == 1)
    check('R14', 'the picked video goes to the server, byte for byte', [u[1:] for u in stub.uploads] == [(hashlib.sha256(open(video, 'rb').read()).hexdigest(), 70000)], str(stub.uploads))

    # ---- R14: "Download" saves the reel in Downloads
    app.js("document.getElementById('dl').click()")
    s = app.wait(lambda s: len(s['downloads']) == 1, 10, 'the download')
    dest = os.path.join(home, 'Downloads', 'reel.mp4')
    check('R14', '"Download" saves the reel in the Downloads folder', s['downloads'] == [dest] and open(dest, 'rb').read() == REEL, str(s['downloads']))
    check('R14', 'the page stays the panel after a download', s['page'] == 'panel' and app.js("return document.getElementById('ver').textContent") == 'build-1')
    app.wait_js("var t=document.getElementById('cvr-toast'); return !!t && t.textContent.indexOf('Saved to Downloads: reel.mp4')===0 && t.querySelector('button').textContent==='Show in Finder'", 5, 'the message with Show in Finder')
    check('B4', 'a saved file gives a message with "Show in Finder"', True)
    app.js("document.getElementById('dl').click()")
    s = app.wait(lambda s: len(s['downloads']) == 2, 10, 'the second download')
    check('R14', 'a second download does not replace the first file', s['downloads'][1] == os.path.join(home, 'Downloads', 'reel 2.mp4'))
    app.js("document.getElementById('dlblob').click()")
    s = app.wait(lambda s: len(s['downloads']) == 3, 10, 'a download that the page makes itself')
    check('R14', 'a file that the page makes (a backup) is saved too', open(os.path.join(home, 'Downloads', 'backup.json')).read() == 'blob-bytes')

    # ---- links to other sites
    app.js("document.getElementById('ext').click()")
    s = app.wait(lambda s: s['externalOpens'], 10, 'the link to another site')
    check('B', 'a link to another site goes to the browser of the user, the window stays on the panel', s['externalOpens'] == ['https://example.com/help'] and s['url'].startswith(stub.url))

    # ---- an embedded frame cannot open a program of the Mac, the browser or a download (no click of the user)
    n_dl = len(s['downloads'])
    for do in ('scheme', 'mail', 'top', 'open', 'download', 'dlattr'):
        app.js("var f=document.createElement('iframe');f.src='/frame.html?do=%s';document.body.appendChild(f)" % do)
    s = app.wait(lambda s: len(s.get('refused', [])) >= 6, 12, 'the app refuses the six tries of the frame')
    time.sleep(1.5)
    s = app.state()
    check('SEC', 'a frame opens no URL outside the app (smb, mailto, another site, a new window)', s['externalOpens'] == ['https://example.com/help'], str(s['externalOpens']) + ' ' + str(s['refused']))
    check('SEC', 'a frame saves no file to Downloads', len(s['downloads']) == n_dl and sorted(os.listdir(os.path.join(home, 'Downloads'))) == sorted(os.path.basename(d) for d in s['downloads']), str(s['downloads']))
    check('SEC', 'the window stays on the panel', s['page'] == 'panel' and s['url'].startswith(stub.url))
    app.js("location.href='smb://files.example/share'"); app.js("document.getElementById('smb').click()")
    time.sleep(1.5); s = app.state()
    check('SEC', 'the main frame opens only http, https, mailto and claude: smb is refused, with and without a click', s['externalOpens'] == ['https://example.com/help'] and len(s['refused']) >= 8, str(s['refused'][-3:]))
    app.js("location.href='mailto:help@example.com'")
    time.sleep(1); s = app.state()
    check('SEC', 'mailto without a click of the user is refused', s['externalOpens'] == ['https://example.com/help'])
    app.js("document.getElementById('mail').click()")
    s = app.wait(lambda s: len(s['externalOpens']) == 2, 8, 'the mail link')
    check('SEC', 'a click on a mail link in the panel opens the mail program', s['externalOpens'][1] == 'mailto:help@example.com')

    # ---- R15: one data, no second copy
    urllib.request.urlopen(urllib.request.Request(stub.url + '/api/projects', data=b'Made in a browser', method='POST')).read()
    t0 = time.time()
    app.wait_js("return document.getElementById('projects').textContent.indexOf('Made in a browser')>0", 6, 'the change of the browser in the app')
    check('R15', 'a change in a browser shows in the app without a refresh', time.time() - t0 < 5, '%.1f s' % (time.time() - t0))
    app.js("document.getElementById('pname').value='Made in the app'; document.getElementById('addproject').click()")
    end = time.time() + 5
    while 'Made in the app' not in stub.projects and time.time() < end: time.sleep(0.1)
    seen = json.loads(urllib.request.urlopen(stub.url + '/api/projects').read())
    check('R15', 'a change in the app is on the server, where a browser reads it', seen == ['First project', 'Made in a browser', 'Made in the app'], str(seen))
    appdir = os.path.join(home, 'Library/Application Support/CreateViralReelsApp')
    names = sorted(os.listdir(appdir))
    check('R15', 'the app keeps no copy of projects, reels or jobs (its folder holds only its log and the window frame)', names == ['app.log', 'window-frame'], str(names))

    # ---- a file that the user drops on the window (the page gets the same "drop" event from a real drag)
    DROP = """var f=new File([new Uint8Array(%d).fill(7)],'%s',{type:'%s'});var dt=new DataTransfer();dt.items.add(f);
      var e=new Event('drop',{bubbles:true,cancelable:true});Object.defineProperty(e,'dataTransfer',{value:dt});document.getElementById('projects').dispatchEvent(e);return e.defaultPrevented;"""
    n_up = len(stub.uploads)
    took = app.js(DROP % (300, 'notes.txt', 'text/plain'))
    app.wait_js("var t=document.getElementById('cvr-toast'); return !!t && t.getAttribute('role')==='alert'", 5, 'the message for a file that is not a video')
    msg = app.js("return document.getElementById('cvr-toast').textContent")
    time.sleep(1)
    check('B1', 'a dropped file that is not a video: one plain message, nothing starts', took is True and msg == 'This file is not a video. Drop one MP4, MOV or WebM file.'
          and app.js("return document.querySelectorAll('#cvr-toast').length") == 1 and len(stub.uploads) == n_up and 'mode=face' not in app.js("return location.hash"), msg)
    app.js(DROP % (4321, 'my drop.mov', 'video/quicktime'))
    app.wait_js("return document.getElementById('uploaded').textContent==='face my drop.mov 4321'", 10, 'the dropped video in "Edit my video"')
    check('B1', 'a video dropped on the window opens "Add a video" with that file', 'inspire/new?mode=face' in app.js("return location.hash")
          and stub.uploads[-1][1:] == (hashlib.sha256(bytes([7]) * 4321).hexdigest(), 4321), str(stub.uploads[-1]))

    # ---- back and forward
    app.js("location.hash='#/one'"); time.sleep(0.4); app.js("location.hash='#/two'"); time.sleep(0.4)
    app.native('back'); app.wait_js("return location.hash==='#/one'", 5, 'back')
    app.native('forward'); app.wait_js("return location.hash==='#/two'", 5, 'forward')
    app.native('reload'); app.wait_js("return location.hash==='#/two' && document.getElementById('ver').textContent==='build-1'", 8, 'reload')
    check('B5', 'reload, back and forward work on the panel', True)

    # ---- R16: a new panel build
    app.js("document.getElementById('pname').blur(); document.getElementById('qm-topic').focus(); document.getElementById('qm-topic').value='half a sentence'")
    stub.version = 'build-2'
    time.sleep(6)
    check('R16', 'a new build does not load while the user types', app.js("return document.getElementById('ver').textContent") == 'build-1'
          and app.js("return document.getElementById('qm-topic').value") == 'half a sentence' and app.state()['reloads'] == 0)
    app.js("document.getElementById('qm-topic').blur()")
    app.wait_js("return document.getElementById('ver').textContent==='build-2'", 12, 'the new build')
    check('R16', 'the new build loads by itself when the page is idle', app.state()['reloads'] == 1)
    app.wait_js("return document.getElementById('who').textContent==='%s'" % EMAIL, 10, 'signed in after the reload')
    check('R16', 'the user stays signed in after the new build loads', True)

    # ---- the offline page, and the recovery without a click (R17)
    stub.stop()
    app.native('home')
    s = app.wait(lambda s: s['page'] == 'error', 15, 'the offline page')
    app.wait_js("return !!document.querySelector('[data-act=retryLoad]')", 10, 'the offline page content')
    check('B7', 'no connection: the offline page, with one "Try again"', app.js("return document.querySelectorAll('.btn.primary').length") == 1
          and app.js("return document.querySelector('.btn.primary').textContent") == 'Try again')
    stub.start()
    t0 = time.time()
    app.wait(lambda s: s['page'] == 'panel', 20, 'the panel returns')
    app.wait_js("return document.getElementById('ver') && document.getElementById('ver').textContent==='build-2'", 10, 'the panel page again')
    check('B7', 'the app recovers by itself when the server answers again', True, '%.1f s' % (time.time() - t0))
    stub.stop(); app.native('home'); app.wait(lambda s: s['page'] == 'error', 15, 'offline again'); stub.start()
    t0 = time.time(); app.native('recover')
    app.wait(lambda s: s['page'] == 'panel', 5, 'the panel after a wake')
    check('B7', 'after sleep (the wake signal) the app loads the panel again at once', time.time() - t0 < 5)
    stub.stop(); app.native('home'); app.wait(lambda s: s['page'] == 'error', 15, 'offline a third time'); stub.start()
    app.js("document.querySelector('[data-act=retryLoad]').click()")
    app.wait(lambda s: s['page'] == 'panel', 10, '"Try again" loads the panel')
    check('NET', '"Try again" loads the panel', True)

    # ---- menus and shortcuts
    mm = app.state()['mainMenu']
    want = ['File>Make a Reel|n', 'Create Viral Reels>Settings…|,', 'View>Reload|r', 'View>Back|[', 'View>Forward|]', 'Edit>Copy|c', 'Edit>Paste|v', 'Edit>Cut|x', 'Edit>Select All|a',
            'Create Viral Reels>Quit Create Viral Reels|q', 'View>Enter Full Screen|f', 'Window>Minimize|m']
    check('B5', 'the menus and shortcuts are there: Cmd-N, Cmd-R, Cmd-[, Cmd-], Cmd-,', all(w in mm for w in want), str([w for w in want if w not in mm]))
    app.wait_js("return !!document.getElementById('qm-topic')", 10, 'the page')
    app.native('settings')
    app.wait_js("return location.hash==='#/settings'", 5, 'the settings route')
    check('B', 'Cmd-, opens the settings of the panel', True)
    app.native('makereel')
    app.wait_js("return location.hash==='#/' && document.activeElement && document.activeElement.id==='qm-topic'", 6, 'the quick card')
    check('B5', 'Cmd-N goes to the quick card and puts the cursor in the topic field', True)
finally:
    cleanup(home, app); stub.stop(); remove_store(store)
finish()
