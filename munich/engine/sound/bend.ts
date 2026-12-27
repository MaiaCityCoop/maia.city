// The last step before a loudspeaker: no peak is cut off, it is bent. The page does it with a
// curve in a WaveShaper, the tool sample by sample, and both take the bend from here.

/** Straight up to half of full, then ever flatter, and never beyond full. */
export function bend(x: number): number {
	const over = Math.abs(x) - 0.5;
	return over <= 0 ? x : Math.sign(x) * (0.5 + 0.48 * Math.tanh(over / 0.48));
}

/** How far over full a peak may be before the page's curve ends. */
export const ROOM_ABOVE = 4;
export const curve = (points = 4097) =>
	Float32Array.from({ length: points }, (_, i) => bend(((i / (points - 1)) * 2 - 1) * ROOM_ABOVE));
