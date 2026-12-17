// claude_ask (contract §7): preset `ask` with the given prompt; the reply goes back through step claude_result.
import { claudeLoop } from './common.mjs';

export async function run(ctx) {
  const d = ctx.data || {};
  const spec = d.claude && typeof d.claude === 'object' ? d.claude : { model: d.model, prompt: d.prompt, system: d.system };
  ctx.progress('asking', 'Claude is writing', 10);
  await claudeLoop(ctx, spec, { preset: 'ask' });
}
