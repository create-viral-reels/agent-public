// research (contract §7). Two modes:
// - web (no competitor data): preset `research` (WebSearch/WebFetch, Instagram denied), stream-json traced for the
//   stages searching / reading / planning.
// - scan (`data.scan`, the plan comes from the competitor scan only): Claude runs tool-less (preset `repair`,
//   `--tools ''` plus `--disallowedTools WebSearch WebFetch`); stages "Reading competitor data" then "Planning your
//   project", never "Searching the web". A scan job is never given the web preset, whatever the spec says.
// Returns {text, model, trace?}. The API parses; on a bad reply it sends a `repair` spec once.
import { claudeLoop } from './common.mjs';
import { JobError } from '../claude.mjs';

export const SCAN_STAGES = [['reading', 'Reading competitor data', 15], ['planning', 'Planning your project', 30]];

export function isScan(data, spec) {
  return data.scan === true || !spec || spec.preset !== 'research';
}

export async function run(ctx) {
  const d = ctx.data || {};
  let spec = d.claude && typeof d.claude === 'object' ? d.claude : null;
  if (!spec) throw new JobError('invalid_request', 'The research job has no Claude spec.');
  if (isScan(d, spec)) {
    if (spec.preset === 'research') spec = { ...spec, preset: 'repair' };   // scan mode: never the web preset
    for (const st of SCAN_STAGES) ctx.progress(...st);
    await claudeLoop(ctx, spec, {
      preset: 'repair',
      noWeb: true,
      onRetry: () => ctx.progress('planning', 'Tidying up the plan', 93),
    });
    return;
  }
  ctx.progress('searching', 'Searching the web', 5);
  await claudeLoop(ctx, spec, {
    preset: 'research',
    onProgress: (stage, text, pct) => ctx.progress(stage, text, pct),
    onRetry: () => ctx.progress('planning', 'Tidying up the plan', 93),
  });
}
