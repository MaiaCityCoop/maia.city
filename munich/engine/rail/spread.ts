/**
 * Seconds two trains keep apart on one track. The S-Bahn's file counts in whole minutes and lets
 * two trains leave one minute apart, which is less than a train needs to stop and be gone.
 */
export const APART = { u: 84, s: 108 } as const;

/** Pushes seconds of one hour, which comes round again, apart until all keep `gap`. */
export function spread(seconds: readonly number[], gap: number): number[] {
	const out = [...seconds];
	const n = out.length;
	if (n * gap > 3600) throw new Error(`${n} trains an hour do not fit on one track`);
	for (let round = 0; round < 4000; round++) {
		let moved = false;
		for (let i = 0; n > 1 && i < n; i++) {
			const next = (i + 1) % n;
			const lacks = gap - (out[next]! + (next ? 0 : 3600) - out[i]!);
			if (lacks < 0.01) continue;
			out[i]! -= lacks / 2;
			out[next]! += lacks / 2;
			moved = true;
		}
		if (!moved) break;
	}
	return out;
}
