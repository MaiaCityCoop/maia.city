import { BASELINE_FOR } from './gate-columns';
// Preview the exact versions proposed on this intent, including their locked sources.
import * as z from 'zod';
import { changesOf, overlay } from './gate-changes';
import { plannedGates, RUNNABLE } from './gates';
import { unobserved } from './policy-plan';
import { intentKey, intentId } from './intent-edit';
import { defineOp, type OpContext } from './registry';

import { PREVIEW_COLUMNS } from '../gates';
export { PREVIEW_COLUMNS };

type Planned = {
	gate_id: string;
	name: string;
	def_hash: string;
	runner: string;
	spec: { path: string; name?: string };
	rule: string;
	source_hash: string;
};

/** The gates the intent's PR will measure, each at the version it will run. */
async function planOf(ctx: OpContext, id: string) {
	// New work starts from the verified tip, so it meets the checks verified there too.
	const intents = [...(await unobserved(ctx)), id];
	const active = (await plannedGates(ctx, intents)) as Planned[];
	return overlay(ctx, active, await changesOf(ctx, intents), RUNNABLE);
}

export const previewOps = [
	defineOp({
		name: 'gate.preview',
		kind: 'query',
		description:
			'Preview proposed gates with full definition and source hashes. Save this response for bun run gates:changed. Live derives the set again for every snapshot; only a signed release puts it in force.',
		input: z.object({ intent: intentKey }).strict(),
		run: async (ctx, input) => {
			const id = await intentId(ctx, input.intent);
			const [{ seq }] = await ctx.db.query<{ seq: string }>(
				'SELECT seq FROM intent WHERE id = $1',
				[id]
			);
			const gates = await planOf(ctx, id);
			const held = await ctx.db.query<{
				gate_id: string;
				tolerance: number;
				baseline: number | null;
				main: number | null;
			}>(
				`SELECT u.gate_id, d.tolerance,
				        ${BASELINE_FOR('selected')} AS baseline,
				        (SELECT v.value FROM verdict v
				          WHERE v.gate_id = u.gate_id AND v.def_hash = u.def_hash AND v.ref = 'refs/heads/main'
				          ORDER BY v.at DESC, v.xmin::text::bigint DESC LIMIT 1) AS main
				 FROM unnest($1::uuid[], $2::text[]) AS u(gate_id, def_hash)
				 JOIN gate_def d ON d.gate_id = u.gate_id AND d.def_hash = u.def_hash`,
				[gates.map((g) => g.gate_id), gates.map((g) => g.def_hash)]
			);
			const num = (v: number | string | null | undefined) => (v == null ? null : Number(v));
			const byId = new Map(held.map((h) => [h.gate_id, h]));
			return {
				intent: `I-${seq}`,
				columns: PREVIEW_COLUMNS,
				gates: gates.map((g) => {
					const h = byId.get(g.gate_id);
					return [
						g.name,
						g.runner,
						g.spec.path,
						g.spec.name ?? null,
						g.rule,
						Number(h?.tolerance ?? 0),
						num(h?.baseline),
						num(h?.main),
						g.def_hash,
						g.source_hash
					];
				})
			};
		}
	})
];
