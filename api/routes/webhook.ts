// I-335: the one webhook door. A provider's request is proved first (I-308, api/inbound.ts, under its
// own declared system principal), then the verified delivery runs its op through runOp as that
// principal (api/ops/webhooks.ts): authorization, input parsing and the observed log line, as for
// every other entry. A request that fails its proof is refused before anything is read.
import type { Context } from 'hono';
import type { Provider } from '../inbound';
import { runSystem, verifyAs, type SystemId } from '../ops';

export const webhook =
	({
		provider,
		op,
		refused = 'bad_signature'
	}: {
		provider: Provider & SystemId;
		/** The op that applies the verified delivery. */
		op: string;
		/** The error a failed proof answers (401). */
		refused?: string;
	}) =>
	async (c: Context) => {
		const inbound = await verifyAs(provider, c.req.raw);
		if (!inbound) return c.json({ error: refused }, 401);
		const input = { id: inbound.id, at: inbound.at?.toISOString() ?? null, body: inbound.body };
		return c.json((await runSystem(provider, op, input)) as never);
	};
