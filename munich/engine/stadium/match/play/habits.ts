// How the two teams play, in numbers: measured against real games by the gate. Whoever changes one
// of them runs tell.ts afterwards, because every goal may fall at another second.
export const HABITS = {
	/** Metres a pass has at least and best has; what it is worth to find a man at that distance. */
	pass: { least: 8, good: 18, worth: 0.011, high: -0.021 },
	/** What a lost ball costs on top of the danger it brings. */
	lost: 0.044,
	/** How surely an opponent gets hold of a ball that passes him: at rest, and less by its speed. */
	cuts: { sure: 0.682, speed: 0.055, shin: 0.222 },
	/** Chance of a try at the ball in a tenth of a second close by, how much bolder one is before
	 * one's own goal, that it succeeds, and that it is a foul. */
	tackle: { tries: 0.012, danger: 5.064, wins: 0.298, foul: 0.3 },
	/** How far shots go astray, upwards on top of it, and what whoever shoots gives away. */
	shot: { wild: 3.2, high: 0.9, waste: 0.029, sees: 0.879 },
	/** How sure somebody is to keep the ball at his feet with an opponent near. */
	run: { sure: 0.195, room: 0.083, ease: 0.056 },
	/** What it is worth to hoof the ball away before the own goal. */
	clear: -0.03,
	/** Metres that passes keep from the touchline and from the goal line. */
	lines: { side: 2.6, end: 2.5 },
	/** Of the keeper's reach and hands. */
	save: 1.2,
	/** Whether a ball he cannot hold goes round the post. */
	turned: 0.62
};
