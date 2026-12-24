/* The setup page. It only draws the state that native code sends, and sends the clicks back. */
(function () {
  'use strict';
  var root = document.getElementById('root');
  var post = function (m) { try { window.webkit.messageHandlers.cvr.postMessage(m); } catch (e) { /* opened in a browser */ } };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var IC = {
    check: '<svg class="i" viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>',
    alert: '<svg class="i" viewBox="0 0 24 24"><path d="M12 8v5M12 16.5v.5"/><circle cx="12" cy="12" r="9"/></svg>',
    redo: '<svg class="i" viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>'
  };
  var BADGE = { pending: ['', 'Not started'], running: ['run', 'In progress'], done: ['ok', 'Done'], failed: ['down', 'Stopped'], skipped: ['', 'Skipped'] };

  function actions(s, st) {
    var b = [];
    if (s.id === 'signin' && s.status !== 'done') b.push('<button type="button" class="btn primary" data-act="signin">Sign in</button>');
    if (s.id === 'tools' && s.enabled) b.push('<button type="button" class="btn primary" data-act="start" data-step="tools">' + (s.status === 'failed' ? IC.redo + 'Try again' : s.interrupted ? 'Continue' : 'Download') + '</button>');
    if (s.id === 'connect') {
      if (s.status === 'running' && st.pairing && st.pairing.code) b.push('<button type="button" class="btn primary" data-act="approve"' + (st.pairing.url ? '' : ' disabled') + '>Approve in the panel</button>');
      else if (s.enabled) b.push('<button type="button" class="btn primary" data-act="start" data-step="connect">' + (s.status === 'failed' ? IC.redo + 'Try again' : 'Connect this Mac') + '</button>');
    }
    if (s.id === 'voice' && s.enabled) {
      b.push('<button type="button" class="btn' + (st.next === 'voice' ? ' primary' : '') + '" data-act="start" data-step="voice">' + (s.status === 'failed' ? IC.redo + 'Try again' : s.status === 'skipped' ? 'Add the free voice' : 'Add the free voice') + '</button>');
      if (s.status !== 'skipped') b.push('<button type="button" class="btn ghost" data-act="skipVoice">Skip</button>');
    }
    if (s.id === 'ready' && s.status === 'done') b.push('<button type="button" class="btn primary" data-act="openPanel">Open Create Viral Reels</button>');
    return b.length ? '<div class="row acts">' + b.join('') + '</div>' : '';
  }

  function stepCard(s, i, st) {
    var bd = BADGE[s.status] || BADGE.pending;
    var body = '<p>' + esc(s.detail) + '</p>';
    if (s.size && s.status !== 'done') body += '<p class="hint mt4">' + esc(s.size) + '</p>';
    if (s.status === 'running') {
      if (s.id === 'connect' && st.pairing && st.pairing.code) {
        body = '<p>This Mac asks to connect. Make sure that the panel shows the same code, then approve it.</p><div class="paircode" aria-label="Pairing code">' + esc(st.pairing.code) + '</div>';
      }
      body += '<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + s.percent + '"><i data-w="' + s.percent + '"></i></div>';
    }
    if (s.error) body += '<div class="errline" role="alert">' + IC.alert + '<span>' + esc(s.error) + '</span></div>';
    return '<section class="card pairstep" data-st="' + s.status + '" data-step="' + s.id + '">' +
      '<div class="ch"><span class="num">' + (s.status === 'done' || s.status === 'skipped' ? IC.check : (i + 1)) + '</span><h3>' + esc(s.title.replace(' (optional)', '')) +
      (s.optional ? '<span class="gtag">Optional</span>' : '') + '</h3>' +
      (s.status === 'running' ? '<span class="pct">' + s.percent + '%</span>' : '') +
      '<span class="sbadge" data-st="' + bd[0] + '">' + (s.status === 'running' ? '<span class="spin xs"></span>' : '') + bd[1] + '</span></div>' +
      '<div class="cb">' + body + actions(s, st) + '</div></section>';
  }

  // The line beside the percent: it names the step that is open now, so the text and the percent say the same.
  function progressText(st) {
    if (st.complete) return 'All steps are done';
    if (st.busy) return 'You can use the Mac while this runs. If you quit the app, the step continues at the next start.';
    var open = st.steps.filter(function (s) { return s.id === st.next; })[0];
    return open ? 'Next step: ' + open.title : 'Step by step';
  }

  function draw(st) {
    // the state of this Mac: the same words and the same order as the menu bar
    var mac = st.mac || {}, off = mac.state === 'offline';
    var head = off ? ['This Mac is offline', 'The agent on this Mac does not run, or it cannot reach the server. Check your internet connection.']
      : st.existingAgent
      ? ['This Mac is connected', 'The agent was already on this Mac. The app did not change it.']
      : st.complete ? ['This Mac is ready', 'It renders your reels and runs Claude with your own account.']
      : ['Set up this Mac', 'Reels render on your own Mac. The app gets the tools and connects the Mac to your account. You do not need Terminal.'];
    var h = '<div class="pagehead"><h1>' + esc(head[0]) + '</h1><p>' + esc(head[1]) + '</p></div>';
    // "Needs update": one message, one primary button, and "Later"
    if (st.update) h += '<section class="card pad updatecard" role="alert" data-step="update"><h3>An update for this Mac is ready</h3>' +
      '<p>The app gets the new agent and reel engine from the server. The Mac stays connected. A reel that renders now starts again after the update.</p>' +
      (st.updateError ? '<div class="errline" role="alert">' + IC.alert + '<span>The update did not finish. ' + esc(st.updateError) + '</span></div>' : '') +
      '<div class="row acts"><button type="button" class="btn primary" data-act="update">Update now</button>' +
      '<button type="button" class="btn ghost" data-act="updateLater">Later</button></div></section>';
    if (off) h += '<div class="errline macstate" role="alert">' + IC.alert + '<span>Offline' + (mac.second ? ' · ' + esc(mac.second) : '') + '</span></div>';
    else if (mac.state === 'working' && !st.busy) h += '<div class="okline macstate" role="status">' + IC.check + '<span>' + esc(mac.title) + (mac.second ? ' · ' + esc(mac.second) : '') + '</span></div>';
    else if (st.existingAgent || st.complete) h += '<div class="okline" role="status">' + IC.check + '<span>' + esc(st.existingAgent ? 'This Mac is connected' : 'Setup is complete') + '</span></div>';
    h += '<div class="card pad overall"><div class="top"><b>' + st.overallPercent + '%</b><span class="hint">' +
      esc(progressText(st)) +
      '</span></div><div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + st.overallPercent + '"><i data-w="' + st.overallPercent + '"></i></div></div>';
    h += '<div class="steps">' + st.steps.map(function (s, i) { return stepCard(s, i, st); }).join('') + '</div>';
    h += '<p class="hint mt16">Create Viral Reels for Mac ' + esc(st.appVersion) + ' · ' + esc(st.server) + (st.email ? ' · ' + esc(st.email) : '') + '</p>';
    root.innerHTML = h;
    // The page allows no inline style (its Content-Security-Policy). The width of a bar is set here.
    Array.prototype.forEach.call(root.querySelectorAll('[data-w]'), function (e) { e.style.width = e.getAttribute('data-w') + '%'; });
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    post({ action: b.getAttribute('data-act'), step: b.getAttribute('data-step') || '' });
  });
  window.cvrSetup = { update: draw };
  post({ action: 'ready' });
})();
