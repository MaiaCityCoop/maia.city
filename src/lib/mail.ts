// What the inbox shows about a mail at a glance: its day group, the other party's initial,
// and its status only when it is not the normal one. Times are format.ts's (mailTime, mailDay).
import { mailDay } from './format';

/** The statuses a mail is meant to reach: the list keeps them quiet. Anything else is shown. */
const QUIET = new Set(['sent', 'delivered', 'opened', 'clicked', 'received']);

/** The status worth showing in the list, or null when it is the normal one. */
export const loudStatus = (status: string | null) => (status && !QUIET.has(status) ? status : null);

/** The first letter of an address, for the round mark beside a row. */
export const initial = (address: string) => (address.trim()[0] ?? '?').toUpperCase();

/** Mails (newest first) in day groups: Today, Yesterday, then dates. */
export function byDay<M extends { created_at: string }>(mails: M[], now = Date.now()) {
	const groups: { label: string; mails: M[] }[] = [];
	for (const m of mails) {
		const label = mailDay(m.created_at, now);
		const last = groups.at(-1);
		if (last?.label === label) last.mails.push(m);
		else groups.push({ label, mails: [m] });
	}
	return groups;
}
