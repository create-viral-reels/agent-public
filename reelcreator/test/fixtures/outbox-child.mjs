// Enqueue outbox rows, then die with SIGKILL before anything is sent (outbox crash test).
import { Store } from '../../lib/db.mjs';

const [dbFile, jobId] = process.argv.slice(2);
const db = new Store(dbFile);
db.enqueue({ jobId, path: `/jobs/${jobId}/progress`, body: { stage: 'render', stageText: 'Rendering', pct: 10 }, kind: 'progress' });
db.enqueue({ jobId, path: `/jobs/${jobId}/progress`, body: { stage: 'render', stageText: 'Rendering', pct: 40 }, kind: 'progress' });
db.enqueue({ jobId, path: `/jobs/${jobId}/step`, body: { step: 'claude_result', data: { text: 'hi', model: 'm' } }, kind: 'step' });
db.enqueue({ jobId, path: `/jobs/${jobId}/progress`, body: { stage: 'render', stageText: 'Rendering', pct: 90 }, kind: 'progress' });
db.enqueue({ jobId, path: `/jobs/${jobId}/complete`, body: { result: { ok: 1 } }, kind: 'complete' });
process.stdout.write('queued\n');
process.kill(process.pid, 'SIGKILL');
