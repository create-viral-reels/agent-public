"""Test tools for the Mac app: a stub server, a test home folder and a remote control of the app.

The app runs in its test mode (CVR_APP_HOME, CVR_APP_SERVER). It never touches the real home folder, the real
agent, launchd, the Keychain or the live server. See README.md, "Tests".
"""
import hashlib, http.server, io, json, os, shutil, signal, socketserver, sqlite3, subprocess, sys, tarfile, tempfile, threading, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
MACAPP = os.path.dirname(HERE)
# The tests drive the test build (CVR_APP_VARIANT=test bash scripts/build-app.sh): a release build has no test home.
APP_BIN = os.environ.get('CVR_APP_BIN') or os.path.join(MACAPP, 'dist', 'test', 'Create Viral Reels.app', 'Contents', 'MacOS', 'CreateViralReels')
EMAIL = 'tester@example.com'
APP_VERSION = open(os.path.join(MACAPP, 'Sources', 'CVRCore', 'Environment.swift')).read().split('let appVersion = "')[1].split('"')[0]
RESULTS = []          # (rule, name, ok, note)


def check(rule, name, ok, note=''):
    RESULTS.append((rule, name, bool(ok), note))
    print(('  ok   ' if ok else '  FAIL ') + f'[{rule}] {name}' + (f'  ({note})' if note and not ok else ''), flush=True)
    return bool(ok)


def finish():
    bad = [r for r in RESULTS if not r[2]]
    print(f'\n{len(RESULTS) - len(bad)} of {len(RESULTS)} checks passed' + ('' if not bad else ': ' + ', '.join(f'[{r[0]}] {r[1]}' for r in bad)))
    out = os.environ.get('CVR_TEST_RESULTS')
    if out:
        with open(out, 'a') as f:
            for r in RESULTS: f.write(json.dumps({'rule': r[0], 'test': os.path.basename(sys.argv[0]) + ': ' + r[1], 'ok': r[2]}) + '\n')
    sys.exit(1 if bad else 0)


def new_home():
    base = os.environ.get('CVR_TEST_TMP') or tempfile.gettempdir()
    return os.path.realpath(tempfile.mkdtemp(prefix='cvr-apptest-', dir=base))


def new_store():
    """A website data store for one test (cookies of the stub server). remove_store() deletes it."""
    import uuid
    return str(uuid.uuid4()).upper()


def remove_store(store):
    subprocess.run([APP_BIN, '--remove-test-store', store], capture_output=True, timeout=30)


def root_of(home): return os.path.join(home, 'Library', 'Application Support', 'CreateViralReels')
def db_of(home): return os.path.join(root_of(home), 'reelcreator-state', 'reelcreator.db')


def sql(home, statement, args=()):
    c = sqlite3.connect(db_of(home)); c.execute(statement, args); c.commit(); c.close()


def install_fake_agent(home, server, voice=True):
    """A home folder that looks like a Mac where the Terminal command installed and paired the agent."""
    r = root_of(home)
    for f in ['runtime/node/bin/node', 'bin/cvr-claude', 'engine/cli.mjs', 'reelcreator/reelcreator.mjs', 'bin/reelcreator'] + (['runtime/voicebox/Voicebox.app/Contents/MacOS/voicebox-server'] if voice else []):
        os.makedirs(os.path.dirname(os.path.join(r, f)), exist_ok=True); open(os.path.join(r, f), 'w').write('fake\n')
    os.makedirs(os.path.join(home, 'Library', 'LaunchAgents'))
    open(os.path.join(home, 'Library', 'LaunchAgents', 'com.createviralreels.reelcreator.plist'), 'w').write('<plist/>\n')
    os.makedirs(os.path.dirname(db_of(home)))
    c = sqlite3.connect(db_of(home))
    c.executescript("""CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE jobs (id TEXT PRIMARY KEY, type TEXT, status TEXT, data_json TEXT, attempt INT, lease_until INT, work_dir TEXT, pid INT NULL, stage TEXT, pct INT, error_json TEXT NULL, created_at INT, updated_at INT);""")
    c.executemany('INSERT INTO settings VALUES (?,?)', [('agent_id', '11111111-2222-3333-4444-555555555555'), ('server_url', server), ('name', 'Studio Mac'), ('last_poll_at', str(int(time.time() * 1000)))])
    c.commit(); c.close()
    open(os.path.join(home, 'fake-launchd-state'), 'w').write('running\n')


def checksums(home, skip=()):
    out = {}
    for d, _, files in os.walk(home):
        for f in files:
            p = os.path.join(d, f); rel = os.path.relpath(p, home)
            if any(rel.startswith(s) for s in skip): continue
            out[rel] = hashlib.sha256(open(p, 'rb').read()).hexdigest() + ' ' + str(os.stat(p).st_mtime_ns)
    return out


PANEL_HTML = """<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Create Viral Reels</title></head><body>
<div class="logo" id="logo">Create Viral Reels</div>
<p>user: <span id="who"></span> · route: <span id="route"></span> · flag: <span id="flag"></span> · build: <span id="ver"></span></p>
<div id="login" hidden><button id="loginbtn">Sign in</button></div>
<div id="pair" hidden>code <b id="code"></b> <button id="approve">Approve</button> <span id="pairdone"></span></div>
<input id="qm-topic" placeholder="topic"> <span id="syncchip" hidden></span>
<input type="file" id="addvideo"> <span id="uploaded"></span>
<a id="dl" href="/reel.mp4" download>Download</a> <button id="dlblob">Backup</button>
<a id="ext" href="https://example.com/help">Help</a> <a id="mail" href="mailto:help@example.com">Mail</a> <a id="smb" href="smb://files.example/share">Share</a>
mac: <span id="mac"></span>
<a data-qm="video" href="#/p/demo/inspire/new?mode=face">Add a video</a> <span id="face"></span>
<input id="pname"><button id="addproject">Add project</button> <span id="projects"></span>
<script src="app.js"></script></body></html>"""

# An embedded frame that does what a hostile embed can do, with no click of the user. "?do=" selects the try.
FRAME_HTML = """<!doctype html><html><body><a id="l" href="mailto:x@example.com">x</a><script>
var d=(location.search.match(/do=([a-z]+)/)||[])[1];
if(d==='scheme')location.href='smb://files.example/share';
if(d==='mail')document.getElementById('l').click();
if(d==='top')try{top.location.href='https://other.example/top'}catch(e){}
if(d==='open')try{window.open('https://other.example/window')}catch(e){}
if(d==='download')location.href='/reel.mp4';
if(d==='dlattr'){var a=document.createElement('a');a.href='/reel.mp4';a.download='x.mp4';document.body.appendChild(a);a.click()}
</script></body></html>"""

PANEL_JS = """(function(){
var VERSION='__VER__',$=function(i){return document.getElementById(i)};
function me(){return fetch('/api/auth/me',{credentials:'same-origin',cache:'no-store'}).then(function(r){return r.ok?r.json():null})}
function draw(){me().then(function(d){var h=location.hash;
 $('who').textContent=d&&d.user?d.user.email:'signed out';$('route').textContent=h;$('flag').textContent=JSON.stringify(window.CVR_DESKTOP||null);$('ver').textContent=VERSION;
 $('login').hidden=!!(d&&d.user);var m=h.match(/^#\\/agents\\/pair\\?code=([A-Z0-9-]+)/);$('pair').hidden=!m;if(m)$('code').textContent=m[1];})}
$('loginbtn').onclick=function(){fetch('/api/auth/login',{method:'POST',credentials:'same-origin'}).then(function(){location.hash='#/';draw()})};
$('approve').onclick=function(){fetch('/api/agents/pair',{method:'POST',credentials:'same-origin',body:JSON.stringify({userCode:$('code').textContent})}).then(function(r){$('pairdone').textContent=r.ok?'approved':'error'})};
$('addvideo').onchange=function(e){var f=e.target.files[0];if(!f)return;fetch('/api/upload?name='+encodeURIComponent(f.name),{method:'POST',body:f}).then(function(){$('uploaded').textContent=f.name+' '+f.size})};
$('dlblob').onclick=function(){var a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['blob-bytes'],{type:'application/json'}));a.download='backup.json';document.body.appendChild(a);a.click()};
$('logo').onclick=function(){location.hash='#/'};
function poll(){fetch('/api/projects',{cache:'no-store'}).then(function(r){return r.json()}).then(function(l){$('projects').textContent=l.join(',')}).catch(function(){})}
$('addproject').onclick=function(){fetch('/api/projects',{method:'POST',body:$('pname').value}).then(poll)};
window.cvrApp={setMac:function(m){$('mac').textContent=JSON.stringify(m);window.__macCalls=(window.__macCalls||0)+1;return true}};
function face(){var on=location.hash.indexOf('mode=face')>0,b=$('face');if(!on){b.innerHTML='';return}
 if(!b.firstChild)setTimeout(function(){b.innerHTML='<label id="crmdrop">Edit my video <input type="file" data-fv-file></label>'},300)}
document.addEventListener('change',function(e){if(!e.target.matches||!e.target.matches('[data-fv-file]'))return;var f=e.target.files[0];if(!f)return;
 fetch('/api/upload?name='+encodeURIComponent(f.name),{method:'POST',body:f}).then(function(){$('uploaded').textContent='face '+f.name+' '+f.size})});
window.addEventListener('hashchange',face);face();
window.addEventListener('hashchange',draw);draw();poll();setInterval(poll,1000);
})();"""

REEL = b'\x00\x00\x00\x18ftypmp42' + bytes(range(256)) * 40


class Stub:
    """The stand-in for the Create Viral Reels server: sign-in, the panel pages, the install files and a small API."""

    bundle_claim = 0      # the size that the manifest gives (a test of the real proportions)

    def __init__(self, home, port=0):
        self.home = home
        self.version = 'build-1'
        self.bundle_version = 'agent aaa1111, engine bbb2222'
        self.projects = ['First project']
        self.uploads = []
        self.log = []                   # (method, path, range header, has cookie)
        self.drop_bundle = 0            # the next N downloads of the bundle stop in the middle
        self.throttle = 0.0             # seconds between two blocks of 64 KiB of the bundle
        self.serve_manifest = True
        self.bundle = self._make_bundle()
        self.sha = hashlib.sha256(self.bundle).hexdigest()
        self.port = port
        self.httpd = None
        self.down = False
        self.start()

    def _make_bundle(self):
        buf = io.BytesIO()
        with tarfile.open(fileobj=buf, mode='w:gz') as t:
            def add(name, data, mode=0o644):
                i = tarfile.TarInfo(name); i.size = len(data); i.mode = mode; t.addfile(i, io.BytesIO(data))
            add('VERSION', (self.bundle_version + '\n').encode())
            add('agent/setup.sh', open(os.path.join(HERE, 'stub-setup.sh'), 'rb').read(), 0o755)
            add('engine/cli.mjs', b'// stub\n')
            add('engine/padding.bin', os.urandom(1_500_000))      # so the download has a visible middle
        return buf.getvalue()

    def rebuild_bundle(self, version):
        self.bundle_version = version; self.bundle = self._make_bundle(); self.sha = hashlib.sha256(self.bundle).hexdigest()

    @property
    def url(self): return f'http://127.0.0.1:{self.port}'

    def start(self):
        stub = self

        class H(http.server.BaseHTTPRequestHandler):
            protocol_version = 'HTTP/1.1'
            def log_message(self, *a): pass
            def authed(self): return 'cvr_session=ok' in (self.headers.get('Cookie') or '')
            def send(self, code, body=b'', ctype='application/json', extra=None):
                if isinstance(body, str): body = body.encode()
                self.send_response(code); self.send_header('Content-Type', ctype); self.send_header('Content-Length', str(len(body)))
                self.send_header('Cache-Control', 'no-cache')
                for k, v in (extra or {}).items(): self.send_header(k, v)
                self.end_headers()
                if self.command != 'HEAD': self.wfile.write(body)
            def gone(self):
                """No internet: the connection closes without an answer (connections that were open before, too)."""
                if not stub.down: return False
                self.close_connection = True
                try: self.connection.shutdown(2)
                except OSError: pass
                return True
            def do_HEAD(self): self.do_GET()
            def do_GET(self):
                if self.gone(): return
                path = self.path.split('?')[0]
                stub.log.append((self.command, self.path, self.headers.get('Range'), self.authed()))
                tag = {'ETag': '"%s"' % stub.version}
                if path in ('/', '/index.html'): return self.send(200, PANEL_HTML, 'text/html; charset=utf-8', tag)
                if path == '/app.js': return self.send(200, PANEL_JS.replace('__VER__', stub.version), 'application/javascript', tag)
                if path == '/api/auth/me': return self.send(200, json.dumps({'user': {'email': EMAIL}})) if self.authed() else self.send(401, '{"detail":"not signed in"}')
                if path == '/api/projects': return self.send(200, json.dumps(stub.projects))
                if path == '/frame.html': return self.send(200, FRAME_HTML, 'text/html; charset=utf-8')
                if path == '/reel.mp4': return self.send(200, REEL, 'video/mp4', {'Content-Disposition': 'attachment; filename="reel.mp4"'})
                if path == '/install/manifest.json' and stub.serve_manifest:
                    return self.send(200, json.dumps({'v': 1, 'bundle': {'sha256': stub.sha, 'bytes': stub.bundle_claim or len(stub.bundle), 'version': stub.bundle_version}, 'app': {'version': '1.0.0'}}))
                if path == '/install.sh': return self.send(200, 'main() {\n  local server="%s" sha="%s"\n}\nmain "$@"\n' % (stub.url, stub.sha), 'text/plain')
                if path == '/install/cvr-agent.tar.gz': return self.bundle()
                self.send(404, '{"detail":"not found"}')
            def bundle(self):
                data, start = stub.bundle, 0
                rng = self.headers.get('Range')
                if rng and rng.startswith('bytes='):
                    start = int(rng[6:].split('-')[0])
                    if start >= len(data): return self.send(416, b'')
                body = data[start:]
                self.send_response(206 if start else 200)
                self.send_header('Content-Type', 'application/gzip'); self.send_header('Content-Length', str(len(body)))
                if start: self.send_header('Content-Range', 'bytes %d-%d/%d' % (start, len(data) - 1, len(data)))
                self.end_headers()
                if self.command == 'HEAD': return
                stop = len(body) // 3 if stub.drop_bundle > 0 else len(body)
                if stub.drop_bundle > 0: stub.drop_bundle -= 1
                for i in range(0, stop, 65536):
                    self.wfile.write(body[i:min(i + 65536, stop)]); self.wfile.flush()
                    if stub.throttle: time.sleep(stub.throttle)
                if stop < len(body):
                    self.close_connection = True
                    try: self.connection.shutdown(2)
                    except OSError: pass
            def do_POST(self):
                if self.gone(): return
                n = int(self.headers.get('Content-Length') or 0); body = self.rfile.read(n) if n else b''
                path = self.path.split('?')[0]
                stub.log.append(('POST', self.path, None, self.authed()))
                if path == '/api/auth/login': return self.send(200, json.dumps({'user': {'email': EMAIL}}), extra={'Set-Cookie': 'cvr_session=ok; Path=/; Max-Age=86400; HttpOnly'})
                if path == '/api/agents/pair':
                    if not self.authed(): return self.send(401, '{}')
                    open(os.path.join(stub.home, 'stub-approved'), 'w').close(); return self.send(200, '{"name":"Test Mac"}')
                if path == '/api/projects': stub.projects.append(body.decode()); return self.send(200, '{}')
                if path == '/api/upload': stub.uploads.append((self.path, hashlib.sha256(body).hexdigest(), len(body))); return self.send(200, '{}')
                self.send(404, '{}')

        class S(socketserver.ThreadingMixIn, http.server.HTTPServer):
            daemon_threads = True; allow_reuse_address = True
        self.down = False
        if self.httpd: return
        self.httpd = S(('127.0.0.1', self.port), H)
        self.port = self.httpd.server_address[1]
        threading.Thread(target=self.httpd.serve_forever, daemon=True).start()

    def stop(self):
        """The server goes away (no internet for the app). start() brings it back."""
        self.down = True

    def paths(self, prefix=''): return [l[1] for l in self.log if l[1].startswith(prefix)]


class App:
    """One run of the app in a test home."""

    def __init__(self, home, server, env=None):
        self.home, self.server, self.proc = home, server, None
        self.env = dict(env or {})

    def launch(self):
        for f in ('app-state.json', 'test-result.json', 'test-cmd.js'):
            try: os.remove(os.path.join(self.home, f))
            except FileNotFoundError: pass
        e = {'PATH': '/usr/bin:/bin:/usr/sbin:/sbin', 'HOME': os.environ['HOME'], 'USER': os.environ.get('USER', ''), 'TMPDIR': os.environ.get('TMPDIR', '/tmp'),
             'CVR_APP_HOME': self.home, 'CVR_APP_SERVER': self.server, 'CVR_APP_NO_ACTIVATE': '1'}
        e.update(self.env)
        self.proc = subprocess.Popen([APP_BIN], env=e, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        self.wait(lambda s: s.get('pid') == self.proc.pid, 20, 'the app starts')
        return self

    def state(self):
        try: return json.load(open(os.path.join(self.home, 'app-state.json')))
        except (OSError, ValueError): return {}

    def step(self, sid, st=None):
        st = st or self.state()
        return next((x for x in (st.get('setup') or {}).get('steps', []) if x['id'] == sid), {})

    def wait(self, pred, timeout=20, what='a state'):
        end = time.time() + timeout
        while time.time() < end:
            s = self.state()
            try:
                if s and pred(s): return s
            except (KeyError, TypeError, IndexError): pass
            if self.proc and self.proc.poll() is not None and what != 'quit': raise AssertionError(f'the app stopped while the test waited for: {what}\n{self.proc.stderr.read().decode()[-2000:]}')
            time.sleep(0.15)
        raise AssertionError(f'timeout ({timeout} s) while the test waited for: {what}\nstate: {json.dumps(self.state())[:1500]}')

    def cmd(self, text, timeout=10):
        res = os.path.join(self.home, 'test-result.json')
        try: os.remove(res)
        except FileNotFoundError: pass
        tmp = os.path.join(self.home, 'test-cmd.tmp'); open(tmp, 'w').write(text); os.replace(tmp, os.path.join(self.home, 'test-cmd.js'))
        end = time.time() + timeout
        while time.time() < end:
            try:
                r = json.load(open(res)); return r
            except (OSError, ValueError): time.sleep(0.1)
        raise AssertionError('the app did not answer the test command: ' + text[:80])

    def js(self, code):
        r = self.cmd(code)
        if not r.get('ok'): raise AssertionError('JavaScript failed: ' + str(r.get('error'))[:300] + '\n' + code[:200])
        return r.get('value')

    def native(self, name): return self.cmd('#native:' + name)

    def wait_js(self, code, timeout=10, what='a page state'):
        end = time.time() + timeout; last = ''
        while time.time() < end:
            try:
                if self.js(code): return True
                last = 'the answer was false'
            except AssertionError as e: last = str(e)[:300]
            time.sleep(0.2)
        st = self.state()
        raise AssertionError(f'timeout while the test waited for: {what} ({last}; page {st.get("page")}, url {st.get("url")})')

    def click(self, act, step=''):
        """A click on a button of the setup page, as a person does it."""
        sel = f'[data-act="{act}"]' + (f'[data-step="{step}"]' if step else '')
        end = time.time() + 6          # the page draws a moment after the state changes
        while time.time() < end:
            if self.js(f'var b=document.querySelector(\'{sel}\'); if(!b||b.disabled) return false; b.click(); return true;'): return True
            time.sleep(0.2)
        raise AssertionError(f'the setup page has no button that can be clicked: {sel}')

    def buttons(self, step):
        """The texts of the buttons in the card of one setup step."""
        return self.js(f'return Array.prototype.map.call(document.querySelectorAll(\'[data-step="{step}"].pairstep button\'), function(b){{return b.textContent.trim()}});')

    def quit(self, timeout=10):
        if self.proc and self.proc.poll() is None:
            self.proc.send_signal(signal.SIGTERM)
            try: self.proc.wait(timeout)
            except subprocess.TimeoutExpired: self.proc.kill(); self.proc.wait()
        code = self.proc.returncode if self.proc else None
        self.proc = None
        return code


def cleanup(home, *apps):
    for a in apps:
        try: a.quit()
        except Exception: pass
    try:
        pid = int(open(os.path.join(home, 'fake-agent.pid')).read())
        os.kill(pid, signal.SIGTERM)
    except (OSError, ValueError): pass
    subprocess.run(['pkill', '-f', home], capture_output=True)
    if os.path.basename(home).startswith('cvr-apptest-'): shutil.rmtree(home, ignore_errors=True)
