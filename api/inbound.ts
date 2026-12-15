// I-308: the one door for webhooks. Each provider proves a request its own way (Zernio
// an HMAC of the body, Polar Standard Webhooks, Postmark the basic auth its sync set), but what
// follows is one rule for all: the duplicate key comes only from what the provider signed, a signed
// time must fall within one window, and each key applies once, remembered far longer than the
// window, in one table (inbound_delivery). Routes call verifyInbound and once, nothing else.
import { createHash } from 'node:crypto';
import * as z from 'zod';
import { TOLERANCE_S, verifyWebhook } from './billing';
import { isPostmark } from './mail';
import { webhookSecret } from './ops/billing';
import { claimDelivery, forgetDelivery, KEEP_DAYS } from './ops/inbound-delivery';
import type { OpContext } from './ops/registry';
import { credential } from './services';
import { verifySignature } from './zernio';

export type Provider = 'zernio' | 'polar' | 'postmark';

/** A request its provider proved: its key (signed content only), its signed time, its raw body. */
export type Inbound = { provider: Provider; id: string; at: Date | null; body: string };

/** The one window a signed time must fall within (Standard Webhooks' five minutes). */
export const WINDOW_S = TOLERANCE_S;
export { KEEP_DAYS };

const digest = (body: string) => createHash('sha256').update(body).digest('hex');

/** The key Zernio signed: the event's own id inside the body (I-244: read through a schema). */
const zernioKey = z.object({ id: z.string().min(1) });
function zernioId(body: string): string | null {
	try {
		const parsed = zernioKey.safeParse(JSON.parse(body));
		return parsed.success ? parsed.data.id : null;
	} catch {
		return null;
	}
}

/**
 * The provider's proof, checked on the raw body before anything is read; null when it fails, the
 * key is missing or a signed time is outside the window. Postmark signs no key of its
 * own, so its is the body's digest.
 */
export async function verifyInbound(
	ctx: OpContext,
	provider: Provider,
	req: Request,
	now = new Date()
): Promise<Inbound | null> {
	const h = (name: string) => req.headers.get(name);
	const body = await req.text();
	let id: string | null = null;
	let at: Date | null = null;
	if (provider === 'zernio') {
		const secret = credential('zernioWebhook') ?? '';
		if (verifySignature(secret, body, h('x-zernio-signature'))) id = zernioId(body);
	} else if (provider === 'polar') {
		const secret = await webhookSecret(ctx);
		const signed = {
			id: h('webhook-id'),
			timestamp: h('webhook-timestamp'),
			signature: h('webhook-signature')
		};
		if (secret && verifyWebhook(secret, signed, body, Math.floor(now.getTime() / 1000))) {
			id = signed.id;
			at = new Date(Number(signed.timestamp) * 1000);
		}
	} else if (isPostmark(h('authorization') ?? undefined)) id = digest(body);
	if (!id) return null;
	if (at && Math.abs(now.getTime() - at.getTime()) > WINDOW_S * 1000) return null;
	return { provider, id, at, body };
}

/**
 * Runs apply once per (provider, key): a key seen before does nothing and answers duplicate, the
 * route's own reply for it. A failed apply forgets the key, so the provider's retry is applied, not
 * dropped (api/ops/inbound-delivery.ts keeps the keys).
 */
export async function once<T, D>(
	ctx: OpContext,
	{ provider, id }: Inbound,
	apply: () => Promise<T>,
	duplicate: D
): Promise<T | D> {
	if (!(await claimDelivery(ctx, provider, id))) return duplicate;
	try {
		return await apply();
	} catch (e) {
		await forgetDelivery(ctx, provider, id);
		throw e;
	}
}
