// The mail flows' one read, drawn in the Flows view beside the actor lanes. Every mail flow comes from the registry the mail module sends from (api/mail/flows.ts), so the view cannot drift from what runs: its trigger, conditions,
// delay, template and stream, the mail rendered with the flow's sample values, and its numbers
// from mail_message, whose status Postmark's events roll forward. Each flow is an
// actor (api/mail/actors); the view also gets its declaration (states, transitions, messages,
// adapters) and the numbers come from its instances' states, where a mail's state lives.
import * as z from 'zod';
import { declarations } from '../actors';
import { FLOWS, kindOf, startMail, templates, type TemplateName } from '../mail';
import { defineOp } from './registry';
import { pageOf, paged, PAGING } from './page';

type Numbers = {
	flow: string;
	total: number;
	delivered: number;
	opened: number;
	bounced: number;
	failed: number;
	last_sent: string | null;
};

/** The mail a flow sends, rendered with its sample values. */
export function preview(name: keyof typeof FLOWS) {
	const f = FLOWS[name];
	const render = templates[f.template as TemplateName] as (v: unknown) => {
		subject: string;
		text: string;
	};
	return render(f.sample);
}

const ZERO = { total: 0, delivered: 0, opened: 0, bounced: 0, failed: 0, last_sent: null };

export const mailFlowOps = [
	defineOp({
		name: 'mail.code',
		kind: 'mutation',
		description:
			"A sign-in code mail through the email-code flow's actor; only the account system (live) asks for one. Answers the mail's id.",
		input: z.object({ email: z.email(), otp: z.string().min(1).max(32) }),
		run: async (ctx, { email, otp }) => ({
			mail: await startMail(ctx, 'email-code', email, { otp })
		})
	}),
	defineOp({
		name: 'mail.flows',
		kind: 'query',
		description:
			'Every mail flow (drawn in the Flows view): its trigger, conditions, delay, template and stream, the mail it sends rendered with sample values, its actor (states, transitions, messages, adapters) and how its mails went here, from its actor instances: sent, delivered, opened, bounced, failed, last sent. Flows change in code (api/mail/flows.ts, api/mail/actors.ts), never here.' +
			PAGING(50),
		input: z.object(paged(50, 100)),
		run: async (ctx, i) => {
			const rows = await ctx.db.query<Numbers>(
				`SELECT substr(kind, 6) AS flow, count(*)::int AS total,
				   count(*) FILTER (WHERE state IN ('delivered', 'opened', 'clicked'))::int AS delivered,
				   count(*) FILTER (WHERE state IN ('opened', 'clicked'))::int AS opened,
				   count(*) FILTER (WHERE state IN ('bounced', 'spam'))::int AS bounced,
				   count(*) FILTER (WHERE state = 'failed')::int AS failed,
				   max(created_at) AS last_sent
				 FROM actor WHERE kind LIKE 'mail.%' AND state <> 'idle' GROUP BY kind`
			);
			const by = new Map(rows.map((r) => [r.flow, r]));
			const actors = new Map(declarations().map((d) => [d.kind, d]));
			return {
				flows: pageOf(Object.keys(FLOWS) as (keyof typeof FLOWS)[], i.limit, i.cursor).map(
					(name) => {
						const f = FLOWS[name];
						const { flow: _, ...n } = by.get(name) ?? { flow: name, ...ZERO };
						return {
							name,
							trigger: f.trigger,
							conditions: [...f.conditions],
							delay: f.delay,
							template: f.template,
							stream: f.stream,
							mail: preview(name),
							actor: actors.get(kindOf(name)) ?? null,
							numbers: n
						};
					}
				)
			};
		}
	})
];
