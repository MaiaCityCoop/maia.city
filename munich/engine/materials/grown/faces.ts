// What a stone's face went through before it was laid or since: split with a hammer, flaked by
// frost, or full of holes from the day it grew.
import { dice, type Field, lean, type Loom, mix, step } from './field';
import type { Laid } from './layout';

/** A face struck off with a hammer: broad tilted planes, and terraces where one layer of the stone
 * broke off and left the lip of the next. Size in metres of a plane; metres, about -deep to deep. */
export function broken(loom: Loom, size: number, deep: number, long: number): Field {
	const bend = [0, 1].map(() => loom.noise(size * 0.4, { octaves: 5, gain: 0.55 }));
	const cells = loom.cells(size, { long });
	const seed = loom.next();
	const planes = loom.moved(
		loom.field((i) => {
			const n = cells.id[i]!;
			const [gx, gy] = [lean(n, 1, seed), lean(n, 2, seed)];
			const soft = step(0, size * 0.12, cells.border[i]!);
			return (lean(n, 0, seed) * 0.5 + (cells.right[i]! * gx + cells.down[i]! * gy) / size) * soft;
		}),
		bend[0]!,
		bend[1]!,
		size * 0.25
	);
	const layers = loom.moved(
		loom.noise(size * 1.1, { octaves: 2, gain: 0.35, long: long * 0.6 }),
		bend[1]!,
		bend[0]!,
		size * 0.035
	);
	const where = loom.noise(size * 1.3, { octaves: 2, long });
	const lumps = loom.noise(size * 0.16, { octaves: 5, gain: 0.68 });
	const grain = loom.noise(loom.texel * 5, { octaves: 2, gain: 0.8 });
	return loom.field((i) => {
		const f = layers[i]! * 0.9 + 0.35;
		const whole = Math.floor(f);
		// Most of a layer lies flat and ends in a steep lip, but not everywhere.
		const lip = mix(f, whole + step(0.86, 1, f - whole), step(-0.3, 0.5, where[i]!));
		return (planes[i]! * 0.9 + lip * 0.6 + lumps[i]! * 0.09 + grain[i]! * 0.022) * deep;
	});
}

/** Where frost took the skin off a stone: 0 sound to 1 gone, in ragged layers; some stones lost much
 * and most nothing. */
export function spalled(loom: Loom, { id, edge }: Laid, much: number): Field {
	const seed = loom.next();
	const lumps = loom.noise(0.055, { octaves: 4, gain: 0.55, long: 0.5 });
	const bend = [0, 1].map(() => loom.noise(0.06, { octaves: 3 }));
	const folds = loom.moved(
		loom.noise(0.034, { octaves: 3, gain: 0.6, long: 0.4 }),
		bend[0]!,
		bend[1]!,
		0.014
	);
	return loom.field((i) => {
		const ill = dice(id[i]!, 4, seed) < much ? 0.45 + dice(id[i]!, 5, seed) * 0.75 : 0.1;
		const where = step(0.95 - ill, 1.55 - ill, lumps[i]! * 0.55 + 0.6 - edge[i]! * 5);
		return where * (0.55 + 0.45 * step(0.7, -0.5, folds[i]!));
	});
}

/** Holes that lime left where moss had been: a share of the face, drawn out level. */
export function pitted(loom: Loom, much: number): Field {
	const wide = loom.noise(0.16, { octaves: 3, long: 0.7 });
	const holes = loom.noise(0.024, { octaves: 4, gain: 0.7, long: 0.6 });
	const line = 1.25 - much * 2.4;
	return loom.field((i) => step(line, line + 0.5, holes[i]! + wide[i]! * 0.5));
}

/** Shells that came off under the hammer, mostly at the lower edge: 0 where the face stands, up to 1
 * where it broke back. A shell has an arched rim, deep under it, and runs out towards the edge. */
export function struck(loom: Loom, { id, u, v }: Laid, much: number): Field {
	const seed = loom.next();
	const wander = loom.noise(0.22, { octaves: 6, gain: 0.55, long: 0.5 });
	const out = new Float32Array(id.length);
	for (let shell = 0; shell < 4; shell++)
		for (let i = 0; i < out.length; i++) {
			const n = id[i]! * 4 + shell;
			if (dice(n, 1, seed) > much) continue;
			const wide = 0.25 + dice(n, 3, seed) * 0.6;
			const top = 0.95 - dice(n, 4, seed) ** 2 * 1.3;
			const from = (u[i]! - lean(n, 2, seed)) / wide;
			const inside = v[i]! - top - (1 - top) * from * from * 0.9 - wander[i]! * 0.16;
			if (inside <= 0) continue;
			const deep = step(0, 0.09, inside) * mix(1, 0.4, step(0, 0.7, inside));
			out[i] = Math.max(out[i]!, deep * (0.4 + dice(n, 5, seed) * 0.6));
		}
	return out;
}
