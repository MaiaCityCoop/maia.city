// I-335: every webhook is an op, run through runOp by its provider's declared system principal
// (api/ops/index.ts SYSTEMS, api/access/groups.json systems), so authorization, input parsing and the
// observed log line are the same door as everyone's. The route (api/routes/webhook.ts) proves the
// request first (I-308, api/inbound.ts) and hands the op the verified delivery; the op reads its body
// through the provider's schema and applies it once per signed key.
import * as z from 'zod';
import { once, type Inbound, type Provider } from '../inbound';
import { handleWebhook } from './billing-events';
import { applyEvent } from './content-publish';
import { applyMailEvent, postmarkEvent, postmarkInbound, storeInbound } from './mail';
import { defineOp, OpError, type OpContext } from './registry';
import { zernioPost } from '../zernio';

/** A delivery its provider proved (the route verified it before this op runs). */
const delivery = z.object({
	id: z.string().min(1),
	at: z.string().nullable().default(null),
	body: z.string()
});
type Delivery = z.infer<typeof delivery>;

const inbound = (provider: Provider, d: Delivery): Inbound => ({
	provider,
	id: d.id,
	at: d.at ? new Date(d.at) : null,
	body: d.body
});

/** The body as JSON, or null: refused by the provider's schema below (I-244). */
const json = (body: string): unknown => {
	try {
		return JSON.parse(body);
	} catch {
		return null;
	}
};

/** I-244: a body read through its schema, or 400 before anything is stored. */
function read<S extends z.ZodType>(schema: S, body: string): z.infer<S> {
	const parsed = schema.safeParse(json(body));
	if (!parsed.success) throw new OpError(400, 'bad_payload');
	return parsed.data;
}

/** I-244: a Zernio webhook's body. Only post events change anything. */
const zernioEvent = z.object({
	id: z.string().optional(),
	event: z.string().optional(),
	post: zernioPost.optional()
});

const webhook = <T>(
	name: string,
	provider: Provider,
	description: string,
	run: (ctx: OpContext, d: Delivery, inbound: Inbound) => Promise<T>
) =>
	defineOp({
		name,
		kind: 'mutation',
		description,
		input: delivery,
		run: (ctx, d) => run(ctx, d, inbound(provider, d))
	});

export const webhookOps = [
	webhook(
		'webhook.polar',
		'polar',
		"I-134: one verified Polar webhook, applied once per webhook-id; billing's mirror and citizenship.",
		async (ctx, _d, i) => {
			const r = await once(ctx, i, () => handleWebhook(ctx, i), {
				status: 200 as const,
				body: { applied: false, duplicate: true }
			});
			if (r.status !== 200) throw new OpError(r.status, 'bad_payload');
			return r.body;
		}
	),
	webhook(
		'webhook.postmark',
		'postmark',
		'I-148: one verified Postmark outbound event (delivery, bounce, spam, open, click, subscription change), applied once.',
		async (ctx, d, i) => {
			const e = read(postmarkEvent, d.body);
			return once(ctx, i, () => applyMailEvent(ctx, e), { applied: false });
		}
	),
	webhook(
		'webhook.postmark_inbound',
		'postmark',
		'I-148: one verified Postmark inbound mail, stored once.',
		async (ctx, d, i) => {
			const m = read(postmarkInbound, d.body);
			return once(ctx, i, () => storeInbound(ctx, m), { stored: false });
		}
	),
	webhook(
		'webhook.zernio',
		'zernio',
		'I-128: one verified Zernio event, applied once per its signed id; only post events change anything.',
		async (ctx, d, i) => {
			const event = read(zernioEvent, d.body);
			const kind = event.event;
			const post = event.post;
			if (!kind?.startsWith('post.') || !post) return { applied: false };
			return once(ctx, i, () => applyEvent(ctx, { id: i.id, event: kind, post }), {
				applied: false,
				duplicate: true
			});
		}
	)
];
