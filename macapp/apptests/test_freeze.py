#!/usr/bin/env python3
"""The app never freezes: the main thread answers while launchctl, the database and an unpack are slow.

App 1.0.3 froze for ever: a change of the network came while the main thread waited for launchctl, and the state file
then asked for the same state. This test makes the same case with a program that stands in for launchctl.
"""
import os, time
from harness import *


def slow_launchctl(home, seconds):
    """Answers at once and closes its output, but ends later: the real one does the same on a busy Mac."""
    p = os.path.join(home, 'launchctl'); tmp = p + '.new'
    open(tmp, 'w').write('#!/bin/bash\ncd "$(dirname "$0")"\necho "state = $(cat fake-launchd-state)"\nexec 1>&- 2>&-\n'
                         'touch launchctl-runs\nsleep %s\nrm -f launchctl-runs\n' % seconds)
    os.chmod(tmp, 0o755); os.replace(tmp, p)
    return p


def watchdog(home):
    try: return json.load(open(os.path.join(home, 'watchdog.json')))
    except (OSError, ValueError): return {}


def main():
    home = new_home(); stub = Stub(home); install_fake_agent(home, stub.url)
    sd = os.path.join(home, 'Library/Application Support/CreateViralReels-Setup'); os.makedirs(sd)
    open(os.path.join(sd, 'VERSION'), 'w').write(stub.bundle_version + '\n')
    app = App(home, stub.url, {'CVR_APP_LAUNCHCTL': slow_launchctl(home, 0.4), 'CVR_APP_WATCHDOG': os.path.join(home, 'watchdog.json')})
    def alive():
        """The app writes its state again, and the watchdog gets answers."""
        t = time.time(); time.sleep(4)
        return app.state().get('at', 0) > t and watchdog(home).get('waiting', 9) < 1
    try:
        app.launch(); app.wait(lambda s: s['page'] == 'panel', 15, 'the panel')
        app.native('network'); time.sleep(16)
        w = watchdog(home)
        if not check('FREEZE', 'a network change during the wait for launchctl does not freeze the app', alive() and w['max'] < 1, str(w)[:300]):
            return      # a frozen app answers no more questions
        slow_launchctl(home, 3); app.native('network'); time.sleep(16)
        w = watchdog(home)
        check('FREEZE', 'launchctl needs 3 seconds: the main thread answers in less than 1 second', alive() and w['max'] < 1, str(w)[:300])
        slow_launchctl(home, 0.1)
        sql(home, "INSERT OR REPLACE INTO settings VALUES ('last_poll_at', ?)", (str(int(time.time() * 1000)),))
        c = sqlite3.connect(db_of(home)); c.execute('BEGIN EXCLUSIVE'); time.sleep(8); c.rollback(); c.close()
        w = watchdog(home)
        check('FREEZE', 'the agent holds its database for 8 seconds: the main thread answers', alive() and w['max'] < 1, str(w)[:300])
        # an update with a large bundle: the unpack needs some seconds
        pad = os.urandom(1_000_000) * 160
        buf = io.BytesIO()
        with tarfile.open(fileobj=buf, mode='w:gz', compresslevel=1) as t:
            for name, data, mode in (('VERSION', b'agent new0000, engine new1111\n', 0o644), ('agent/setup.sh', open(os.path.join(HERE, 'stub-setup.sh'), 'rb').read(), 0o755), ('engine/cli.mjs', b'//\n', 0o644), ('engine/padding.bin', pad, 0o644)):
                i = tarfile.TarInfo(name); i.size = len(data); i.mode = mode; t.addfile(i, io.BytesIO(data))
        stub.bundle = buf.getvalue(); stub.sha = hashlib.sha256(stub.bundle).hexdigest(); stub.bundle_version = 'agent new0000, engine new1111'
        open(os.path.join(home, 'stub-speed'), 'w').write('0.2')
        app.quit(); app.launch(); app.wait(lambda s: s['page'] == 'panel', 15, 'the panel')
        sql(home, "INSERT OR REPLACE INTO settings VALUES ('last_poll_at', ?)", (str(int(time.time() * 1000)),))
        app.wait(lambda s: s['menu'] == 'Needs update', 15, 'Needs update')
        app.native('setup'); app.click('update')
        app.wait(lambda s: s['menu'] == 'Connected' and not s['setup']['busy'], 90, 'the update ends')
        w = watchdog(home)
        check('FREEZE', 'an update with a large bundle: the main thread answers', w['max'] < 1, str(w)[:300])
        # a quit while launchctl is slow
        slow_launchctl(home, 4); time.sleep(6); t = time.time(); code = app.quit(timeout=9)
        check('FREEZE', 'a quit while launchctl is slow ends the app in less than 6 seconds', code == 0 and time.time() - t < 6, f'code {code}, {time.time() - t:.1f} s')
    finally:
        if app.proc: app.proc.kill(); app.proc.wait(); app.proc = None
        cleanup(home, app); stub.stop()


if __name__ == '__main__':
    main(); finish()
