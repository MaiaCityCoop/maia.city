// Preview the exact versions proposed on this intent, including their locked sources.
import * as z from 'zod';
import { changesOf, overlay } from './gate-changes';
import { plannedGates, RUNNABLE } from './gates';
import { intentId, intentKey } from './intents';
import { defineOp, OpError, one, type OpContext } from './registry';

/** The row's columns; scripts/gates-changed.ts reads rows by these names. */
export const PREVIEW_COLUMNS = [
	'name',
	'runner',
	'path',
	'test',
	'rule',
	'tolerance',
	'baseline',
	'main',
	'def',
	'source'
] as const;

/** A hash prefix long enough to tell versions apart, short enough to keep the rows small. */
const SHORT = 12;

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
	const active = (await plannedGates(ctx, id)) as Planned[];
	return overlay(ctx, active, await changesOf(ctx, id), RUNNABLE);
}

async function sourceOf(ctx: OpContext, hash: string) {
	await one(ctx.db.query('SELECT 1 FROM gate_def WHERE source_hash = $1', [hash]));
	const bytes = await ctx.files.get(`blobs/${hash}`);
	if (!bytes) throw new OpError(404, 'not_found');
	return Buffer.from(bytes).toString('base64');
}

/** I-300: the planned sources of the named gates, as the judge stores them. */
async function sourcesOf(ctx: OpContext, gates: Planned[], names: string[]) {
	const byName = new Map(gates.map((g) => [g.name.toUpperCase(), g]));
	const out: Record<string, { path: string; base64: string }> = {};
	for (const name of names) {
		const g = byName.get(name.toUpperCase());
		if (!g) throw new OpError(400, `not_planned: ${name}`);
		out[g.name] = { path: g.spec.path, base64: await sourceOf(ctx, g.source_hash) };
	}
	return out;
}

export const previewOps = [
	defineOp({
		name: 'gate.preview',
		kind: 'query',
		description:
			"Preview global and delivered gates plus this intent's requirements and pending versions. Each row follows columns. The def and source fields are 12-character hash prefixes. Main history is informational. Request sources by gate name for the locked bytes. Run bun run gates:changed with the saved answers for local verification. Only the complete immutable Live policy authorizes delivery.",
		input: z.object({
			intent: intentKey,
			sources: z
				.array(z.string().regex(/^G-\d+$/i))
				.min(1)
				.max(300)
				.optional()
		}),
		run: async (ctx, input) => {
			const id = await intentId(ctx, input.intent);
			const [{ seq }] = await ctx.db.query<{ seq: string }>(
				'SELECT seq FROM intent WHERE id = $1',
				[id]
			);
			const gates = await planOf(ctx, id);
			if (input.sources)
				return { intent: `I-${seq}`, sources: await sourcesOf(ctx, gates, input.sources) };
			const held = await ctx.db.query<{
				gate_id: string;
				tolerance: number;
				baseline: number | null;
				main: number | null;
			}>(
				`SELECT u.gate_id, d.tolerance,
				        (SELECT b.value FROM baseline b WHERE b.gate_id = u.gate_id
				          ORDER BY b.at DESC LIMIT 1) AS baseline,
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
						g.def_hash.slice(0, SHORT),
						g.source_hash.slice(0, SHORT)
					];
				})
			};
		}
	})
];
