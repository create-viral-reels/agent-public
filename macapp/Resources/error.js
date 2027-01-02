(function () {
  'use strict';
  var q = new URLSearchParams(location.search);
  // `why` (the text of macOS) stays in the address for a look by hand. The page says it in simple words.
  var W = window.cvrWords[q.get('lang') === 'hi' ? 'hi' : 'en'], srv = q.get('kind') === 'server';
  document.documentElement.lang = q.get('lang') === 'hi' ? 'hi' : 'en';
  [['title', srv ? W.srvH : W.noLoadH], ['msg', srv ? W.srvP : W.noLoadP], ['again', W.again], ['setup', W.setupB], ['more', W.noLoadS]]
    .forEach(function (x) { document.getElementById(x[0]).textContent = x[1]; });
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (b) try { window.webkit.messageHandlers.cvr.postMessage({ action: b.getAttribute('data-act') }); } catch (err) { /* opened in a browser */ }
  });
  // When the Mac is online again, try one time without a click.
  window.addEventListener('online', function () { try { window.webkit.messageHandlers.cvr.postMessage({ action: 'retryLoad' }); } catch (err) { /* same */ } });
})();
