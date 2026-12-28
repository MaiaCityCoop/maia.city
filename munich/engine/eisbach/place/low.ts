// What grows low: nettles, seedlings and grass along the kerb, ivy on the ground and over the walls,
// and the wire that hangs between the posts of the fence.
import { eastAt, FENCE, landAt, WALL, westAt, ZERO } from '../plan';
import type { HueName } from './leaves';
import { add, Dice, mix, noise, unit, type V3 } from './dice';
import type { Layer } from './layers';
import type { Wood } from './trees';

type Low = { layer: Layer; hue: HueName; size: [number, number]; up: number; dim?: number };
const NETTLE: Low = { layer: 'nettle', hue: 'herb', size: [0.3, 0.7], up: 1, dim: 0.6 };
const SEEDLING: Low = { layer: 'hornbeam', hue: 'beech', size: [0.25, 0.5], up: 0.45, dim: 0.6 };
const TUFT: Low = { layer: 'grass', hue: 'grass', size: [0.22, 0.5], up: 1 };
const IVY: Low = { layer: 'ivy', hue: 'ivy', size: [0.4, 0.8], up: 0.25 };

/** Low plants on the ground: `up` 1 stands, 0 lies. */
function low(wood: Wood, x: number, z: number, kind: Low, dice: Dice): void {
	const a = dice.next() * 6.283;
	const flat: V3 = [Math.cos(a), 0, Math.sin(a)];
	const along = unit(add([flat[0], 0, flat[2]], [0, 1, 0], kind.up * 4));
	const face = unit(add([-flat[0] * kind.up, 1 - kind.up, -flat[2] * kind.up], [0, 1, 0], 0.05));
	const at: V3 = [x, landAt(x, z) - 0.03 + (1 - kind.up) * 0.07, z];
	const size = mix(kind.size[0], kind.size[1], dice.next());
	wood.cards.put(
		{
			...{ at, along, face, size, layer: kind.layer, hue: kind.hue },
			...{ loose: kind.up * 0.5, dim: kind.dim }
		},
		dice
	);
}

function ground(wood: Wood, dice: Dice): void {
	for (let i = 0; i < 2600; i++) {
		const east = dice.next() < 0.7;
		const z = mix(-680, -732, dice.next());
		const far = 0.45 + 12 * dice.next() ** 1.7;
		const x = east ? eastAt(z) + far : westAt(z) - far;
		// Nothing grows where a hundred people stand every day.
		const trodden = z > -690 ? (east ? 3 : 9) : 0.7;
		const patch = noise(x * 0.4 + 9, z * 0.4);
		if (far < trodden * (0.7 + 0.6 * patch) || patch < 0.36) continue;
		if (!east && far > 4 && patch < 0.62) continue;
		low(wood, x, z, patch > 0.58 ? IVY : dice.pick([NETTLE, SEEDLING, SEEDLING, TUFT]), dice);
	}
}

/** Behind the wire it is green down to the ground, dim and dense: one never sees the soil there. */
function hem(wood: Wood, dice: Dice): void {
	for (let i = 0; i < 230; i++) {
		const z = mix(-688.5, -738, (i + dice.next()) / 230);
		const x = eastAt(z) + 2.1 + 2.6 * dice.next();
		const y = landAt(x, z) - 0.15 + 1.3 * dice.next() ** 1.4;
		const along = unit([dice.swing() * 0.5 - 0.2, 1, dice.swing() * 0.6]);
		const face = unit([-1, 0.25 + 0.4 * dice.next(), dice.swing() * 0.8]);
		const [layer, hue] = dice.pick([
			['thick', 'hornbeam'],
			['mass', 'beech'],
			['nettle', 'herb']
		] as const);
		const size = 0.7 + 0.6 * dice.next();
		wood.cards.put({ at: [x, y, z], along, face, size, layer, hue, loose: 0.3, dim: 0.5 }, dice);
	}
}

/** Ivy that hangs over the top of the walls and climbs the abutment. */
function climbing(wood: Wood, dice: Dice): void {
	for (let i = 0; i < 150; i++) {
		const t = dice.next() ** 1.5;
		const z = mix(-667.2, -675.5, t);
		const x = eastAt(z) - 0.05;
		const y = ZERO + WALL.top + 0.15 - 1.9 * dice.next() ** 1.6 * (1 - t);
		const along = unit([-0.05, dice.next() < 0.65 ? -1 : 0.5, dice.swing() * 0.7]);
		wood.cards.put(
			{
				...{ at: [x, y, z], along, face: unit([-1, 0.25, dice.swing() * 0.2]) },
				...{ size: 0.35 + 0.35 * dice.next(), layer: 'ivy', hue: 'ivy', loose: 0.2 }
			},
			dice
		);
	}
}

/** Chain link between the posts of the fence; one card for every metre and a half. */
function wire(wood: Wood, dice: Dice): void {
	FENCE.slice(1).forEach(([bx, bz], i) => {
		const [ax, az] = FENCE[i]!;
		const long = Math.hypot(bx - ax, bz - az);
		const n = Math.round(long / 1.7);
		for (let k = 0; k < n; k++) {
			const t = (k + 0.5) / n;
			const [x, z] = [mix(ax, bx, t), mix(az, bz, t)];
			wood.cards.put(
				{
					at: [x, landAt(x, z) + 0.03, z],
					along: [0, 1, 0],
					face: unit([(az - bz) / long, 0, (bx - ax) / long]),
					...{ size: 1.7, layer: 'wire', hue: 'wire', loose: 0 }
				},
				dice
			);
		}
	});
}

/** Leaves in the air: in November there is always one coming down somewhere. */
function falling(wood: Wood, dice: Dice): void {
	for (let i = 0; i < 90; i++) {
		const [x, z] = [mix(893, 928, dice.next()), mix(-672, -725, dice.next())];
		const falls = 7 + 6 * dice.next();
		const face = unit([dice.swing(), 0.6, dice.swing()]);
		const along = unit([face[1], -face[0], 0.001]);
		const at: V3 = [x, landAt(x, z) + falls - 0.6, z];
		const size = 0.1 + 0.05 * dice.next();
		const hue = dice.pick(['maple', 'beech', 'chestnut'] as const);
		wood.cards.put({ at, along, face, size, layer: 'maple', hue, loose: 0, falls }, dice);
	}
}

export function lowPlants(wood: Wood): void {
	ground(wood, new Dice(303));
	hem(wood, new Dice(309));
	climbing(wood, new Dice(304));
	wire(wood, new Dice(305));
	falling(wood, new Dice(308));
}
