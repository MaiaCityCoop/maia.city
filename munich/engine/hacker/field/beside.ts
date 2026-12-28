// What lies between the tracks: troughs of concrete with the cables in them, rails that were taken
// out and never carried away, and stacks of old sleepers.
import type { HeightAt } from '../../../city/height';
import type { Pt } from '../../../city/geo';
import { chance } from '../../people/random';
import type { Form, Stuff, V3 } from '../kit/form';
import { MIDDLE } from '../plan';
import type { Net } from './net';
import { along, BALLAST, spot, type Track } from './tracks';

const TROUGH: Stuff = { kind: 'concrete', colour: 0x9a9589, rough: 0.92 };
const RUST: Stuff = { kind: 'rust', colour: 0x6b4630, rough: 0.9 };
const WOOD: Stuff = { kind: 'wood', colour: 0x4b4036, rough: 0.9 };
/** Metres from the bridge up to which any of it is laid. */
const HERE = 320;
const STEP = 6;

type Making = Generator<void, void>;
export function* beside(f: Form, tracks: readonly Track[], net: Net, land: HeightAt): Making {
	f.place = null;
	const here = spot();
	/** The place `off` metres to the right of a track, or null where another one is in the way. */
	const free = (n: number, d: number, off: number, room: number): Pt | null => {
		along(tracks[n]!, d, here);
		const p: Pt = [here.x - here.uz * off, here.z + here.ux * off];
		if (Math.hypot(p[0] - MIDDLE[0], p[1] - MIDDLE[1]) > HERE) return null;
		return net.near(...p, n) < room ? null : p;
	};
	const on = ([x, z]: Pt, up: number): V3 => [x, land(x, z) + BALLAST + up, z];
	for (const [n, track] of tracks.entries()) {
		if (n % 8 === 7) yield;
		if (track.long < 200) continue;
		if (n % 3 === 0) {
			let last: Pt | null = null;
			for (let d = 4; d < track.long; d += STEP) {
				const p = free(n, d, 2.05, 1.8);
				if (p && last) f.of(TROUGH).bar(on(last, 0.03), on(p, 0.03), [0, 1, 0], 0.2, 0.36);
				last = p;
			}
			continue;
		}
		// Here and there, never the same distance apart.
		for (let d = 30 + 60 * chance(n, 3); d < track.long - 20; d += 70 + 150 * chance(n, d)) {
			const [p, q] = [free(n, d, 2.0, 1.7), free(n, d + 15, 2.12, 1.7)];
			if (p && q) {
				f.of(RUST).bar(on(p, 0.07), on(q, 0.07), [0, 1, 0], 0.15, 0.07);
				f.bar(on(p, 0.01), on(q, 0.01), [0, 1, 0], 0.02, 0.13);
			}
			const heap = free(n, d + 24, 2.9, 2.6);
			if (!heap) continue;
			const [ux, uz] = [here.ux, here.uz];
			f.of(WOOD);
			for (let k = 0; k < 9; k++) {
				const [row, high] = [k % 3, Math.floor(k / 3)];
				const side = (row - 1) * 0.3 + 0.05 * chance(k, n);
				const m: Pt = [heap[0] - uz * side, heap[1] + ux * side];
				const [a, b] = [-1.3 + 0.12 * chance(k, 5), 1.3 - 0.12 * chance(k, 6)];
				f.bar(
					on([m[0] + ux * a, m[1] + uz * a], 0.08 + high * 0.17),
					on([m[0] + ux * b, m[1] + uz * b], 0.08 + high * 0.17),
					...([[0, 1, 0], 0.16, 0.25] as const)
				);
			}
		}
	}
}
