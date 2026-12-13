// I-146: the one way Maia City sends mail, always through a named flow (./flows). I-262: a flow is
// an actor (./actors); startMail is its trigger and the only way in. The actor's effect comes back
// here through the postmark adapter of the one outbox (deliverMail): one POST to Postmark's HTTP API
// through egress (I-398) where a server token is set (live and next, put there by CI at deploy); everywhere else an
// in-process outbox that never leaves the process, which tests read. Templates are code
// (./templates). Never logs an address or a body. I-148: every mail sent is also kept in this
// environment's mail_message, its one-time code redacted where config.mail.keepCodes is off (live).
import { timingSafeEqual } from 'node:crypto';
import { getAdapters } from '../adapters';
import { config, isPglite } from '../config';
import { recordSent } from '../ops/mail';
import type { OpContext } from '../ops/registry';
import { kindOf } from './actors';

export { kindOf };
/** I-374: the flows and templates, for the mail.flows op. */
export { FLOWS, type FlowName, type FlowValues } from './flows';
export { templates, type TemplateName, type Templates } from './templates';
import { FLOWS, type FlowName, type FlowValues } from './flows';
import { templates, type TemplateName, type Templates } from './templates';
import { credential, egress, SECRETS } from '../services';
import { postmarkWebhookAuth } from '../postmark-webhook';

export type Sent = {
	to: string;
	flow: FlowName;
	template: TemplateName;
	subject: string;
	text: string;
};

/** The postmark adapter's write: one mail of a flow, its id the mail actor's key. */
export type MailWrite = {
	id: string;
	flow: string;
	to: string;
	values: Record<string, string>;
	user_id: string | null;
};

const box: Sent[] = [];

/** What was sent without Postmark (tests, local), oldest first. */
export const outbox = () => box;

/** Renders a template with values (also the previews of the Automations view). */
export const render = <K extends TemplateName>(template: K, values: Templates[K]) =>
	templates[template](values);

/** The copy kept in the inbox: the same template, its one-time code replaced unless kept. */
export function storedCopy(
	template: TemplateName,
	values: Record<string, unknown>,
	keepCodes: boolean
) {
	if (keepCodes || !('otp' in values)) return render(template, values as never);
	return render(template, { ...values, otp: '[code redacted]' } as never);
}

/**
 * Triggers a flow: a request message to a new instance of its actor, handled at once as far as its
 * inbox and the outbox's budget allow. Answers the mail's id (its actor's key).
 */
export async function startMail<F extends FlowName>(
	ctx: OpContext,
	flowName: F,
	to: string,
	values: FlowValues<F>,
	opts: { userId?: string | null } = {}
): Promise<string> {
	const { run, send } = await import('../ops/actors');
	const key = crypto.randomUUID();
	const kind = kindOf(flowName);
	await send(ctx, {
		kind,
		key,
		type: 'request',
		payload: { to, values, user_id: opts.userId ?? null }
	});
	// The first pass sends the mail; the second takes the adapter's answer (sent).
	for (let i = 0; i < 2; i++) await run(ctx, { budgetMs: 10_000, only: { kind, key } });
	return key;
}

/** Whether Postmark refused this mail for good (an address it will not take): no retry helps. */
const final = (status: number) => status >= 400 && status < 500 && status !== 429;

/** Sends one mail through Postmark's /email; answers its id, or its answer when it refused. */
async function postmarkSend(
	token: string,
	mail: Record<string, unknown>
): Promise<{ id: string } | { refused: string }> {
	const res = await egress('postmark', 'https://api.postmarkapp.com/email', {
		method: 'POST',
		headers: {
			accept: 'application/json',
			'content-type': 'application/json',
			'x-postmark-server-token': token
		},
		body: JSON.stringify(mail)
	});
	const body = (await res.json().catch(() => ({}))) as { MessageID?: string; Message?: string };
	if (res.ok && body.MessageID) return { id: body.MessageID };
	if (final(res.status)) return { refused: String(body.Message ?? `postmark ${res.status}`) };
	throw new Error(`postmark ${res.status}`);
}

/**
 * The postmark adapter: sends one mail and keeps its copy (by its id, so a retry keeps one row).
 * Answers Postmark's id, or why Postmark refused it for good; throws when a retry may help.
 */
export async function deliverMail(
	w: MailWrite
): Promise<{ postmark_id: string | null; rejected?: string }> {
	const flowName = w.flow as FlowName;
	const flow = FLOWS[flowName];
	const template = flow.template as TemplateName;
	const { subject, text } = render(template, w.values as never);
	const copy = storedCopy(template, w.values, config.mail.keepCodes);
	const keep = (postmarkId: string | null) =>
		recordSent(getAdapters().db, {
			id: w.id,
			stream: flow.stream,
			from: config.mail.from,
			to: w.to,
			subject: copy.subject,
			text: copy.text,
			flow: flowName,
			template,
			userId: w.user_id,
			postmarkId
		});
	const token = credential('postmark');
	// I-382: off PGlite a mail without Postmark is an error (the outbox retries it), never kept
	// in the process and reported delivered.
	if (!token && !isPglite())
		throw new Error(`${SECRETS.postmark.env} is not set: mail cannot be sent`);
	if (!token) {
		box.push({ to: w.to, flow: flowName, template, subject, text });
		await keep(null);
		return { postmark_id: null };
	}
	const sent = await postmarkSend(token, {
		From: config.mail.from,
		To: w.to,
		Subject: subject,
		TextBody: text,
		MessageStream: flow.stream,
		Tag: flowName,
		TrackOpens: false
	});
	if ('id' in sent) {
		await keep(sent.id);
		return { postmark_id: sent.id };
	}
	await keep(null);
	return { postmark_id: null, rejected: sent.refused.slice(0, 200) };
}

/**
 * I-148, I-308: Postmark's proof on its webhooks, the basic auth I-147's sync derived from this
 * environment's server token, compared in constant time; api/inbound.ts is its one caller.
 */
export function isPostmark(header: string | undefined) {
	const token = credential('postmark');
	if (!token || !header?.startsWith('Basic ')) return false;
	const { Username, Password } = postmarkWebhookAuth(token);
	const want = Buffer.from(`${Username}:${Password}`);
	const got = Buffer.from(Buffer.from(header.slice(6), 'base64').toString('utf8'));
	return got.length === want.length && timingSafeEqual(got, want);
}
