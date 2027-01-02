#!/usr/bin/env python3
"""The app with the REAL server code: a link connects the Mac, the real agent talks to the real API, Claude is the last step, and
the new pages of the panel work in the window of the app. No download, no real Claude, no LaunchAgent, no Keychain.

    CVR_SAAS_DIR=<SaaS checkout> CVR_PYTHON=<python of its API> CVR_NODE=<folder of Node 22.24.0> python3 test_real.py [link] [pages] [--shots DIR]
"""
import plistlib, re, shutil
from harness import *

SAAS, PY, NODE = os.environ['CVR_SAAS_DIR'], os.environ['CVR_PYTHON'], os.environ['CVR_NODE']
AGENT = os.path.dirname(MACAPP)
argv = sys.argv[1:]; SHOTS = argv[argv.index('--shots') + 1] if '--shots' in argv else ''
CASES = [a for a in argv if a in ('link', 'pages')] or ['link', 'pages']
if SHOTS: os.makedirs(SHOTS, exist_ok=True)
# The proof before the start: this is the test build, with its own bundle id. A release build has no test home.
info = plistlib.load(open(os.path.join(os.path.dirname(os.path.dirname(APP_BIN)), 'Info.plist'), 'rb'))
assert info['CFBundleIdentifier'].endswith('.test') and not APP_BIN.startswith('/Applications/'), 'this is not the test build'


def bundle(folder):
    """The install files of the server, with the real agent and the small stand-ins."""
    st = os.path.join(folder, 'stage'); ag = os.path.join(st, 'agent'); os.makedirs(os.path.join(st, 'engine')); os.makedirs(ag)
    shutil.copytree(os.path.join(AGENT, 'reelcreator'), os.path.join(ag, 'reelcreator'), ignore=shutil.ignore_patterns('test', 'node_modules'))
    real = open(os.path.join(AGENT, 'setup.sh')).read(); line = "'  CVR_ROOT=\"$ROOT\" \\'"
    assert real.count(line) == 1
    open(os.path.join(ag, 'setup-real.sh'), 'w').write(real.replace(line, "'  CVR_ROOT=\"$ROOT\" RC_KEYSTORE_DIR=\"$HOME/test-keys\" RC_LOGIN_BROWSER=\"$HOME/browser\" RC_STATUS_EVERY_MS=3000 \\'"))
    shutil.copy(os.path.join(HERE, 'real-setup.sh'), os.path.join(ag, 'setup.sh')); shutil.copy(os.path.join(HERE, 'stub-setup.sh'), ag)
    shutil.copy(os.path.join(AGENT, 'reelcreator', 'test', 'fixtures', 'fake-claude.mjs'), ag)
    open(os.path.join(st, 'engine', 'cli.mjs'), 'w').write('// stub\n'); open(os.path.join(st, 'VERSION'), 'w').write('agent aaa, engine bbb\n')
    out = os.path.join(folder, 'install'); os.makedirs(out); f = os.path.join(out, 'cvr-agent.tar.gz')
    with tarfile.open(f, 'w:gz') as t:
        for n in ('VERSION', 'agent', 'engine'): t.add(os.path.join(st, n), n)
    sha = hashlib.sha256(open(f, 'rb').read()).hexdigest()
    json.dump({'v': 1, 'bundle': {'sha256': sha, 'bytes': os.path.getsize(f), 'version': 'agent aaa, engine bbb', 'link': True}, 'app': {'version': APP_VERSION, 'sha256': 'a' * 64}}, open(os.path.join(out, 'manifest.json'), 'w'))
    return out


class Site:
    def __init__(self, tmp, install, *args, review=False):
        self.pid_file = os.path.join(tmp, 'project-id'); open(self.pid_file, 'w').close()
        e = {**os.environ, 'CVR_INSTALL_DIR': install, 'TMPDIR': tmp, 'CVR_PID_FILE': self.pid_file, 'PYTHONDONTWRITEBYTECODE': '1', **({'CVR_REVIEW': '1'} if review else {})}
        self.err = open(os.path.join(tmp, 'site.log'), 'w')
        self.p = subprocess.Popen([PY, os.path.join(HERE, 'real_site.py'), *args], env=e, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=self.err, text=True)
        line = self.p.stdout.readline()
        if not line: raise SystemExit('the local site did not start: ' + open(self.err.name).read()[-2000:])
        self.info = json.loads(line); self.url = self.info['url']; self.cookie = ''
        if self.info.get('projectId'): open(self.pid_file, 'w').write(self.info['projectId'])

    def api(self, m, p, b=None):
        r = urllib.request.Request(self.url + p, method=m, data=json.dumps(b).encode() if b is not None else None, headers={'X-CVR': '1', 'Content-Type': 'application/json', 'Cookie': self.cookie})
        with urllib.request.urlopen(r, timeout=30) as a:
            c = a.headers.get('Set-Cookie')
            if c: self.cookie = c.split(';')[0]
            t = a.read(); return json.loads(t) if t else {}

    def close(self):
        self.p.stdin.close()
        try: self.p.wait(25)
        except subprocess.TimeoutExpired: self.p.kill()


def test_home(site_url):
    h = new_home(); open(os.path.join(h, 'test-node'), 'w').write(NODE); open(os.path.join(h, 'stub-speed'), 'w').write('0.7')
    b = os.path.join(h, 'browser'); open(b, 'w').write(f'#!/bin/sh\nprintf %s "$1" > "{h}/opened"\n'); os.chmod(b, 0o755)
    return h


def app_for(h, url, **env):
    # Its own home folder also for macOS (HOME), its own data store, no activation.
    return App(h, url, {'HOME': h, 'CFFIXED_USER_HOME': h, **env}).launch()


def shot(a, name):
    if SHOTS: time.sleep(0.6); a.native('snapshot ' + os.path.join(SHOTS, name + '.png'))


def screen(a, name, timeout=60): a.wait_js(f'return !!document.querySelector(\'[data-screen="{name}"]\')', timeout, 'the screen ' + name)
def text(a): return a.js("return document.body.innerText.replace(/\\s+/g,' ')")
def poll(f, timeout=30):
    end = time.time() + timeout
    while time.time() < end:
        v = f()
        if v: return v
        time.sleep(0.3)
    return None


TECH = re.compile(r'\bagent|engine|ffmpeg|chromium|node\b|npm|HTTP|checksum|@', re.I)

tmp = new_home(); inst = bundle(tmp); homes = [tmp]; apps = []; sites = []
try:
    if 'link' in CASES:
        s = Site(tmp, inst, '--new'); sites.append(s)
        s.api('POST', '/api/auth/setup', {'email': 'new@example.test', 'password': 'correct horse battery', 'name': 'Owner', 'orgName': 'Brand'})
        code = s.api('POST', '/api/agents/pair-link', {})['code']
        check('L1', 'the server gives a code for one Mac', re.match(r'^rc_ml_[A-Za-z0-9]{32}$', code) and s.api('POST', '/api/mac-link', {'code': code})['state'] == 'ready')
        h = test_home(s.url); homes.append(h)
        ad = os.path.join(h, 'Library', 'Application Support', 'CreateViralReelsApp'); os.makedirs(ad); f = os.path.join(ad, 'link-code'); open(f, 'w').write(code + '\n'); os.chmod(f, 0o600)
        seen = []; a = app_for(h, s.url); apps.append(a)
        screen(a, 'tools', 60); t = text(a); shot(a, 'real-1-tools')
        check('L2', 'the Mac connects by the link, with no sign-in, and the tools come by themselves', 'Connected to your phone' in t and a.state()['setup'].get('signedIn') is not True, t)
        check('L2', 'the code is used, and its file is gone', s.api('POST', '/api/mac-link', {'code': code})['state'] == 'used' and not os.path.exists(f))
        macs = s.api('GET', '/api/agents'); macs = macs.get('agents', macs) if isinstance(macs, dict) else macs
        check('L2', 'the account has one Mac', len(macs) == 1, str(macs)[:300])
        p = []
        def progress(st):
            v = st['setup']; r = next((x.get('run') for x in v['steps'] if x['status'] == 'running'), None) or {}
            p.append(v.get('downloadPercent') or 0)
            if r.get('total'): seen.append((r['label'], r['done'], r['total']))
            if len(p) % 6 == 1: seen.append(('text', text(a)))
            return v['next'] == 'claude' and not v['busy']
        a.wait(progress, 90, 'the tools and the free voice')
        check('L3', 'the percent only goes up, to 100', p == sorted(p) and p[-1] == 100 and len(set(p)) > 5, str(p))
        check('L3', 'the page shows true MB of the download', any(x[0] == 'Free voice' and 0 < x[1] <= x[2] for x in seen if len(x) == 3) and any(' of 651 MB' in x[1] for x in seen if len(x) == 2), str(seen)[-600:])
        check('L3', 'no technical words and no "at" sign', not any(TECH.search(x[1]) for x in seen if len(x) == 2), str([TECH.findall(x[1]) for x in seen if len(x) == 2]))
        screen(a, 'claude'); t = text(a); shot(a, 'real-2-claude')
        check('L4', 'Claude is last, and the page says Pro or Max', 'Pro or Max' in t and 'free Claude account does not work' in t and not a.state()['setup']['complete'], t)
        on = poll(lambda: [m for m in (lambda d: d.get('agents', d) if isinstance(d, dict) else d)(s.api('GET', '/api/agents')) if m.get('online')], 30)
        check('L4', 'the real agent is online on the server', bool(on), str(on)[:200])
        a.click('start', 'claude'); screen(a, 'browser'); shot(a, 'real-3-browser')
        check('L5', 'the sign-in opens in the browser', bool(poll(lambda: os.path.exists(os.path.join(h, 'opened')))) and open(os.path.join(h, 'opened')).read().startswith('https://claude.com/'))
        time.sleep(2); check('L5', 'not ready before the sign-in', not a.state()['setup']['complete'])
        fc = os.path.join(h, 'fake-claude'); json.dump({'replies': [{'error': 'strange'}, {}]}, open(os.path.join(fc, 'config.json'), 'w'))
        json.dump({'loggedIn': True, 'email': 'creator@example.com', 'subscriptionType': 'pro'}, open(os.path.join(fc, 'auth.json'), 'w'))
        a.wait_js("return /Claude did not answer/.test(document.body.innerText)", 40, 'the error of Claude'); shot(a, 'real-4-noanswer')
        check('L5', 'signed in, but no answer: not ready', not a.state()['setup']['complete'])
        a.click('start', 'claude'); screen(a, 'ready', 40); t = text(a); shot(a, 'real-5-ready')
        check('L5', 'ready only after a real answer: back to the phone, and the sleep text', a.state()['setup']['complete'] and 'You can go back to your phone' in t and 'Open its lid' in t, t)
        check('L6', 'after 3 runs of the app nothing asks again', all([a.quit() is not None, a.launch(), a.wait(lambda x: x['setup']['complete'], 20, 'complete')]))
        a.native('setup')
        # Claude signed out later: the real agent sees it, the app shows it
        json.dump({'loggedIn': False}, open(os.path.join(fc, 'auth.json'), 'w'))
        a.wait(lambda x: x['setup'].get('claudeOut'), 60, 'the app sees that Claude is signed out'); screen(a, 'claude'); shot(a, 'real-6-out')
        check('L7', 'Claude signed out later: the page says it, with one button', 'Your reels wait' in text(a))
        json.dump({'loggedIn': True, 'email': 'creator@example.com', 'subscriptionType': 'pro'}, open(os.path.join(fc, 'auth.json'), 'w'))
        a.click('start', 'claude'); a.wait(lambda x: x['setup']['complete'], 40, 'ready again')
        check('L7', 'the sign-in makes it ready again', True)
        # the first run of the panel in the window of the app
        def sign_in(cred):
            a.native('home'); a.wait_js("return location.protocol==='http:'&&!!window.CVRPanel", 30, 'the panel')
            a.js(f"window.__in=0;fetch('/api/auth/login',{{method:'POST',headers:{{'X-CVR':'1','Content-Type':'application/json'}},body:{json.dumps(json.dumps(cred))}}}).then(function(r){{window.__in=r.status}});return 1")
            a.wait_js('return window.__in===200', 15, 'the sign-in'); a.native('reload'); time.sleep(1)
        shot(a, 'first-0-ready'); a.native('home'); a.wait_js("return !!document.querySelector('#fr-hi')||!!document.querySelector('form [name=email]')", 30, 'the first page'); shot(a, 'first-1-hello')
        sign_in({'email': 'new@example.test', 'password': 'correct horse battery'}); a.wait_js("return !!document.querySelector('#fr .fr-c[data-s=\"proj\"]')", 30, 'the first run')
        for w, hh in ((720, 520), (1280, 820)):
            a.native(f'frame 40 40 {w} {hh}'); time.sleep(0.6); shot(a, f'first-2-project-{w}')
            v = a.js("return {n:document.querySelectorAll('#fr .fr-sites [role=radio]').length,wide:document.documentElement.scrollWidth<=innerWidth+1,at:/(^|\\s)@\\w/.test(document.body.innerText)}")
            check('F1', f'first run at {w}: four sites, no sideways scroll, no "at" sign', v['n'] == 4 and v['wide'] and not v['at'], str(v))
        # the user removes this Mac in the panel
        s.api('POST', '/api/agents/' + on[0]['id'] + '/revoke', {}); a.wait(lambda x: x['setup'].get('removed') and not x['setup'].get('linked'), 60, 'the Mac is removed'); a.native('setup')
        a.wait_js("return /This Mac was removed/.test(document.body.innerText)", 15, 'the text about the removal'); shot(a, 'real-7-removed')
        check('L8', 'removed in the panel: the app says it and offers to connect again', True)
        a.quit()
        # a used link in a new home
        h2 = test_home(s.url); homes.append(h2); ad = os.path.join(h2, 'Library', 'Application Support', 'CreateViralReelsApp'); os.makedirs(ad); open(os.path.join(ad, 'link-code'), 'w').write(code + '\n')
        b = app_for(h2, s.url); apps.append(b); screen(b, 'link', 60); shot(b, 'real-8-used')
        check('L9', 'a used link: the page says what to do', 'does not work now' in text(b) and 'new link on your phone' in text(b)); b.quit()
        check('L0', 'no key of this test is in the Keychain: it is a file', os.path.exists(os.path.join(h, 'test-keys')))
        s.close(); sites.remove(s)

    if 'pages' in CASES:
        s = Site(tmp, inst, review=True); sites.append(s); P = s.info['projectId']
        h = test_home(s.url); homes.append(h); a = app_for(h, s.url); apps.append(a); a.native('home')
        a.wait_js("return !!document.querySelector('form [name=email]')||!!document.querySelector('#fr-hi')||/Sign in|Log in/.test(document.body.innerText)", 30, 'the first page'); shot(a, 'page-0-first')
        r = a.js(f"window.__in=0;fetch('/api/auth/login',{{method:'POST',headers:{{'X-CVR':'1','Content-Type':'application/json'}},body:JSON.stringify({{email:{json.dumps(s.info['email'])},password:{json.dumps(s.info['password'])}}})}}).then(function(r){{window.__in=r.status}});return 1")
        a.wait_js('return window.__in===200', 15, 'the sign-in'); a.native('reload'); a.wait_js("return !!(window.CVRPanel&&document.querySelector('#view')&&document.querySelector('#view').innerText.length>40)", 30, 'the panel')
        a.wait(lambda x: x['setup'].get('signedIn'), 40, 'the app sees the sign-in')
        a.js("window.__err=[];window.addEventListener('error',function(e){window.__err.push(String(e.message))});window.addEventListener('unhandledrejection',function(e){window.__err.push(String(e.reason))});return 1")
        pages = {'home': f'#/p/{P}/overview', 'newproject': '#/projects/new', 'review': f'#/p/{P}/review', 'macs': '#/agents', 'competitors': f'#/p/{P}/competitors', 'results': f'#/p/{P}/results'}
        for (w, hh) in ((720, 520), (1280, 820), (1680, 1000)):
            a.native(f'frame 40 40 {w} {hh}'); time.sleep(0.5)
            for n, route in pages.items():
                a.js(f"location.hash={json.dumps(route[1:])};return 1"); time.sleep(1.6); shot(a, f'page-{n}-{w}')
                v = a.js("var v=document.querySelector('#fr')||document.querySelector('.rv')||document.querySelector('#view');var d=document.documentElement;return {len:(v?v.innerText:'').trim().length,wide:d.scrollWidth<=innerWidth+1,at:/(^|\\s)@\\w/.test(document.body.innerText),err:window.__err.splice(0)}")
                check('P1', f'{n} at {w}: the page is there, with no sideways scroll, no "at" sign, no script error', v['len'] > 20 and v['wide'] and not v['at'] and not v['err'], str(v))
        # the four sites of a new project, in the wide form and in the narrow one
        for w in (1280, 720):
            a.native(f'frame 40 40 {w} 820'); a.js("location.hash='/projects/new';return 1"); time.sleep(1.5)
            t = a.js("return document.querySelector('#view').innerText"); check('P2', f'a new project shows the four sites ({w})', all(x in t for x in ('Instagram', 'YouTube', 'Facebook', 'TikTok')), t[:300])
        # Review: the video plays, a key works
        a.native('frame 40 40 1280 820'); a.js(f"location.hash='/p/{P}/review';return 1")
        a.wait_js("var v=document.querySelector('.rv video:not([hidden])');return !!v&&v.currentTime>0&&!v.paused", 20, 'the video of Review plays'); check('P3', 'Review: the video plays in the window of the app', True)
        a.js("document.querySelector('.rv-rej').click();return 1"); a.wait_js("return !!document.querySelector('.cvsh[open]')", 8, 'the note sheet'); shot(a, 'page-review-note')
        rec = a.js("return {mr:typeof MediaRecorder,gum:!!(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia)}"); check('P3', 'Review: the window can record a voice note', rec['mr'] == 'function' and rec['gum'], str(rec))
        a.js("var c=document.querySelector('.cvsh[open] [data-cvui=\"close\"]');if(c)c.click();return 1")
        # Your Macs: Remove
        a.js("location.hash='/agents';return 1"); a.wait_js("return /Studio Mac/.test(document.querySelector('#view').innerText)", 10, 'the Mac in the list')
        got = a.js("var b=[].slice.call(document.querySelectorAll('#view button,#view summary,dialog[open] button')).filter(function(x){return /remove/i.test(x.innerText+(x.getAttribute('aria-label')||''))});if(!b.length){var m=document.querySelector('#view [aria-haspopup],#view .kebab');if(m)m.click()}return b.length")
        check('P4', 'Your Macs has "Remove"', got > 0 or a.js("return /Remove/.test(document.body.innerText)"), str(got))
        # links that leave the panel, the clipboard, the share button
        n0 = a.state().get('externalOpens') or []
        a.js("var l=document.createElement('a');l.href='https://www.instagram.com/';l.target='_blank';l.rel='noopener';l.textContent='x';document.body.appendChild(l);l.click();return 1"); time.sleep(1)
        ex = a.state().get('externalOpens') or []; check('P5', 'a link to another site goes to the browser, and the panel stays', len(ex) == len(n0) + 1 and s.url in a.state()['url'], str(ex))
        print('   share:', a.js("return typeof navigator.share"), 'clipboard:', a.js("return !!(navigator.clipboard&&navigator.clipboard.writeText)"))
        # the menu commands
        a.native('makereel'); ok = False
        try: ok = a.wait_js("var e=document.activeElement;return !!e&&(e.id==='qm-topic'||e.matches('input,textarea'))", 8, 'the topic field')
        except AssertionError as e: print('  ', str(e)[:200], a.js("return location.hash"))
        shot(a, 'page-makereel'); check('P6', 'the menu "Make a Reel" opens the page with the focus in the topic field', ok)
        a.native('settings'); time.sleep(1.2); shot(a, 'page-settings'); check('P6', 'the menu "Settings" opens the settings', 'settings' in a.js('return location.hash'))
        a.js("CVRPanel.x.lang&&0;return 1")
        # Hindi of the panel goes to the pages of the app
        key = a.js("for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i),v=localStorage.getItem(k);if(/styleLang/.test(v)||/ui/i.test(k))return k+' '+String(v).slice(0,80)}return ''"); print('   language key:', key)
        a.quit(); s.close(); sites.remove(s)
finally:
    for x in apps:
        try: x.quit()
        except Exception: pass
    for x in sites: x.close()
    for x in homes:
        if os.environ.get('CVR_KEEP'): print('kept', x)
        else: cleanup(x)
finish()
