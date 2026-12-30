// What fal itself remembers of our requests, written into our own ledger with all its files, so
// that a take can be understood and made again after fal has forgotten it.
import { type Fal, type Past, Refused } from '../fal';
import { keepOld } from './fal-files';
import { fromRun } from './recipes';
import type { OpContext } from './registry';

type Asked = {
	models: string[];
	request?: string;
	since?: string;
	until?: string;
	cursor?: string;
	limit: number;
};

/** What such a request costs now; fal no longer knows some old ones, and that is no reason to lose them. */
async function priceOf(fal: Fal, past: Past) {
	try {
		return (await fal.price(past.endpoint_id, past.json_input ?? {})).usd;
	} catch (e) {
		if (e instanceof Refused) return null;
		throw e;
	}
}

async function write(ctx: OpContext, fal: Fal, past: Past) {
	const ok = (past.status_code ?? 500) < 400;
	const [usd, given, files] = await Promise.all([
		priceOf(fal, past),
		keepOld(ctx, past.json_input),
		keepOld(ctx, ok ? past.json_output : null)
	]);
	const state = ok ? 'done' : 'failed';
	const [row] = await ctx.db.query<{ id: string }>(
		`INSERT INTO fal_run (request, recalled, model, input, usd, state, output, files, given, created_by, created_at)
		 VALUES ($1, true, $2, $3, $4, $5, $6, $7, $8, $9, $10)
		 ON CONFLICT (request) DO NOTHING RETURNING id`,
		[
			...[past.request_id, past.endpoint_id, JSON.stringify(past.json_input ?? {}), usd, state],
			...[past.json_output ?? null, files, given].map((v) => JSON.stringify(v)),
			...[ctx.user.id, past.sent_at]
		]
	);
	if (row) await fromRun(ctx, row.id, files);
	return { request: past.request_id, model: past.endpoint_id, state, usd, files };
}

export async function recall(ctx: OpContext, fal: Fal, asked: Asked) {
	const query = {
		...{ endpoint_id: asked.models.join(','), limit: String(asked.limit) },
		...(asked.request && { request_id: asked.request }),
		...(asked.since && { start: asked.since }),
		...(asked.until && { end: asked.until }),
		...(asked.cursor && { cursor: asked.cursor })
	};
	const { items, next_cursor } = await fal.history(query);
	const ended = items.filter((i) => i.ended_at);
	const there = await ctx.db.query<{ request: string }>(
		'SELECT request FROM fal_run WHERE request = ANY($1)',
		[ended.map((i) => i.request_id)]
	);
	const known = new Set(there.map((r) => r.request));
	const runs = [];
	// One after the other: a request's files can be large, and only its own are in memory at a time.
	for (const past of ended) if (!known.has(past.request_id)) runs.push(await write(ctx, fal, past));
	return { runs, known: known.size, next: next_cursor ?? null };
}
