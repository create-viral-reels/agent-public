(function () {
  'use strict';
  var q = new URLSearchParams(location.search);
  if (q.get('why')) document.getElementById('why').textContent = q.get('why').slice(0, 200);
  if (q.get('kind') === 'server') {
    document.getElementById('title').textContent = 'The server did not answer';
    document.getElementById('msg').textContent = 'Create Viral Reels has a problem now. Wait a minute, then try again.';
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (b) try { window.webkit.messageHandlers.cvr.postMessage({ action: b.getAttribute('data-act') }); } catch (err) { /* opened in a browser */ }
  });
  // When the Mac is online again, try one time without a click.
  window.addEventListener('online', function () { try { window.webkit.messageHandlers.cvr.postMessage({ action: 'retryLoad' }); } catch (err) { /* same */ } });
})();
