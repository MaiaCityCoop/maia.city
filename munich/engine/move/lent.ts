// What a step has found (the door before one, the car beside one, the town one walks in) stays in a
// few hands that are used again in the next step, so that nothing is made sixty times a second. Of
// somebody who has gone for good these hands would hold the whole town, until the next one came.

const back: (() => void)[] = [];

/** Says how such a hand is emptied. The next step fills it again, whoever's it is. */
export const lends = (empty: () => void): void => void back.push(empty);

/** Whoever goes gives everything back. Not to be called in the middle of a step. */
export function giveBack(): void {
	for (const empty of back) empty();
}
