// Which city a machine opens. A phone that is asked for more than it can hold does not complain: the
// browser closes the page and opens it again, and with the same city it closes again, for ever. So
// every fall leads down: to a less sharp one, then under a smaller lid, then to nothing but the first
// picture (engine/stream/budget.ts, STEPS). Only below that nothing is opened until a hand asks.
import type { Asked } from '../../engine/governor';
import { LADDER, STEPS, type Step } from '../../engine/stream/budget';

/** From nothing at all to the whole of Munich. In between it is the same city in smaller numbers. */
export type Weight = 'none' | Step | 'full';
const ORDER: readonly Weight[] = ['none', ...LADDER.toReversed(), 'full'];
/** Whether that is a step of a phone's ladder. */
export const isStep = (weight: string | null): weight is Step => !!weight && weight in STEPS;
export const isWeight = (v: unknown): v is Weight => ORDER.includes(v as Weight);
export type Machine = 'phone' | 'tablet' | 'computer';

/** Left behind while a city opens and somebody looks on. Whoever finds it knows that nobody lived
 * to take it away. */
export type Mark = {
	rung: Weight;
	/** What was going on, as the end of a sentence: "while building trees". */
	when: string;
	/** The size of the page and its pixels, for whoever reads a visitor's screenshot. */
	screen: string;
	/** Seconds since the page began. */
	after: number;
	/** The city was trusted already when the page was closed. */
	stood?: boolean;
	/** How often in a row that has happened before. */
	late: number;
};

/** What a phone has learnt about itself. */
export type Kept = {
	/** The heaviest city it opens by itself. */
	most?: Weight;
	/** The last fall. */
	last?: Mark;
	/** What a hand asked for, or the page itself on its way to another place: for one opening. */
	once?: Weight;
};

export type Opening = {
	rung: Weight;
	/** To be kept from now on. */
	kept: Kept;
	/** The last page did not end well; for the line that says so. */
	closed?: Mark;
	/** For the new mark. */
	late: number;
};

const lighter = (a: Weight, b: Weight): Weight => (ORDER.indexOf(a) < ORDER.indexOf(b) ? a : b);
/** The next step after a fall. A page that `stood` tries fewer pixels first. One that fell while it
 * opened had few of them yet and would only fall again: that one gets a smaller lid as well. */
export function below(rung: Weight, stood = false): Weight {
	const down = ORDER[Math.max(ORDER.indexOf(rung) - 1, 0)]!;
	const same = isStep(rung) && isStep(down) && STEPS[rung].lid === STEPS[down].lid;
	return same && !stood && STEPS[down].whole ? below(down) : down;
}

/** What suits a machine, given the picture that was chosen on it. */
export function weightOf(asked: Asked, machine: Machine): Weight {
	if (machine === 'computer' || asked === 'high' || asked === 'balanced') return 'full';
	if (machine === 'tablet') return asked === 'lite' ? 'pocket' : 'full';
	return asked === 'lite' ? 'bare' : 'pocket';
}

/** `?rung=pocket` or one of the steps below it in the address, to try them on any machine. */
export function wishOf(search: string): Step | undefined {
	const word = new URLSearchParams(search).get('rung');
	return isStep(word) ? word : undefined;
}

/** Whether a mark that is still there means that the page fell. A city that stood may have been
 * closed for another reason once; twice in a row it is no chance. */
const isFall = ({ stood, late }: Mark): boolean => !stood || late > 0;

/** What the page opens with: `wish` is what was asked for, `mark` what the last opening left. */
export function opens(wish: Weight, { once, ...kept }: Kept, mark: Mark | null): Opening {
	if (mark && isFall(mark)) {
		const most = lighter(below(mark.rung, mark.stood), kept.most ?? 'full');
		return { rung: lighter(wish, most), kept: { most, last: mark }, closed: mark, late: 0 };
	}
	const rung = once ?? lighter(wish, kept.most ?? 'full');
	const closed = mark ?? (rung === 'none' ? kept.last : undefined);
	return { rung, kept, closed, late: mark ? mark.late + 1 : 0 };
}

const NAMES: Record<Weight, string> = {
	...{ none: 'nothing', plain: 'first picture', bare: 'smallest city' },
	...{ soft: 'pocket city, less sharp', pocket: 'pocket city', full: 'whole city' }
};

/** The one line a visitor's screenshot can bring home. */
export const lineOf = ({ rung, when, screen, after }: Mark, machine: Machine = 'phone'): string =>
	`Last time this ${machine} closed the page ${when} (${NAMES[rung]}, ${screen}, after ${after} s).`;
