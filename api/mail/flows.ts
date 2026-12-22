// Every mail Maia City sends goes through a named flow, declared here as code: what
// triggers it, its conditions, its delay, its template and stream, and sample values to preview
// it with. Each flow runs as its own actor (./actors, kind mail.<flow>): values is the
// guard its trigger message is checked by, delay its timer. The admin Automations view draws each
// flow and its actor's declaration as trigger -> wait/condition -> mail. No mail is sent outside a flow.
import * as z from 'zod';
import type { TemplateName, Templates } from './templates';

export type Flow<K extends TemplateName = TemplateName> = {
	/** The event that starts it, in words a view can show. */
	trigger: string;
	/** What must hold for it to send. */
	conditions: string[];
	/** Seconds between the trigger and the mail; 0 sends at once. */
	delay: number;
	template: K;
	/** The values its template takes, checked when the flow is triggered. */
	values: z.ZodType<Templates[K]>;
	/** Postmark message stream. */
	stream: 'outbound';
	sample: Templates[K];
};

const flow = <K extends TemplateName>(f: Flow<K>) => f;

export const FLOWS = {
	'email-code': flow({
		trigger: 'A traveler asks to add an email (emailOTP request-email-change)',
		conditions: ['signed in with a passkey', 'the email is not used by another account'],
		delay: 0,
		template: 'otp',
		values: z.object({ otp: z.string().regex(/^\d{4,10}$/) }),
		stream: 'outbound',
		sample: { otp: '123456' }
	}),
	'level-2': flow({
		trigger: 'This environment first sees the verified email (onboarding.status)',
		conditions: ['the token carries a verified email', 'not mailed before here'],
		delay: 0,
		template: 'level2',
		values: z.object({ name: z.string().max(200) }),
		stream: 'outbound',
		sample: { name: 'Ada' }
	}),
	invite: flow({
		trigger: 'A citizen or an admin invites a person (onboarding.invite)',
		conditions: ['the inviter is a citizen or an admin', 'the invited email is known'],
		delay: 0,
		template: 'invite',
		values: z.object({
			inviter: z.string().max(200),
			expiresAt: z.string().min(1).max(40),
			url: z.url()
		}),
		stream: 'outbound',
		sample: {
			inviter: 'Ada',
			expiresAt: '2026-12-09 12:00 UTC',
			url: 'https://next.maia.city/?v=journey'
		}
	})
} as const;

export type FlowName = keyof typeof FLOWS;
/** The values a flow's template takes. */
export type FlowValues<F extends FlowName> = Templates[(typeof FLOWS)[F]['template']];
