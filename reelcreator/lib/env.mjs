// Child processes: isolated environment, process groups, tree kill, timeouts.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFileSync } from 'node:child_process';

/** The same environment the setup.sh wrappers build (env -i …), plus `extra`. */
export function isolatedEnv(P, extra = {}) {
  const user = process.env.USER || process.env.LOGNAME || '';
  return {
    HOME: process.env.HOME, USER: user, LOGNAME: process.env.LOGNAME || user, SHELL: '/bin/bash',
    TERM: process.env.TERM || 'xterm-256color', LANG: process.env.LANG || 'en_US.UTF-8',
    TMPDIR: process.env.TMPDIR || '/tmp',
    PATH: [P.bin, P.nodeDir, path.dirname(P.ffmpeg), path.dirname(P.claudeBin), '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':'),
    CVR_HOME: P.root,
    CLAUDE_CONFIG_DIR: P.claudeHome,
    ANTHROPIC_CONFIG_DIR: path.join(P.root, 'anthropic-config'),
    DISABLE_AUTOUPDATER: '1',
    PLAYWRIGHT_BROWSERS_PATH: path.join(P.root, 'runtime', 'ms-playwright'),
    PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD: '1',
    ...extra,
  };
}

/** Minimal env for wrapper scripts (they rebuild the environment themselves with env -i). */
export function wrapperEnv(extra = {}) {
  const e = {};
  for (const k of ['HOME', 'USER', 'LOGNAME', 'TERM', 'LANG', 'TMPDIR']) if (process.env[k]) e[k] = process.env[k];
  e.PATH = '/usr/bin:/bin:/usr/sbin:/sbin';
  return { ...e, ...extra };
}

export function pidAlive(pid) {
  if (!pid) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; }
}

/** pid plus every descendant (children of `script` run in their own session, so a group kill misses them). */
export function descendants(pid) {
  let rows;
  try { rows = execFileSync('/bin/ps', ['-A', '-o', 'pid=,ppid='], { encoding: 'utf8' }); } catch { return [pid]; }
  const kids = new Map();
  for (const line of rows.split('\n')) {
    const [a, b] = line.trim().split(/\s+/).map(Number);
    if (!a) continue;
    if (!kids.has(b)) kids.set(b, []);
    kids.get(b).push(a);
  }
  const out = []; const stack = [pid];
  while (stack.length) {
    const p = stack.pop();
    out.push(p);
    for (const c of kids.get(p) || []) stack.push(c);
  }
  return out;
}

export function killTree(pid, sig = 'SIGTERM') {
  if (!pid) return;
  const all = descendants(pid);
  try { process.kill(-pid, sig); } catch { /* not a group leader or gone */ }
  for (const p of all) { try { process.kill(p, sig); } catch { /* gone */ } }
}

/** SIGTERM the tree, then SIGKILL after `graceMs`. Resolves when the root has exited (or after grace+1 s). */
export function terminate(child, graceMs = 5000) {
  if (!child || child.exitCode != null || child.signalCode != null) return Promise.resolve();
  const pid = child.pid;
  const tree = descendants(pid);
  killTree(pid, 'SIGTERM');
  return new Promise((resolve) => {
    let done = false;
    const finish = () => { if (!done) { done = true; clearTimeout(t1); clearTimeout(t2); resolve(); } };
    const t1 = setTimeout(() => {
      killTree(pid, 'SIGKILL');
      for (const p of tree) { try { process.kill(p, 'SIGKILL'); } catch { /* gone */ } }
    }, graceMs);
    const t2 = setTimeout(finish, graceMs + 1000);
    child.once('close', () => {
      // stragglers that escaped the group (e.g. setsid) still get the signal
      for (const p of tree) if (p !== pid && pidAlive(p)) { try { process.kill(p, 'SIGKILL'); } catch { /* gone */ } }
      finish();
    });
  });
}

/**
 * Spawn in its own process group. opts: {cwd, env, input (string), timeoutMs, onLine(line), onSpawn(child),
 * signal (AbortSignal), maxOut}. Resolves {code, signal, stdout, stderr, timedOut, aborted}.
 */
export function runProcess(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(cmd, args, {
        cwd: opts.cwd, env: opts.env, detached: true,
        stdio: [opts.input != null ? 'pipe' : 'ignore', 'pipe', 'pipe'],
      });
    } catch (e) { reject(e); return; }
    const maxOut = opts.maxOut ?? 8 * 1024 * 1024;
    let stdout = '', stderr = '', lineBuf = '', timedOut = false, aborted = false;
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      if (stdout.length < maxOut) stdout += d;
      if (opts.onLine) {
        lineBuf += d;
        let nl;
        while ((nl = lineBuf.indexOf('\n')) >= 0) {
          const line = lineBuf.slice(0, nl); lineBuf = lineBuf.slice(nl + 1);
          try { opts.onLine(line); } catch { /* handler errors never kill the reader */ }
        }
        if (lineBuf.length > maxOut) lineBuf = '';
      }
    });
    child.stderr.on('data', (d) => { stderr = (stderr + d).slice(-64 * 1024); });
    const timer = opts.timeoutMs ? setTimeout(() => { timedOut = true; terminate(child); }, opts.timeoutMs) : null;
    const onAbort = () => { aborted = true; terminate(child, opts.killGraceMs ?? 2000); };
    if (opts.signal) {
      if (opts.signal.aborted) onAbort(); else opts.signal.addEventListener('abort', onAbort, { once: true });
    }
    child.on('error', (e) => { clearTimeout(timer); opts.signal?.removeEventListener('abort', onAbort); reject(e); });
    child.on('close', (code, sig) => {
      clearTimeout(timer);
      opts.signal?.removeEventListener('abort', onAbort);
      if (opts.onLine && lineBuf) { try { opts.onLine(lineBuf); } catch { /* ignore */ } }
      resolve({ code, signal: sig, stdout, stderr, timedOut, aborted });
    });
    if (opts.onSpawn) opts.onSpawn(child);
    if (opts.input != null) {
      child.stdin.on('error', () => { /* child closed stdin early */ });
      child.stdin.end(opts.input);
    }
  });
}

export function isExecutable(p) {
  try { fs.accessSync(p, fs.constants.X_OK); return fs.statSync(p).isFile(); } catch { return false; }
}

/** Shell scripts named open / xdg-open that do nothing: put first in PATH so no child can open a browser. */
export function ensureNoOpenShims(dir) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  for (const n of ['open', 'xdg-open', 'browser-noop']) {
    const f = path.join(dir, n);
    if (!fs.existsSync(f)) fs.writeFileSync(f, '#!/bin/sh\nexit 0\n', { mode: 0o755 });
  }
  return dir;
}
