// Swallows over the water: a closed curve woven from a few waves, each with a whole number of
// turns in the loop, low over the lake with a dip to drink now and then. Every bird has its own.
import { chance } from '../../../people/random';
import { made } from '../../../render/queue';
import { actNumber } from '../birds/acts';
import { clearing } from './crowns';
import type { Ground } from './flock';
import { kept, LOOP, PER_SAMPLE, SAMPLES, type Track } from './track';

/** Metres a second it flies on the whole; bends are a little slower. */
const PACE = 8.6;
/** Metres over the water it keeps at least; it picks midges from the surface. */
const LOW = 0.16;

export type Swoop = {
	/** The middle of its hunting ground, and how far it goes from it. */
	at: readonly [x: number, z: number];
	wide: number;
	deep: number;
	seed: number;
};

type Over = Pick<Ground, 'level' | 'toBank' | 'crowns'>;
export const swoop = (
	plan: Swoop,
	level: number,
	toBank: Over['toBank'],
	crowns?: Over['crowns']
): Track => made(hunting(plan, { level, toBank, crowns }));

/** The same in pieces, for a lake somebody walks up to. */
export function* hunting(
	{ at: [cx, cz], wide, deep, seed }: Swoop,
	{ level, toBank, crowns }: Over
): Generator<void, Track> {
	const r = (n: number) => chance(seed, n);
	// Slow waves carry it about, quick ones make it hunt.
	const waves = [0, 1, 2].map((i) => ({
		...{ turns: [7, 17, 31][i]! + Math.floor(r(i) * 5), high: [0.62, 0.3, 0.13][i]! },
		...{ a: r(i + 10) * 6.28, b: r(i + 20) * 6.28 }
	}));
	const along = (s: number) => {
		let [x, z, up] = [0, 0, 0];
		for (const { turns, high, a, b } of waves) {
			const t = s * Math.PI * 2 * turns;
			x += Math.sin(t + a) * high;
			z += Math.cos(t * 1 + b) * high;
			up += Math.sin(t * 2 + a * 3 + b);
		}
		return [cx + x * wide, cz + z * deep, up / 3] as const;
	};
	// Its pace is even, whatever the curve does: measure it finely, then walk it by metres.
	const n = SAMPLES * 6;
	const far = new Float64Array(n + 1);
	let last = along(0);
	for (let i = 1; i <= n; i++) {
		const p = along(i / n);
		far[i] = far[i - 1]! + Math.hypot(p[0] - last[0], p[1] - last[1]);
		last = p;
	}
	yield;
	const laps = Math.max(Math.round((PACE * LOOP) / far[n]!), 1);
	const at = new Float32Array(SAMPLES * PER_SAMPLE);
	let j = 0;
	for (let i = 0; i < SAMPLES; i++) {
		const s = ((i / SAMPLES) * laps * far[n]!) % far[n]!;
		if (far[j]! > s) j = 0;
		while (far[j + 1]! < s) j++;
		const f = (s - far[j]!) / (far[j + 1]! - far[j]! || 1);
		const [x, z, up] = along((j + f) / n);
		const dip = Math.max(up + 0.15, 0);
		// Over land it goes higher, for there are people and dogs.
		const over = Math.min(Math.max(toBank(x, z) + 3, 0), 12) * 0.45;
		at.set(
			[x, z, level + LOW + 0.25 + 3.4 * dip ** 1.4 + over, 0, (i / SAMPLES) * laps * far[n]!, 0],
			i * PER_SAMPLE
		);
	}
	yield;
	if (crowns) yield* clearing(at, crowns, [cx, cz]);
	yield;
	for (let i = 0; i < SAMPLES; i++) {
		const k = i * PER_SAMPLE;
		const [a, b] = [((i + SAMPLES - 1) % SAMPLES) * PER_SAMPLE, ((i + 1) % SAMPLES) * PER_SAMPLE];
		const turn = Math.atan2(at[b]! - at[a]!, -(at[b + 1]! - at[a + 1]!));
		const before = i ? at[k - PER_SAMPLE + 3]! : turn;
		const swing = turn - before;
		at[k + 3] = before + swing - Math.round(swing / (Math.PI * 2)) * Math.PI * 2;
	}
	return {
		...{ at: kept(at), round: laps * far[n]!, from: Float32Array.of(0) },
		doing: Uint8Array.of(actNumber('fly'))
	};
}
