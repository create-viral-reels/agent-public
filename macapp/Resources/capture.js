/* Layout facts of a page, for the comparison of the app with a browser (rule R18).
   The same file runs in the app (WKWebView) and in headless Chromium: cvrCollect(selectors) gives a JSON text. */
window.cvrCollect = function (selectors) {
  'use strict';
  var PROPS = ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'color', 'backgroundColor', 'borderTopColor',
    'borderTopWidth', 'borderTopLeftRadius', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'height', 'display',
    'boxShadow', 'textTransform'];
  var r2 = function (n) { return Math.round(n * 100) / 100; };
  var de = document.documentElement;
  return JSON.stringify({
    url: location.href, title: document.title,
    viewport: { width: window.innerWidth, height: window.innerHeight },
    devicePixelRatio: window.devicePixelRatio,
    scroll: { x: window.scrollX, y: window.scrollY },
    document: { width: de.scrollWidth, height: de.scrollHeight },
    userAgent: navigator.userAgent,
    elements: (selectors || []).map(function (sel) {
      var all;
      try { all = document.querySelectorAll(sel); } catch (e) { return { selector: sel, count: 0, box: null, style: null, error: 'bad selector' }; }
      if (!all.length) return { selector: sel, count: 0, box: null, style: null };
      var b = all[0].getBoundingClientRect(), cs = getComputedStyle(all[0]), st = {};
      PROPS.forEach(function (p) { st[p] = String(cs[p]); });
      return { selector: sel, count: all.length, box: { x: r2(b.x), y: r2(b.y), width: r2(b.width), height: r2(b.height) }, style: st };
    })
  });
};
