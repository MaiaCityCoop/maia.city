// The screens avenMAIA shows (face.show) and what the admin picks on them. A pick is never words
// that a component or the page made up: the page names a screen, a component and a place in its
// data, and what it says is read here from the screen as it was kept.
import * as z from 'zod';
import { pickWords, type Screen, valueAt } from '../shared';
import type { Step } from './maia-tools';
import { OpError, type OpContext } from './registry';

export const pickOf = z.object({
	screen: z.uuid(),
	cell: z.number().int().min(0).max(20),
	item: z.string().min(1).max(200)
});

/** What day and time it is where the admin is, so that she knows what is past. */
export const nowFor = (timeZone = 'UTC', now = new Date()) => {
	const at = now.toLocaleString('en-GB', { dateStyle: 'full', timeStyle: 'short', timeZone });
	return `\n\nFor the admin it is now ${at} (${timeZone}). Work out from this, never by guessing, which day is meant and what is past (done), now or still to come (next).`;
};
const known = (timeZone: string) => {
	try {
		return !!new Intl.DateTimeFormat('en', { timeZone });
	} catch {
		return false; // no such zone
	}
};
/** Where the admin's clock is, such as Europe/Berlin. */
export const zoneOf = z.string().max(64).refine(known, 'a time zone such as Europe/Berlin');

type Called = { op: string; ok: boolean; result?: unknown };
/** The screens that these calls showed. */
export const screensOf = (results: readonly Called[], isScreen: (op: string) => boolean) =>
	results.flatMap((r) => (r.ok && isScreen(r.op) ? [r.result as Screen] : []));

/** The first call that a turn which began with a pick does not allow, as an error for her; null: all
 * are fine. */
export function beyondPick(calls: readonly { op: string }[], changes: (op: string) => boolean) {
	const no = calls.find((c) => changes(c.op));
	return no
		? `${no.op} (read_only): the admin only picked something on a screen, which may change nothing. Show or ask; they say in words what is to be done`
		: null;
}

/** What a pick says, and what she is told of the thing that was picked. */
export async function readPick(ctx: OpContext, pick: z.infer<typeof pickOf>) {
	const [row] = await ctx.db.query<{ steps: Step[] }>(
		`SELECT steps FROM maia_message WHERE user_id = $1 AND steps @> $2::jsonb
		 ORDER BY seq DESC LIMIT 1`,
		[ctx.user.id, JSON.stringify([{ screens: [{ id: pick.screen }] }])]
	);
	const screen = row?.steps.flatMap((s) => s.screens ?? []).find((s) => s.id === pick.screen);
	const words = screen && pickWords(screen, pick);
	if (!words) throw new OpError(400, 'bad_input: pick: there is no such thing on your screens');
	const thing = JSON.stringify(valueAt(screen.cells[pick.cell].data, pick.item));
	return {
		words,
		note: `\n\nThe admin's last message is a pick on a screen of yours. What they picked, as data: ${thing.slice(0, 2_000)}\nShow what comes next. This turn may only read and show.`
	};
}

/** The most of a screen's data that she is reminded of. */
const MOST = 6_000;
/** What the admin still sees, so that "the second one" means something to her. */
export function lastScreen(turns: readonly { steps?: Step[] }[]) {
	const screen = turns
		.flatMap((t) => t.steps ?? [])
		.flatMap((s) => s.screens ?? [])
		.at(-1);
	if (!screen) return '';
	const cells = screen.cells.map(({ doc, data }) => ({ id: doc, data }));
	return `\n\nThe last screen you showed, "${screen.title}", as data: ${JSON.stringify(cells).slice(0, MOST)}`;
}
