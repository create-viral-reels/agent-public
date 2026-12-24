#!/usr/bin/env python3
"""Rule R4: the setup and offline pages use the colors, fonts and buttons of the panel.

1. The design tokens of Resources/ui.css are equal to the tokens of the panel's app.css (light and dark).
2. The component rules that the pages use are word for word the rules of app.css.
3. The pages, drawn by the app itself (--capture), have the computed colors, fonts and sizes that app.css gives.
"""
import json, os, re, subprocess, sys, tempfile
from harness import *
from panel_rules import *

app_css = open(panel_css()).read(); ui_css = open(os.path.join(MACAPP, 'Resources', 'ui.css')).read()
lt, ld, ut, ud = light_tokens(app_css), dark_tokens(app_css), light_tokens(ui_css), dark_tokens(ui_css)
bad = [k for k in ut if k not in SKIP_TOKENS and lt.get(k) != ut[k]]
check('R4', f'the {len(ut) - 1} light tokens are the tokens of the panel', not bad and len(ut) > 40, str(bad))
bad = [k for k in ud if ld.get(k) != ud[k]]
check('R4', f'the {len(ud)} dark tokens are the tokens of the panel', not bad and len(ud) > 25, str(bad))
check('R4', 'the first font is the font of the panel (Lato)', ut['--sans'].split(',')[0] == lt['--sans'].split(',')[0] == '"Lato"')
bad = [s for s in SHARED if rule(ui_css, s) is None or rule(ui_css, s) != rule(app_css, s)]
check('R4', f'{len(SHARED)} component rules (buttons, cards, bars, badges) are word for word the rules of the panel', not bad, str(bad))
fonts = os.path.join(MACAPP, 'Resources', 'fonts'); pf = os.path.join(os.path.dirname(panel_css()), 'fonts')
same = all(open(os.path.join(fonts, f), 'rb').read() == open(os.path.join(pf, f), 'rb').read() for f in ['lato-latin-400.woff2', 'lato-latin-700.woff2', 'lato-latin-900.woff2'])
check('R4', 'the font files are the font files of the panel', same)


def rgb(hexv):
    h = hexv.lstrip('#'); return 'rgb(%d, %d, %d)' % tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


out = tempfile.mkdtemp(prefix='cvr-design-')
sels = ['body', '.btn.primary', '.btn.ghost', '.card', '.logo', '.logo b', '.appbar', '.bar', '.bar i', '.hint', 'h1', '.sbadge', '.pairstep .ch .num', '.card h3', '.errline', '.okline', '.paircode']
pages = [{'name': n.replace(':', '-'), 'native': n} for n in ['setup:new', 'setup:pairing', 'setup:failed', 'setup:connected', 'error:net']]
for theme, tok in (('light', lt), ('dark', {**lt, **ld})):
    spec = os.path.join(out, theme + '.json'); dest = os.path.join(out, theme)
    json.dump({'out': dest, 'width': 1100, 'height': 800, 'theme': theme, 'selectors': sels, 'pages': pages}, open(spec, 'w'))
    r = subprocess.run([APP_BIN, '--capture', spec], capture_output=True, text=True, timeout=90)
    check('R4', f'{theme}: the app draws its pages (capture)', r.returncode == 0, r.stderr[-300:])
    if r.returncode != 0: continue
    def el(page, sel):
        d = json.load(open(os.path.join(dest, page + '.json')))
        return next(e for e in d['elements'] if e['selector'] == sel)
    def st(page, sel): return el(page, sel)['style']
    exp = [
        ('setup-new', 'body', 'backgroundColor', rgb(tok['--bg'])), ('setup-new', 'body', 'color', rgb(tok['--ink'])), ('setup-new', 'body', 'fontSize', '14px'),
        ('setup-new', '.btn.primary', 'backgroundColor', rgb(tok['--pri'])), ('setup-new', '.btn.primary', 'color', 'rgb(255, 255, 255)'),
        ('setup-new', '.btn.primary', 'borderTopLeftRadius', tok['--r']), ('setup-new', '.btn.primary', 'height', '34px'), ('setup-new', '.btn.primary', 'fontWeight', '700'),
        ('setup-new', '.btn.primary', 'fontSize', '14px'), ('setup-new', '.btn.primary', 'paddingLeft', '14px'),
        ('setup-new', '.card', 'backgroundColor', rgb(tok['--card'])), ('setup-new', '.card', 'borderTopLeftRadius', tok['--r-lg']), ('setup-new', '.card', 'borderTopColor', rgb(tok['--line-2'])),
        ('setup-new', '.appbar', 'height', '52px'), ('setup-new', '.appbar', 'backgroundColor', rgb(tok['--bar'])),
        ('setup-new', '.logo', 'fontWeight', '900'), ('setup-new', '.logo', 'fontSize', '15px'), ('setup-new', '.logo b', 'backgroundColor', rgb(tok['--brand'])),
        ('setup-new', '.hint', 'color', rgb(tok['--mute'])), ('setup-new', '.hint', 'fontSize', '12px'),
        ('setup-new', '.card h3', 'fontSize', '16px'), ('setup-new', '.card h3', 'fontWeight', '700'),
        ('setup-new', '.bar', 'height', '8px'), ('setup-pairing', '.bar i', 'backgroundColor', rgb(tok['--pri'])),
        ('setup-pairing', '.pairstep .ch .num', 'backgroundColor', rgb(tok['--ok'])),
        ('setup-failed', '.errline', 'color', rgb(tok['--danger-ink'])), ('setup-failed', '.errline', 'fontWeight', '700'),
        ('setup-connected', '.okline', 'backgroundColor', rgb(tok['--ok-soft'])), ('setup-connected', '.okline', 'color', rgb(tok['--ok-ink'])),
        ('error-net', '.btn.primary', 'backgroundColor', rgb(tok['--pri'])), ('error-net', '.btn.ghost', 'color', rgb(tok['--ink-2'])), ('error-net', 'body', 'backgroundColor', rgb(tok['--bg'])),
    ]
    bad = [(p, s, k, (st(p, s) or {}).get(k), v) for p, s, k, v in exp if (st(p, s) or {}).get(k, '').lower() != v.lower()]
    check('R4', f'{theme}: {len(exp)} computed colors, sizes and weights are the values of app.css', not bad, str(bad[:4]))
    fam = {st(p['name'], s)['fontFamily'].split(',')[0].strip('" ') for p in pages for s in ('body', '.btn.primary', '.logo')}
    check('R4', f'{theme}: text and buttons use the font Lato', fam == {'Lato'}, str(fam))
    one = el('setup-failed', '.btn.primary')
    check('R8', f'{theme}: the failed page has one primary button', one['count'] == 1)
    for p in pages:
        f = os.path.join(dest, p['name'] + '.png')
        ok = os.path.exists(f) and os.path.getsize(f) > 8000
        if not ok: check('R4', f'{theme}: picture of {p["name"]}', False)
keep = os.environ.get('CVR_KEEP_CAPTURE')
if keep:
    import shutil; shutil.rmtree(keep, ignore_errors=True); shutil.copytree(out, keep)
import shutil; shutil.rmtree(out, ignore_errors=True)
finish()
