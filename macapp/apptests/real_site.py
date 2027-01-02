#!/usr/bin/env python3
"""The real server code for test_real.py: saas/tools/ux_campaign_server.py of the SaaS checkout (CVR_SAAS_DIR), and the install
files of a folder (CVR_INSTALL_DIR). CVR_REVIEW=1: the page Review gets four finished reels (clips of the catalog)."""
import asyncio, json, os, re, sys
from pathlib import Path

sys.dont_write_bytecode = True
SAAS = Path(os.environ['CVR_SAAS_DIR']); INSTALL = Path(os.environ['CVR_INSTALL_DIR'])
sys.path.insert(0, str(SAAS / 'saas' / 'tools'))
import ux_campaign_server as U

CLIPS = ['swiss-grid', 'paisa-ledger', 'rupee-cards', 'still-water']
uid = lambda n: '00000000-0000-4000-8000-%012d' % n


class Site(U.Site):
    slow = 0

    async def __call__(self, scope, receive, send):
        p = scope.get('path') or ''
        if scope['type'] == 'http' and (p.startswith('/install/') or p == '/install-app.sh'):
            f = INSTALL / Path(p).name
            if not f.is_file(): return await U.answer(send, 404, b'not found', 'text/plain')
            return await U.answer(send, 200, f.read_bytes(), 'application/json' if f.suffix == '.json' else 'application/octet-stream', cache_control='no-cache')
        if os.environ.get('CVR_REVIEW') and scope['type'] == 'http':
            m = re.match(r'/api/render/files/0{8}-0000-4000-8000-0*(\d+)/(preview\.mp4|cover\.jpg)$', p)
            if m:
                video = m.group(2) == 'preview.mp4'
                d = (SAAS / 'catalog' / ('vid' if video else 'img') / (CLIPS[int(m.group(1)) % 4] + ('.mp4' if video else '.jpg'))).read_bytes()
                r = re.match(rb'bytes=(\d+)-(\d*)', dict(scope['headers']).get(b'range', b''))
                if not r: return await U.answer(send, 200, d, 'video/mp4' if video else 'image/jpeg', accept_ranges='bytes')
                a = int(r.group(1)); b = min(int(r.group(2) or len(d) - 1), len(d) - 1)
                return await U.answer(send, 206, d[a:b + 1], 'video/mp4', accept_ranges='bytes', content_range=f'bytes {a}-{b}/{len(d)}')
            if p == '/api/review' and scope['method'] == 'GET':
                pid = os.environ.get('CVR_PID_FILE') and Path(os.environ['CVR_PID_FILE']).read_text()
                items = [{'ref': f'i{n}', 'projectId': pid, 'projectName': 'Ghar Science', 'platform': 'instagram', 'kind': 'single', 'campaignId': None, 'campaignName': None, 'jobId': uid(n),
                          'title': 'Why does a fan hum but not turn?', 'caption': 'Save this reel.', 'video': f'/api/render/files/{uid(n)}/preview.mp4', 'poster': f'/api/render/files/{uid(n)}/cover.jpg',
                          'seconds': 6, 'at': '2026-12-28T10:00:00Z', 'version': 1, 'asked': None, 'note': None} for n in range(1, 5)]
                return await U.answer(send, 200, {'items': items, 'next': None, 'total': 4, 'notes': [], 'voice': 'ok'})
        return await super().__call__(scope, receive, send)


U.Site = Site
code = asyncio.run(U.main())
sys.stdout.flush()
os._exit(code)
