// What real devices say about the engine's documents: every view reports its runs as one kind of
// trace (api/engine/trace.ts), and agents read them back for the versions they made. A gate program
// may say what is wrong with a run; nothing is refused for it.
import * as z from 'zod';
import { contentAt, COMPILER, judge, sourceHash, TRACE } from '../engine';
import { config } from '../config';
import { MAIN, type Trace } from '../shared';
import { readDoc, versionAt } from './engine-store';
import { defineOp, OpError, type OpContext } from './registry';
import { tx } from './tx';

/** How long a run is kept, and the most that a day may bring. */
const KEPT_DAYS = 30;
const MOST_A_DAY = 5_000;

const id = z.string().max(63);
const at = z.string().max(80);
type Row = { doc: string; site: string; trace: Trace; at: string };

/** A gate at a version: its WASM and its own settings. */
async function gateOf(ctx: OpContext, name: string, version: string) {
	const doc = await readDoc(ctx, name);
	const { data, files } = contentAt(doc.graph, versionAt(doc, version));
	const { type, params } = data as { type?: string; params?: Record<string, { value: number }> };
	if (type !== 'gate') throw new OpError(400, `bad_input: ${name} is not a gate`);
	const [build] = await ctx.db.query<{ wasm_hash: string | null }>(
		'SELECT wasm_hash FROM engine_build WHERE source = $1 AND compiler = $2',
		[sourceHash(files), COMPILER]
	);
	const wasm = build?.wasm_hash && (await ctx.files.get(`blobs/${build.wasm_hash}`));
	if (!wasm) throw new OpError(400, `bad_input: compile ${name} first (engine.build)`);
	const settings = Object.entries(params ?? {}).map(([key, { value }]) => [key, value] as const);
	return { wasm, settings: Object.fromEntries(settings) };
}

export const engineRunOps = [
	defineOp({
		name: 'engine.report',
		kind: 'mutation',
		description:
			'How a run of a document went on this device, as a trace. The Playground, the Asset library and the Timeline viewer send it by themselves.',
		input: z.object({ id, trace: TRACE }),
		run: async (ctx, { id: doc, trace }) => {
			if (!trace.docs[doc]) throw new OpError(400, 'bad_input: the trace does not name it');
			await readDoc(ctx, doc);
			const [{ n }] = await ctx.db.query<{ n: number }>(
				"SELECT count(*)::int AS n FROM engine_run WHERE created_at > now() - interval '1 day'"
			);
			if (n >= MOST_A_DAY) return { kept: false };
			await tx(ctx, async (q) => {
				await q('DELETE FROM engine_run WHERE created_at < now() - $1::interval', [
					`${KEPT_DAYS} days`
				]);
				await q('INSERT INTO engine_run (doc_id, site, trace) VALUES ($1, $2, $3)', [
					doc,
					config.commit ?? 'local',
					JSON.stringify(trace)
				]);
			});
			return { kept: true };
		}
	}),
	defineOp({
		name: 'engine.runs',
		kind: 'query',
		description:
			"How runs went on real devices, newest first: frame times, late pictures, each program's time, GPU time, the slowest moments, errors, and pages the browser closed. `id` is any document that played, also a program or shader inside a film; `at` keeps to one branch or version of it, so you can compare yours with main. With `gate` (a program of type gate, such as frame-gate) each run says what that gate finds wrong; an empty list passes. No runs means nobody has opened it yet, not that it is fine.",
		input: z.object({
			id,
			at: at.optional().describe('A branch, a fixed name or a version; left out: all of them'),
			device: z.string().max(80).optional().describe('Such as iphone'),
			gate: id.optional(),
			gate_at: at.default(MAIN),
			limit: z.number().int().min(1).max(100).default(20)
		}),
		run: async (ctx, input) => {
			const doc = await readDoc(ctx, input.id);
			const version = input.at ? versionAt(doc, input.at) : null;
			const rows = await ctx.db.query<Row>(
				`SELECT doc_id AS doc, site, trace, created_at::text AS at FROM engine_run
				 WHERE trace->'docs'->>$1 IS NOT NULL
				   AND ($2::text IS NULL OR trace->'docs'->>$1 = $2)
				   AND ($3::text IS NULL OR trace->'device'->>'kind' = $3)
				 ORDER BY created_at DESC LIMIT $4`,
				[input.id, version, input.device ?? null, input.limit]
			);
			if (!input.gate) return rows;
			const { wasm, settings } = await gateOf(ctx, input.gate, input.gate_at);
			const found = await judge(
				wasm,
				settings,
				rows.map((r) => r.trace)
			);
			return rows.map((row, i) => ({ ...row, wrong: found[i] }));
		}
	})
];
