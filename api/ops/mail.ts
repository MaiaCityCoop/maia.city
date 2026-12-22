// I-148: every mail Maia City sends or receives lands in this environment's Postgres, and only
// admins read it. The mail module records what it sends (recordSent); the Postmark webhook route
// stores events (applyMailEvent) and inbound mail (storeInbound). mail.list and mail.get are a
// person admin's alone: no traveler, no citizen and no agent token reads anyone's mail.
// I-262: an outbound mail's state lives only in its flow's actor (api/mail/actors): an event is
// stored once here and handed to that actor as a message; mail.list and mail.get read the state there.
import * as z from 'zod';
import type { Database } from '../adapters';
import { tx } from './tx';
import { defineOp, type OpContext, one } from './registry';

export type OutMail = {
	/** The mail's id: its actor's key. */
	id: string;
	stream: string;
	from: string;
	to: string;
	subject: string;
	text: string;
	flow: string;
	template: string;
	userId: string | null;
	postmarkId: string | null;
};

/** Keeps one outbound mail, as the mail module stored it (codes already redacted there); once per id. */
export async function recordSent(db: Database, m: OutMail) {
	await db.query(
		`INSERT INTO mail_message (id, direction, stream, from_address, to_address, subject, text_body,
		   flow, template, user_id, postmark_id)
		 VALUES ($1, 'out', $2, $3, $4, $5, $6, $7, $8, $9, $10)
		 ON CONFLICT (id) DO UPDATE SET postmark_id = excluded.postmark_id, updated_at = now()`,
		[m.id, m.stream, m.from, m.to, m.subject, m.text, m.flow, m.template, m.userId, m.postmarkId]
	);
}

/** The fields of Postmark's event payloads this module reads, checked at the door (I-244). */
export const postmarkEvent = z.object({
	RecordType: z.string().nullish(),
	MessageID: z.string().nullish(),
	ID: z.union([z.number(), z.string()]).nullish(),
	Recipient: z.string().nullish(),
	Email: z.string().nullish(),
	Type: z.string().nullish(),
	Description: z.string().nullish(),
	OriginalLink: z.string().nullish(),
	SuppressSending: z.boolean().nullish(),
	DeliveredAt: z.string().nullish(),
	BouncedAt: z.string().nullish(),
	ReceivedAt: z.string().nullish(),
	ChangedAt: z.string().nullish()
});
export type PostmarkEvent = z.infer<typeof postmarkEvent>;

const timeOf = (e: PostmarkEvent) => e.DeliveredAt ?? e.BouncedAt ?? e.ReceivedAt ?? e.ChangedAt;

/**
 * Applies one Postmark event once: a retry of the same record claims the same key. The event goes
 * to its mail's actor as a postmark message (I-262), which decides what it does to the state.
 */
export async function applyMailEvent(ctx: OpContext, e: PostmarkEvent) {
	if (!e.RecordType || !e.MessageID) return { applied: false };
	const at = timeOf(e) ?? null;
	const key = [e.RecordType, e.MessageID, e.ID ?? '', at ?? ''].join(':');
	const detail = {
		recipient: e.Recipient ?? e.Email ?? null,
		type: e.Type ?? null,
		description: e.Description ?? null,
		link: e.OriginalLink ?? null
	};
	const mail = await tx(ctx, async (q) => {
		const claimed = await q(
			`INSERT INTO mail_event (key, postmark_id, type, at, detail) VALUES ($1, $2, $3, $4, $5)
			 ON CONFLICT (key) DO NOTHING RETURNING key`,
			[key, e.MessageID, e.RecordType, at, JSON.stringify(detail)]
		);
		if (!claimed.length) return false;
		const [m] = await q<{ id: string; flow: string | null }>(
			`SELECT id, flow FROM mail_message WHERE postmark_id = $1 AND direction = 'out'`,
			[e.MessageID]
		);
		return m ?? null;
	});
	if (mail === false) return { applied: false };
	if (mail?.flow) {
		const { actorKind } = await import('../actors');
		const { run, send } = await import('./actors');
		const kind = `mail.${mail.flow}`;
		if (actorKind(kind)) {
			await send(ctx, {
				kind,
				key: mail.id,
				type: 'postmark',
				payload: { record: e.RecordType, suppress: e.SuppressSending ?? null }
			});
			await run(ctx, { budgetMs: 5_000, only: { kind, key: mail.id } });
		}
	}
	return { applied: true };
}

/** The fields of Postmark's inbound payload this module keeps, checked at the door (I-244). */
export const postmarkInbound = z.object({
	MessageID: z.string().nullish(),
	From: z.string().nullish(),
	To: z.string().nullish(),
	OriginalRecipient: z.string().nullish(),
	Subject: z.string().nullish(),
	TextBody: z.string().nullish(),
	HtmlBody: z.string().nullish(),
	MessageStream: z.string().nullish(),
	Attachments: z
		.array(
			z.object({
				Name: z.string().nullish(),
				ContentType: z.string().nullish(),
				ContentLength: z.number().nullish()
			})
		)
		.nullish()
});
export type PostmarkInbound = z.infer<typeof postmarkInbound>;

/** Stores one inbound mail once (by Postmark's MessageID); attachments as metadata only. */
export async function storeInbound(ctx: OpContext, m: PostmarkInbound) {
	if (!m.MessageID) return { stored: false };
	const attachments = (m.Attachments ?? []).map((a) => ({
		name: a.Name ?? '',
		type: a.ContentType ?? '',
		size: a.ContentLength ?? 0
	}));
	const rows = await ctx.db.query(
		`INSERT INTO mail_message (direction, stream, from_address, to_address, subject, text_body,
		   html_body, postmark_id, status, attachments)
		 VALUES ('in', $1, $2, $3, $4, $5, $6, $7, 'received', $8)
		 ON CONFLICT (postmark_id) DO NOTHING RETURNING id`,
		[
			m.MessageStream ?? 'inbound',
			m.From ?? '',
			m.OriginalRecipient || m.To || '',
			m.Subject ?? '',
			m.TextBody ?? '',
			m.HtmlBody ?? null,
			m.MessageID,
			JSON.stringify(attachments)
		]
	);
	return { stored: rows.length > 0 };
}

/** An outbound mail's actor (I-262): its state is the mail's status. */
const MAIL_ACTOR = `LEFT JOIN actor a ON m.direction = 'out' AND a.kind = 'mail.' || m.flow AND a.key = m.id::text`;
/** An inbound mail's status is its own (received); an outbound mail's its actor's state. */
const MAIL_STATUS = `coalesce(m.status, a.state)`;

/** The first characters of a mail's text on one line: what the list shows under the subject. */
const PREVIEW = `left(btrim(regexp_replace(m.text_body, '\\s+', ' ', 'g')), 120)`;

/** mail.list's filter: $1 the direction, $2 the flow, $3 an ILIKE pattern over the addresses and subject. */
const MAIL_FILTER = `($1::text IS NULL OR direction = $1) AND ($2::text IS NULL OR flow = $2)
	AND ($3::text IS NULL OR from_address ILIKE $3 OR to_address ILIKE $3 OR subject ILIKE $3)`;

/** The aside's counts: the whole mailbox per direction and per flow, whatever the search. */
function countsOf(groups: { direction: 'in' | 'out'; flow: string | null; n: number }[]) {
	const counts = { all: 0, out: 0, in: 0, flows: {} as Record<string, number> };
	for (const g of groups) {
		counts.all += g.n;
		counts[g.direction] += g.n;
		if (g.flow) counts.flows[g.flow] = (counts.flows[g.flow] ?? 0) + g.n;
	}
	return counts;
}

type Row = Record<string, unknown> & { created_at: string; updated_at?: string };

export const mailOps = [
	defineOp({
		name: 'mail.list',
		kind: 'query',
		description:
			'Every mail this environment sent or received, newest first: direction, from, to, subject, flow, status and a one-line preview of its text. q searches the addresses and the subject, flow keeps one flow; total counts what matches, counts the whole mailbox per direction and flow (I-370; admins only, never agents).',
		input: z.object({
			direction: z.enum(['in', 'out']).optional(),
			q: z.string().trim().max(200).optional(),
			flow: z.string().max(100).optional(),
			limit: z.number().int().min(1).max(200).default(100)
		}),
		run: async (ctx, i) => {
			const q = i.q ? `%${i.q.replace(/[\\%_]/g, (c) => `\\${c}`)}%` : null;
			const args = [i.direction ?? null, i.flow ?? null, q];
			const [rows, [{ total }], groups] = await Promise.all([
				ctx.db.query<Row>(
					`SELECT m.id, direction, stream, from_address AS "from", to_address AS "to", subject, flow,
					   ${MAIL_STATUS} AS status, ${PREVIEW} AS preview, m.created_at
					 FROM mail_message m ${MAIL_ACTOR} WHERE ${MAIL_FILTER}
					 ORDER BY m.created_at DESC, m.id LIMIT $4`,
					[...args, i.limit]
				),
				ctx.db.query<{ total: number }>(
					`SELECT count(*)::int AS total FROM mail_message WHERE ${MAIL_FILTER}`,
					args
				),
				ctx.db.query<{ direction: 'in' | 'out'; flow: string | null; n: number }>(
					`SELECT direction, flow, count(*)::int AS n FROM mail_message GROUP BY direction, flow`
				)
			]);
			return { mails: rows, total, counts: countsOf(groups) };
		}
	}),
	defineOp({
		name: 'mail.get',
		kind: 'query',
		description:
			'One mail whole: its text, HTML, attachments (metadata only) and the Postmark events on it (admins only, never agents).',
		input: z.object({ id: z.uuid() }),
		run: async (ctx, i) => {
			const m = await one(
				ctx.db.query<Row & { postmark_id: string | null }>(
					`SELECT m.id, direction, stream, from_address AS "from", to_address AS "to", subject,
				   text_body AS text, html_body AS html, flow, template, user_id, postmark_id,
				   ${MAIL_STATUS} AS status, attachments, m.created_at, m.updated_at
				 FROM mail_message m ${MAIL_ACTOR} WHERE m.id = $1`,
					[i.id]
				)
			);
			const events = m.postmark_id
				? await ctx.db.query<{ type: string; at: string | null; detail: unknown }>(
						`SELECT type, at, detail FROM mail_event WHERE postmark_id = $1
						 ORDER BY at NULLS LAST, received_at`,
						[m.postmark_id]
					)
				: [];
			return { ...m, events };
		}
	})
];
