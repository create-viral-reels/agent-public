/* The setup page. It only draws the state that native code sends, and sends the clicks back.
   After a link from the phone it shows one screen at a time (one). The usual way shows all steps as cards (cards). */
(function () {
  'use strict';
  var root = document.getElementById('root');
  var post = function (m) { try { window.webkit.messageHandlers.cvr.postMessage(m); } catch (e) { /* opened in a browser */ } };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var IC = {
    check: '<svg class="i" viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
    alert: '<svg class="i" viewBox="0 0 24 24"><path d="M12 8v5M12 16.5v.5"/><circle cx="12" cy="12" r="9"/></svg>',
    redo: '<svg class="i" viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>',
    mac: '<svg class="i" viewBox="0 0 24 24"><rect x="4.500" y="4.500" width="15" height="10.500" rx="1.800"/><path d="M2.500 18.800h19"/></svg>',
    down: '<svg class="i" viewBox="0 0 24 24"><path d="M12 4v11M7 10.500l5 5 5-5M5 20h14"/></svg>',
    chat: '<svg class="i" viewBox="0 0 24 24"><path d="M4 5.500h16v10.500H11l-4.500 4v-4H4z"/></svg>',
    web: '<svg class="i" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/></svg>',
    disk: '<svg class="i" viewBox="0 0 24 24"><rect x="3.500" y="13" width="17" height="6.500" rx="2"/><path d="m4 13.500 2.500-8h11l2.500 8M16.800 16.300h.01"/></svg>',
    net: '<svg class="i" viewBox="0 0 24 24"><path d="M4 9.500a12 12 0 0 1 16 0M7.200 13a7.500 7.500 0 0 1 9.600 0M12 17.500h.01M4 3.500l16 17"/></svg>',
    link: '<svg class="i" viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.700 0l3-3a4 4 0 0 0-5.700-5.700l-1 1M14 10a4 4 0 0 0-5.700 0l-3 3a4 4 0 0 0 5.700 5.700l1-1"/></svg>'
  };
  var W = window.cvrWords.en, hi = false;
  var BADGE = { pending: ['', 'Not started'], running: ['run', 'In progress'], done: ['ok', 'Done'], failed: ['down', 'Stopped'], skipped: ['', 'Skipped'] };

  function actions(s, st) {
    var b = [];
    if (s.id === 'signin' && s.status !== 'done') b.push('<button type="button" class="btn primary" data-act="signin">' + esc(hi ? W.title.signin : 'Sign in') + '</button>');
    if (s.id === 'tools' && s.enabled) b.push('<button type="button" class="btn primary" data-act="start" data-step="tools">' + (s.status === 'failed' ? IC.redo + esc(W.again) : s.interrupted ? esc(W.on) : esc(W.get || 'Download')) + '</button>');
    if (s.id === 'connect') {
      if (s.status === 'running' && st.pairing && st.pairing.code) b.push('<button type="button" class="btn primary" data-act="approve"' + (st.pairing.url ? '' : ' disabled') + '>' + esc(W.approve || 'Approve in the panel') + '</button>');
      else if (s.enabled) b.push('<button type="button" class="btn primary" data-act="start" data-step="connect">' + (s.status === 'failed' ? IC.redo + esc(W.again) : esc(hi ? W.title.connect : 'Connect this Mac')) + '</button>');
    }
    if (s.id === 'voice' && s.enabled) {
      b.push('<button type="button" class="btn' + (st.next === 'voice' ? ' primary' : '') + '" data-act="start" data-step="voice">' + (s.status === 'failed' ? IC.redo + esc(W.again) : esc(W.dVoiceB)) + '</button>');
      if (s.status !== 'skipped') b.push('<button type="button" class="btn ghost" data-act="skipVoice">' + esc(W.skip || 'Skip') + '</button>');
    }
    if (s.id === 'claude' && s.status === 'running') b.push('<button type="button" class="btn" data-act="start" data-step="claude">' + esc(W.wB) + '</button>');
    if (s.id === 'claude' && s.enabled) b.push('<button type="button" class="btn' + (st.next === 'claude' ? ' primary' : '') + '" data-act="start" data-step="claude">' + (s.status === 'failed' ? IC.redo + esc(W.again) : esc(W.aB)) + '</button>');
    if (s.id === 'ready' && s.status === 'done') b.push('<button type="button" class="btn primary" data-act="openPanel">' + esc(hi ? W.dOpen : 'Open Create Viral Reels') + '</button>');
    return b.length ? '<div class="row acts">' + b.join('') + '</div>' : '';
  }

  function stepCard(s, i, st) {
    var bd = BADGE[s.status] || BADGE.pending, det = s.detail, title = s.title.replace(' (optional)', ''), err = s.error;
    if (hi) {
      title = W.title[s.id]; bd = [bd[0], W.badge[s.status]];
      det = s.status === 'running' ? runText(s) : W.detail[s.id][s.status === 'done' ? 1 : 0];
      if (st.again && s.id === 'connect' && s.status !== 'running') det = W.agD;
      if (err) err = W.k[s.kind] || W.k.other;
    }
    var body = '<p>' + esc(det) + '</p>';
    if (s.size && s.status !== 'done' && !hi) body += '<p class="hint mt4">' + esc(s.size) + '</p>';
    if (s.status === 'running') {
      if (s.id === 'connect' && st.pairing && st.pairing.code) {
        body = '<p>' + esc(W.approveP || 'This Mac asks to connect. Make sure that the panel shows the same code, then approve it.') + '</p><div class="paircode" aria-label="Pairing code">' + esc(st.pairing.code) + '</div>';
      }
      body += '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + s.percent + '"><i data-w="' + s.percent + '"></i></div>';
    }
    if (err) body += '<div class="errline" role="alert">' + IC.alert + '<span>' + esc(err) + '</span></div>';
    return '<section class="card pairstep" data-st="' + s.status + '" data-step="' + s.id + '">' +
      '<div class="ch"><span class="num">' + (s.status === 'done' || s.status === 'skipped' ? IC.check : (i + 1)) + '</span><h3>' + esc(title) +
      (s.optional ? '<span class="gtag">' + esc(W.opt || 'Optional') + '</span>' : '') + '</h3>' +
      (s.status === 'running' ? '<span class="pct">' + s.percent + '%</span>' : '') +
      '<span class="sbadge" data-st="' + bd[0] + '">' + (s.status === 'running' ? '<span class="spin xs"></span>' : '') + bd[1] + '</span></div>' +
      '<div class="cb">' + body + actions(s, st) + '</div></section>';
  }

  // The line beside the percent: it names the step that is open now, so the text and the percent say the same.
  function progressText(st) {
    if (st.complete) return W.allDone || 'All steps are done';
    if (st.busy) return W.busy || 'You can use the Mac while this runs. If you quit the app, the step continues at the next start.';
    var open = st.steps.filter(function (s) { return s.id === st.next; })[0];
    return open ? (hi ? W.next + W.title[open.id] : 'Next step: ' + open.title) : '';
  }

  // ---------------------------------------------------------------- one screen at a time

  var mb = function (n) { return n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : Math.round(n / 1e6) + ' MB'; };
  function runText(s) {
    var r = s.run || {}, p = [];
    if (r.label) p.push(W.parts[r.label] || r.label);
    if (r.total > 0) p.push(W.of(mb(Math.min(r.done, r.total)), mb(r.total))); else if (r.left > 0) p.push(W.left(mb(r.left)));
    if (r.eta != null) p.push(W.eta(Math.round(r.eta / 60)));
    return p.join(' · ');
  }
  function bar(n) { return '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + n + '"><i data-w="' + n + '"></i></div>'; }
  function list(a) { return '<ul class="mc-li">' + a.map(function (x) { return '<li class="' + x[1] + '"><span class="o">' + (x[1] === 'd' ? IC.check : '') + '</span><span>' + esc(x[0]) + '</span></li>'; }).join('') + '</ul>'; }
  function big(ic, c) { return '<span class="mc-ic ' + (c || '') + '">' + IC[ic] + '</span>'; }
  function p(t, c) { return t ? '<p' + (c ? ' class="' + c + '"' : '') + '>' + esc(t) + '</p>' : ''; }
  function b(t, act, step, c) { return '<button type="button" class="btn ' + (c == null ? 'primary' : c) + '" data-act="' + act + '"' + (step ? ' data-step="' + step + '"' : '') + '>' + esc(t) + '</button>'; }
  function screen(name, ic, c, title, rest) { return '<div class="center"><section class="card mc-in" data-screen="' + name + '">' + big(ic, c) + '<h1>' + esc(title) + '</h1>' + rest + '</section></div>'; }

  // The one screen for this state, or '' for the page with all steps.
  function one(st) {
    var by = {}; st.steps.forEach(function (s) { by[s.id] = s; });
    var con = by.connect || {}, cl = by.claude, v = by.voice || {}, off = (st.mac || {}).state === 'offline', pct = st.downloadPercent || 0;
    if (st.update) return '';
    if (!st.linked && con.kind === 'link' && st.signedIn !== true && !st.busy) return screen('link', 'link', 'gy', W.linkH, p(W.linkP) + b(W.linkB, 'signin') + p(W.linkS, 'mu'));
    if (!st.linked && !(st.claudeOut && cl)) return '';
    if (cl && cl.status === 'running') {
      if ((cl.run || {}).label === 'Asking Claude one time') return screen('ask', 'chat', '', W.qH, '<span class="spin"></span>' + p(W.qP));
      return screen('browser', 'web', 'gy', W.wH, p(W.wP) + '<span class="spin"></span>' + b(W.wB, 'start', 'claude', '') + p(W.aS, 'mu'));
    }
    if (st.claudeOut || st.next === 'claude') {
      var out = st.claudeOut, bad = cl.error ? '<div class="errline" role="alert">' + IC.alert + '<span>' + esc(W.k[cl.kind] || W.badP || cl.error) + '</span></div>' : '';
      return screen('claude', 'chat', '', out ? W.outH : W.aH, (out ? '' : '<p class="okline" role="status">' + IC.check + '<span>' + esc(W.l1) + '</span></p>') + p(out ? W.outP : W.aP) + bad +
        b(cl.error ? W.again : W.aB, 'start', 'claude') + p(W.aS, 'mu') + p(W.aPhone, 'mu'));
    }
    if (st.complete) {
      if (off) return '';
      var no = v.status !== 'done', rows = [[W.l1, 'd'], [no ? W.dTools : W.dTools2, 'd'], [W.dClaude, 'd']];
      return screen('ready', 'check', 'k', W.dH, p(W.dP) + list(rows) + (no ? '<div class="mc-vo">' + p(W.dVoice) + b(W.dVoiceB, 'start', 'voice', '') + '</div>' : '') + p(W.keep + ' ' + W.sleep, 'mu') + b(W.dOpen, 'openPanel', '', 'ghost'));
    }
    var stop = st.steps.filter(function (s) { return s.id === st.next && s.status === 'failed'; })[0];
    if (stop) {
      var d = st.disk;
      if (stop.kind === 'disk' && d) return screen('disk', 'disk', 'gy', W.diskH(Math.max(1, Math.ceil(d.need - d.free))), p((stop.id === 'voice' ? W.diskV : W.diskP)(d.free, d.need)) + b(W.diskB, 'storage') +
        p(W.diskS, 'mu') + (stop.id === 'voice' ? b(W.diskSkip, 'skipVoice', '', 'ghost') : ''));
      if (stop.kind === 'net') return screen('net', 'net', 'gy', W.netH, bar(pct) + p(W.netP(pct)) + b(W.now, 'start', stop.id) + p(W.netS, 'mu'));
      if (stop.kind === 'stopped') return screen('stopped', 'down', 'gy', W.stopH, bar(pct) + p(W.stopP(pct)) + b(W.now, 'start', stop.id));
      return screen('bad', 'alert', 'gy', W.badH, bar(pct) + p(hi ? W.k.other : stop.error) + b(W.again, 'start', stop.id) + p(W.badS, 'mu'));
    }
    if (con.status !== 'done') return screen('connect', 'mac', 'gy', W.cH, list([[W.l0, 'n'], [W.l2, 'w'], [W.l3, 'w']]) + bar(con.percent || 0) + p(runText(con), 'mu') + p(W.cP));
    var run = st.steps.filter(function (s) { return s.status === 'running'; })[0] || {};
    return screen('tools', 'down', '', W.gH, list([[W.l1, 'd'], [W.l2 + ': ' + pct + '%', 'n'], [W.l3, 'w']]) + bar(pct) + p(runText(run) || W.total, 'mu mc-run') + p(W.gP) + p(W.keep + ' ' + W.total + '.', 'mu'));
  }

  function draw(st) {
    hi = st.lang === 'hi'; W = window.cvrWords[hi ? 'hi' : 'en']; document.documentElement.lang = hi ? 'hi' : 'en';
    var lb = document.getElementById('langbtn'), op = document.getElementById('openpanel'), h1 = one(st);
    lb.textContent = W.other; lb.setAttribute('data-step', hi ? 'en' : 'hi'); lb.lang = hi ? 'en' : 'hi';
    op.textContent = W.openPanel; op.hidden = st.linked && !st.complete;
    // The same screen again changes only when its content changes, so a button keeps the focus.
    if (h1) { if (root._h !== h1) { var f = document.activeElement && document.activeElement.getAttribute('data-act'); root._h = h1; root.innerHTML = h1; widths(); if (f) { var again = root.querySelector('[data-act="' + f + '"]'); if (again) again.focus(); } } return; }
    root._h = '';
    // the state of this Mac: the same words and the same order as the menu bar
    var mac = st.mac || {}, off = mac.state === 'offline', H = W.head;
    var head = st.again ? [W.agH, W.agP]
      : off ? H ? H.off : ['This Mac is offline', 'Your reels wait. Look at the internet of this Mac.']
      : st.existingAgent ? H ? H.conn : ['This Mac is connected', 'Your reels are made on this Mac.']
      : st.complete ? H ? H.ready : ['This Mac is ready', 'It makes your reels. You can go back to your phone.']
      : st.removed ? [W.rmH, W.rmP]
      : H ? H.first : ['Set up this Mac', 'Your reels are made on your own Mac. The app gets the tools and connects the Mac to your account.'];
    var h = '<div class="pagehead"><h1>' + esc(head[0]) + '</h1><p>' + esc(head[1]) + '</p></div>';
    // "Needs update": one message, one primary button, and "Later"
    if (st.update) h += '<section class="card pad updatecard" role="alert" data-step="update"><h3>' + esc(W.upH || 'An update for this Mac is ready') + '</h3>' +
      '<p>' + esc(W.upP || 'The app gets the new tools. The Mac stays connected. A reel in work starts again after the update.') + '</p>' +
      (st.updateError ? '<div class="errline" role="alert">' + IC.alert + '<span>' + esc((W.upBad || 'The update did not finish. ') + (hi ? W.k.other : st.updateError)) + '</span></div>' : '') +
      '<div class="row acts"><button type="button" class="btn primary" data-act="update">' + esc(W.upB || 'Update now') + '</button>' +
      '<button type="button" class="btn ghost" data-act="updateLater">' + esc(W.later || 'Later') + '</button></div></section>';
    if (st.again) { /* the title says it */ }
    else if (off) h += '<div class="errline macstate" role="alert">' + IC.alert + '<span>' + esc((W.offline || 'Offline') + (mac.second && !hi ? ' · ' + mac.second : '')) + '</span></div>';
    else if (mac.state === 'working' && !st.busy) h += '<div class="okline macstate" role="status">' + IC.check + '<span>' + esc(hi ? W.works : mac.title + (mac.second ? ' · ' + mac.second : '')) + '</span></div>';
    else if (st.existingAgent || st.complete) h += '<div class="okline" role="status">' + IC.check + '<span>' + esc(hi ? (st.existingAgent ? H.conn[0] : W.allDone) : st.existingAgent ? 'This Mac is connected' : 'Setup is complete') + '</span></div>';
    h += '<div class="card pad overall"><div class="top"><b>' + st.overallPercent + '%</b><span class="hint">' +
      esc(progressText(st)) +
      '</span></div><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + st.overallPercent + '"><i data-w="' + st.overallPercent + '"></i></div></div>';
    // Connect again: the card with the one button is the first card, so a small window shows the button.
    h += '<div class="steps">' + st.steps.filter(function (s) { return !(st.again && s.id === 'signin' && s.status === 'done'); }).map(function (s, i) { return stepCard(s, i, st); }).join('') + '</div>';
    if (st.complete || (st.existingAgent && !st.again)) h += '<p class="hint mt16">' + esc(W.keep + ' ' + W.sleep) + '</p>';
    h += '<p class="hint mt16">Create Viral Reels for Mac ' + esc(st.appVersion) + ' · ' + esc(st.server) + (st.email ? ' · ' + esc(st.email) : '') + '</p>';
    root.innerHTML = h;
    widths();
  }
  // The page allows no inline style (its Content-Security-Policy). The width of a bar is set here.
  function widths() {
    Array.prototype.forEach.call(root.querySelectorAll('[data-w]'), function (e) { e.style.width = e.getAttribute('data-w') + '%'; });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    var a = b.getAttribute('data-act'), k = b.getAttribute('data-step') || '';
    post(a === 'lang' ? { action: a, lang: k } : { action: a, step: k });
  });
  window.cvrSetup = { update: draw };
  post({ action: 'ready' });
})();
