// The litre glass in numbers: what the poses, the models and the gate agree on. Of glass 5.5 mm
// thick, 1.35 kg empty; with a litre and its foam it weighs 2.3 kg.
export const MUG = {
	high: 0.196,
	r: 0.052,
	wall: 0.0055,
	foot: 0.014,
	/** Where the litre ends: the calibration line, under the rim; above it is foam. */
	line: 0.161,
	/** How far the handle stands off the wall. */
	handle: 0.046
} as const;
/** Litres in it when the beer reaches the line. */
export const litres = (): number =>
	Math.PI * (MUG.r - MUG.wall) ** 2 * (MUG.line - MUG.foot) * 1000;
/** Kilos a waitress carries in ten of them. */
export const LOAD = 10 * 2.3;
/** How far from its middle a glass on the boards keeps light off them, in metres. */
export const SHADE = 0.098;
