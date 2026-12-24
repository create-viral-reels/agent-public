"""The rules of the panel's app.css that the local pages of the app use word for word (rule R4)."""
import os, re

SHARED = ['*', 'h1,h2,h3', 'svg.i', '.appbar', '.logo', '.logo b', '.logo b svg',
          '.btn', '.btn:hover', '.btn.primary', '.btn.primary:hover', '.btn.ghost', '.btn.ghost:hover', '.btn.sm',
          '.btn:disabled,.btn:disabled:hover', '.btn.primary:disabled,.btn.primary:disabled:hover', '.btn .i',
          '.hint', '.card', '.card.pad', '.card h3', '.card .ch', '.card .cb', '.bar', '.bar i', '.spin', '@keyframes spin',
          '.okline', '.errline', '.sbadge', '.sbadge::before', '.sbadge[data-st="ok"]', '.sbadge[data-st="down"]',
          '.sbadge[data-st="run"]', '.sbadge[data-st="run"]::before', '.pairstep .ch .num', '.gtag']
SKIP_TOKENS = {'--sans'}       # the app lists fewer fallback fonts (it runs only on macOS). The first font is the same.


def panel_css():
    here = os.path.dirname(os.path.abspath(__file__))
    for p in [os.environ.get('CVR_PANEL_CSS'), os.path.join(here, '..', '..', '..', 'saas', 'app.css'), os.path.join(here, '..', '..', 'saas', 'app.css')]:
        if p and os.path.exists(p): return os.path.abspath(p)
    raise SystemExit('the app.css of the panel was not found: set CVR_PANEL_CSS=/path/to/saas/app.css')


def rule(css, selector):
    """The text between { and } of the first rule with exactly this selector at the start of a line."""
    m = re.search(r'^' + re.escape(selector) + r'\{(.*)\}\s*$', css, re.M)
    return m.group(1) if m else None


def tokens(block):
    return {m.group(1): m.group(2).strip() for m in re.finditer(r'(--[\w-]+)\s*:\s*([^;]+);', block)}


def light_tokens(css): return tokens(re.search(r'^:root\{(.*?)^\}', css, re.M | re.S).group(1))


def dark_tokens(css):
    m = re.search(r'^:root\[data-theme="dark"\]\{(.*?)^\}', css, re.M | re.S) or re.search(r'prefers-color-scheme: dark\)\{:root\{(.*?)^\}\}', css, re.M | re.S)
    return tokens(m.group(1))
