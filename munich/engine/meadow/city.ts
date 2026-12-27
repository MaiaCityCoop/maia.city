// The city's own ground answers here: engine/ground bakes a coarse map of the centre that tells
// how much of every 1.25 metres is lawn and how far the next kerb is (ground/plan/field.ts). That
// is enough for blades that keep off the pavement and for the yellow stripe people walk beside it.
//
//   const meadow = buildMeadow({ green: groundGreen(arrays.field, trees), height });
//   meadow.onGreen(groundMaterial, 'IS_GREEN ? 1.0 : 0.0');
import { CORE } from '../../city/geo';
import { FIELD, NEAR_EDGE } from '../ground/kinds';
import { bare, type GreenAt, REACH } from './contract';
import { byTrunk, smooth, Spots } from './spots';

/** Where a tree stands, and how far its crown reaches. */
export type Shade = { x: number; z: number; wide: number; tall: number };

const { size, step, steps } = FIELD;
const ALL = size * size;
/** Mowers drive the long way, and the old town's lawns lie the way its streets do. */
const WAY = 0.4;

const crown = (d: number, reach: number) => 0.8 * smooth(reach, reach * 0.35, d);

export function groundGreen(field: Uint8Array, trees: readonly Shade[] = []): GreenAt {
	const share = (i: number, j: number): number =>
		i < 0 || j < 0 || i >= size || j >= size
			? 0
			: Math.min((field[ALL + j * size + i]! * steps[1]) / 255, 1);
	/** Metres from a cell's middle to the lawn's border, positive on the lawn. A cell that is part
	 * lawn holds the border itself, and how much of it is lawn tells where. */
	const border = (i: number, j: number): number => {
		const own = share(i, j);
		const on = own >= 0.5;
		let near: number = own > 0.02 && own < 0.98 ? Math.abs(own - 0.5) * step : REACH;
		for (let b = -2; b <= 2; b++)
			for (let a = -2; a <= 2; a++) {
				const there = share(i + a, j + b);
				if (on ? there > 0.98 : there < 0.02) continue;
				const far = Math.hypot(a, b) * step;
				if (far) near = Math.min(near, far + (on ? there - 0.5 : 0.5 - there) * step);
			}
		return on ? near : -near;
	};
	/** Between the middles of four cells everything runs evenly. */
	const even = (x: number, z: number, of: (i: number, j: number) => number): number => {
		const [u, v] = [(x - CORE.minX) / step - 0.5, (z - CORE.minZ) / step - 0.5];
		const [i, j] = [Math.floor(u), Math.floor(v)];
		const [f, g] = [u - i, v - j];
		return (
			(of(i, j) * (1 - f) + of(i + 1, j) * f) * (1 - g) +
			(of(i, j + 1) * (1 - f) + of(i + 1, j + 1) * f) * g
		);
	};
	const kerb = (i: number, j: number): number =>
		i < 0 || j < 0 || i >= size || j >= size
			? NEAR_EDGE
			: (Math.min(field[ALL * 2 + j * size + i]! * steps[2], 255) / 255) * NEAR_EDGE;
	const trunks = new Spots(
		trees.map((t) => [t.x, t.z, t.tall * 0.013 + 0.1] as const),
		3
	);
	const crowns = new Spots(
		trees.map((t) => [t.x, t.z, t.wide / 2] as const),
		12
	);
	return (x, z, out) => {
		bare(out);
		out.edge = Math.min(Math.max(even(x, z, border), -REACH), REACH);
		if (out.edge <= -REACH) return out;
		// Shoes and dogs keep to the kerb, here more and there less.
		const some =
			0.5 + 0.5 * Math.sin(x * 0.31 + 2 * Math.sin(z * 0.17)) * Math.sin(z * 0.27 + x * 0.05);
		const beside = 0.45 * smooth(1.3, 0.1, even(x, z, kerb)) * (0.35 + some);
		out.wear = Math.max(beside, trunks.most(x, z, byTrunk));
		out.shade = crowns.most(x, z, crown);
		// Only a lawn wide enough for the big machine shows its lines.
		out.mow = out.edge > REACH * 0.99 && out.shade < 0.2 ? WAY : null;
		return out;
	};
}
