// Claude stream-json events → readable live-log lines (contract §4.4 "Live logs", §7.1).
// Every preset runs with `--output-format stream-json --verbose`; each stdout line is one JSON event:
//   {type:"system", subtype:"init"|"status"|"permission_denied"|"thinking_tokens"|…}
//   {type:"assistant", message:{content:[{type:"text"|"tool_use"|"thinking", …}]}}
//   {type:"user", message:{content:[{type:"tool_result", tool_use_id, is_error?, content}]}}
//   {type:"stream_event", event:{…}}            (only with --include-partial-messages; ignored here)
//   {type:"rate_limit_event", …}                (ignored unless the limit is not "allowed")
//   {type:"result", subtype:"success"|"error_…", is_error, result, duration_ms, num_turns, total_cost_usd, …}
// Lines are {kind, text} with kind in stage|info|claude|tool|result|warn|error; the caller masks, caps and sends.
import path from 'node:path';

export const LOG_KINDS = ['stage', 'info', 'claude', 'tool', 'result', 'warn', 'error'];
export const MAX_LINE = 2000;

const one = (s, n = 300) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};

/** Short, readable form of one tool call: "Read frames/12.jpg", "WebSearch: …", "WebFetch: https://…". */
export function describeTool(name, input, { jobDir } = {}) {
  const inp = input && typeof input === 'object' ? input : {};
  const rel = (p) => {
    const s = String(p || '');
    if (jobDir && s.startsWith(jobDir + path.sep)) return s.slice(jobDir.length + 1);
    return s;
  };
  switch (name) {
    case 'Read': return `Read ${rel(inp.file_path || inp.path)}`;
    case 'WebSearch': return `WebSearch: ${one(inp.query, 300)}`;
    case 'WebFetch': return `WebFetch: ${one(inp.url, 500)}`;
    case 'Skill': return `Skill: ${one(inp.skill || inp.command || inp.name || '', 120)}`;
    case 'Glob': case 'Grep': return `${name}: ${one(inp.pattern, 200)}`;
    default: {
      let arg = '';
      try { arg = JSON.stringify(inp); } catch { arg = ''; }
      return arg && arg !== '{}' ? `${name} ${one(arg, 200)}` : String(name || 'tool');
    }
  }
}

function toolResultText(c) {
  if (typeof c.content === 'string') return c.content;
  if (Array.isArray(c.content)) {
    return c.content.map((x) => (x && x.type === 'text' ? x.text : x && x.type === 'image' ? '[image]' : '')).join(' ');
  }
  return '';
}

/** Stateful converter: `feed(event)` returns the lines it produced (possibly none). */
export class ClaudeLog {
  constructor({ jobDir } = {}) {
    this.jobDir = jobDir ? path.resolve(jobDir) : null;
    this.tools = new Map();      // tool_use_id -> name
    this.reads = 0;
    this.thinking = false;
  }

  feed(ev) {
    if (!ev || typeof ev !== 'object') return [];
    const out = [];
    const add = (kind, text) => { const t = String(text ?? '').trim(); if (t) out.push({ kind, text: t.slice(0, MAX_LINE) }); };
    const content = ev.message && Array.isArray(ev.message.content) ? ev.message.content : [];
    switch (ev.type) {
      case 'system':
        if (ev.subtype === 'init') add('info', `Claude started${ev.model ? ` (${ev.model})` : ''}`);
        else if (ev.subtype === 'permission_denied') add('warn', `Blocked: ${one(ev.message || ev.tool_name, 300)}`);
        else if (ev.subtype === 'thinking_tokens' && !this.thinking) { this.thinking = true; add('info', 'Claude is thinking…'); }
        break;
      case 'assistant':
        for (const c of content) {
          if (!c || typeof c !== 'object') continue;
          if (c.type === 'text') { this.thinking = false; add('claude', c.text); }
          else if (c.type === 'tool_use') {
            this.thinking = false;
            this.tools.set(c.id, c.name);
            add('tool', describeTool(c.name, c.input, { jobDir: this.jobDir }));
          }
        }
        break;
      case 'user':
        for (const c of content) {
          if (!c || c.type !== 'tool_result') continue;
          const name = this.tools.get(c.tool_use_id) || 'Tool';
          if (c.is_error) add('warn', `${name} failed: ${one(toolResultText(c), 300)}`);
        }
        break;
      case 'rate_limit_event': {
        const info = ev.rate_limit_info || {};
        const win = info.rateLimitType ? ` (${one(info.rateLimitType, 40)})` : '';
        if (info.status === 'allowed_warning') add('info', `Claude plan usage is close to its limit${win}`);
        else if (info.status && info.status !== 'allowed') add('warn', `Claude plan limit: ${one(info.status, 40)}${win}`);
        break;
      }
      case 'result': {
        const secs = Number.isFinite(+ev.duration_ms) ? ` in ${(ev.duration_ms / 1000).toFixed(1)} s` : '';
        const turns = Number.isFinite(+ev.num_turns) ? `, ${ev.num_turns} turn${ev.num_turns === 1 ? '' : 's'}` : '';
        if (ev.is_error || (ev.subtype && ev.subtype !== 'success')) {
          add('error', `Claude stopped (${one(ev.subtype || 'error', 40)})${secs}${ev.result ? `: ${one(ev.result, 300)}` : ''}`);
        } else {
          add('result', `Claude finished${secs}${turns}`);
        }
        break;
      }
      default:
        break;
    }
    return out;
  }
}

/** Convert a whole stream-json transcript (string or lines) — used by tests and tools. */
export function convertTranscript(text, opts) {
  const conv = new ClaudeLog(opts);
  const lines = [];
  for (const raw of String(text).split('\n')) {
    const s = raw.trim();
    if (!s.startsWith('{')) continue;
    let ev; try { ev = JSON.parse(s); } catch { continue; }
    lines.push(...conv.feed(ev));
  }
  return lines;
}
