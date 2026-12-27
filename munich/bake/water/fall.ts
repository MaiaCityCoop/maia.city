// The even fall a brook has in reality, found under a terrain that is too rough to show it.

/** Metres the meadow lies over a brook. */
export const MEADOW = 1.1;

/** The evenest line through some heights that never rises: neighbours that do share their mean. */
export function falling(heights: ArrayLike<number>): Float32Array {
	const sums: number[] = [];
	const counts: number[] = [];
	for (let i = 0; i < heights.length; i++) {
		sums.push(heights[i]!);
		counts.push(1);
		while (sums.length > 1 && sums.at(-1)! / counts.at(-1)! > sums.at(-2)! / counts.at(-2)!) {
			const [s, n] = [sums.pop()!, counts.pop()!];
			sums[sums.length - 1]! += s;
			counts[counts.length - 1]! += n;
		}
	}
	const out = new Float32Array(heights.length);
	let at = 0;
	sums.forEach((s, k) => {
		out.fill(s / counts[k]!, at, at + counts[k]!);
		at += counts[k]!;
	});
	return out;
}

/** Means over `reach` metres to both sides; what falls stays falling. */
function even(values: Float32Array, reach: number): Float32Array {
	const sums = new Float64Array(values.length + 1);
	values.forEach((v, i) => (sums[i + 1] = sums[i]! + v));
	return values.map((_, i) => {
		const r = Math.min(reach, i, values.length - 1 - i);
		return (sums[i + r + 1]! - sums[i - r]!) / (2 * r + 1);
	});
}

/** The height a park stream has for every metre of its way, its sills included. */
export function natural(
	ground: ArrayLike<number>,
	falls: readonly { at: number; drop: number }[]
): Float32Array {
	const level = even(falling(ground), 60).map((v) => v - MEADOW);
	for (const { at, drop } of falls)
		for (let i = Math.max(0, Math.ceil(at - 40)); i < Math.min(level.length, at + 40); i++) {
			const share = (drop / 2) * (1 - Math.abs(i - at) / 40);
			level[i]! += i < at ? share : -share;
		}
	// Water banks up before a sill: from below upwards nothing may stand lower than what follows.
	for (let i = level.length - 2; i >= 0; i--) level[i] = Math.max(level[i]!, level[i + 1]!);
	return level;
}
