// Large umbrellas over the terrace, the flags at the water, and the tables and chairs under them.
// On a wet day the umbrellas are folded and the chairs stand in stacks; in winter all of it is
// taken in.
import { Group, Mesh, Vector3 } from 'three';
import { chance } from '../../people/random';
import type { Frame } from '../../part';
import { off } from '../../render/off';
import { floorAt, SLABS } from './floor';
import { type Item, Lot } from './lots';
import { Mould, type V2, type V3 } from './mould';
import { half, inside, place, room, SERVED, SETS, TABLE } from './plan';
import { TERRACE } from './site';
import { built, cloth, lozenges, painted } from './skins';

/** Four metres square on a mast of 3.1 m; every panel sags a little between its ribs. */
export function umbrella(): { roof: Mould; mast: Mould } {
	const [roof, mast] = [new Mould(), new Mould()];
	const [edge, eaves, top] = [2, 2.34, 3.06];
	/** A point of the square's rim, once round for `a` from 0 to 8. */
	const rim = (a: number): V2 => {
		const k = Math.floor(a);
		const f = a - k;
		const c: V2[] = [
			[1, 0],
			[1, 1],
			[0, 1],
			[-1, 1],
			[-1, 0],
			[-1, -1],
			[0, -1],
			[1, -1]
		];
		const [p, q] = [c[k % 8]!, c[(k + 1) % 8]!];
		return [(p[0] + (q[0] - p[0]) * f) * edge, (p[1] + (q[1] - p[1]) * f) * edge];
	};
	const at = (a: number, t: number): V3 => {
		const [x, z] = rim(a);
		const sag = Math.sin((a % 1) * Math.PI) * 0.09 * t * (1.2 - t);
		return [x * t, top - (top - eaves) * t ** 1.12 - sag, z * t];
	};
	const [parts, rows] = [4, 4];
	for (let i = 0; i < 8 * parts; i++) {
		const [a, b] = [i / parts, (i + 1) / parts];
		// Ribs shade the cloth beside them.
		const shades = [i % parts ? 1 : 0.82, (i + 1) % parts ? 1 : 0.82] as const;
		for (let k = 0; k < rows; k++) {
			const [s, t] = [k / rows, (k + 1) / rows];
			roof.quad(at(b, t), at(a, t), at(a, s), at(b, s), [
				...[shades[1], shades[0]],
				...[shades[0], shades[1]]
			]);
		}
		const [p, q] = [at(a, 1), at(b, 1)];
		roof.quad([q[0], q[1] - 0.17, q[2]], [p[0], p[1] - 0.17, p[2]], p, q);
	}
	mast.tint = [0.42, 0.27, 0.14];
	mast.tube([[0, 0, 0] as V3, [0, top + 0.06, 0]], 0.032, 8);
	for (let i = 0; i < 8; i++) {
		const [out, up] = [at(i, 0.98), at(i, 0.03)];
		mast.tube([[out[0], out[1] - 0.03, out[2]] as V3, [up[0], up[1] - 0.05, up[2]]], 0.012, 4);
		const half2 = at(i, 0.5);
		mast.tube([[half2[0], half2[1] - 0.04, half2[2]] as V3, [0, 2.12, 0]], 0.01, 4);
	}
	mast.tint = [0.3, 0.3, 0.29];
	mast.box([0, 0.05, 0], [0.7, 0.1, 0.7]);
	return { roof, mast };
}

/** Folded up: cloth in pleats around the mast, tied at two thirds. */
export function folded(): Mould {
	const m = new Mould();
	const rows: [number, number][] = [
		[0.92, 0.19],
		[1.1, 0.2],
		[1.75, 0.13],
		[2.1, 0.17],
		[2.7, 0.1],
		[3.08, 0.02]
	];
	const n = 20;
	const at = (i: number, k: number): V3 => {
		const [y, r] = rows[k]!;
		const wide = r * (i % 2 ? 1.12 : 0.72);
		const a = (i / n) * Math.PI * 2;
		return [Math.cos(a) * wide, y - (i % 2 ? 0.05 : 0), Math.sin(a) * wide];
	};
	for (let k = 0; k + 1 < rows.length; k++)
		for (let i = 0; i < n; i++) m.quad(at(i + 1, k), at(i, k), at(i, k + 1), at(i + 1, k + 1));
	return m;
}

/** A folding garden chair: steel frame, slats across the seat and the back. Faces -z. */
export function chair(): { wood: Mould; frame: Mould } {
	const [wood, frame] = [new Mould(), new Mould()];
	for (let i = 0; i < 6; i++) wood.box([0, 0.455, -0.17 + i * 0.066], [0.42, 0.016, 0.055]);
	for (let i = 0; i < 3; i++) wood.box([0, 0.62 + i * 0.1, 0.225 + i * 0.018], [0.42, 0.07, 0.014]);
	for (const x of [-0.215, 0.215]) {
		frame.tube([[x, 0, -0.24] as V3, [x, 0.45, 0.1], [x, 0.88, 0.27]], 0.011, 5);
		frame.tube([[x, 0, 0.26] as V3, [x, 0.45, -0.18]], 0.011, 5);
	}
	return { wood, frame };
}

/** A small table for four with a cloth that hangs over its edge. */
export function served(): { linen: Mould; legs: Mould } {
	const [linen, legs] = [new Mould(), new Mould()];
	const { high } = TABLE;
	linen.box([0, high - 0.012, 0], [1.3, 0.024, 0.8]);
	const drop = 0.2;
	const ring: V3[] = [];
	for (let i = 0; i <= 28; i++) {
		const a = (i / 28) * 4;
		const [k, f] = [Math.floor(a) % 4, a % 1];
		const c: V2[] = [
			[-0.655, 0.405],
			[0.655, 0.405],
			[0.655, -0.405],
			[-0.655, -0.405]
		];
		const [p, q] = [c[k]!, c[(k + 1) % 4]!];
		ring.push([p[0] + (q[0] - p[0]) * f, high - 0.002, p[1] + (q[1] - p[1]) * f]);
	}
	for (let i = 0; i < 28; i++) {
		const [p, q] = [ring[i]!, ring[i + 1]!];
		const low = (v: V3, n: number): V3 => {
			const out = 1 + 0.035 * (n % 2);
			return [v[0] * out, high - drop - 0.02 * (n % 3), v[2] * out];
		};
		linen.quad(low(p, i), low(q, i + 1), q, p, [0.8, 0.8, 1, 1]);
	}
	for (const x of [-0.55, 0.55])
		for (const z of [-0.32, 0.32]) legs.box([x, high / 2, z], [0.035, high, 0.035]);
	return { linen, legs };
}

const ORANGE = [0.68, 0.2, 0.035] as const;
const CREAM = [0.86, 0.79, 0.64] as const;
const BLUE = [0.032, 0.045, 0.15] as const;

/** Edge to edge over the whole terrace, orange by the walk, blue and cream towards the house. */
export function canopies(): Item[] {
	const out: Item[] = [];
	for (let i = 0; i < 5; i++)
		for (let j = 0; j < 8; j++) {
			const seed = i * 9 + j;
			const x = 1673.7 + i * 3.95 + (chance(seed, 7) - 0.5) * 0.4;
			const z = -2576.5 + j * 3.9 + (chance(seed, 8) - 0.5) * 0.4;
			if (room(x, z) < 1.6 || !inside(TERRACE, x, z)) continue;
			const luck = chance(seed, 5) + i * 0.12;
			const tint = luck < 0.62 ? ORANGE : luck < 0.88 ? BLUE : CREAM;
			// Neighbours stand at different heights, or their cloths would touch.
			const size = 0.93 + chance(seed, 9) * 0.12;
			out.push({ x, y: SLABS, z, tint, size, turn: (chance(seed, 6) - 0.5) * 0.3 });
		}
	return out;
}

function chairs(): { out: Item[]; stacked: Item[] } {
	const [out, stacked]: [Item[], Item[]] = [[], []];
	SERVED.forEach((t, i) => {
		let n = 0;
		for (const side of [-1, 1])
			for (const slot of [-0.31, 0.31]) {
				const seed = i * 8 + n;
				const [x, z] = place(t, slot, side * (0.7 + chance(seed, 3) * 0.12));
				const turn = t.turn + (side > 0 ? 0 : Math.PI) + (chance(seed, 4) - 0.5) * 0.4;
				out.push({ x, y: SLABS, z, turn });
				const [sx, sz] = place(t, half(t) + 0.3, 0);
				stacked.push({ x: sx, y: SLABS + n * 0.1, z: sz + n * 0.02, turn: t.turn + 0.1 * n });
				n++;
			}
	});
	return { out, stacked };
}

/** White and blue lozenges on three masts at the hedge, as on the photographs. */
function flags(): { poles: Mould; banners: Mould } {
	const [poles, banners] = [new Mould(), new Mould()];
	for (const [x, z] of FLAGS) {
		const y = floorAt(x, z);
		poles.tube([[x, y, z] as V3, [x, y + 7.2, z]], [0.05, 0.035], 7);
		poles.tube([[x, y + 7.1, z] as V3, [x + 0.05, y + 7.12, z + 1]], 0.015, 4);
		const [wide, high] = [5, 18];
		const first = banners.corners;
		const at = (a: number, b: number): V3 => {
			const down = b / high;
			// Hung from an arm at the top, free below: it bellies more the lower one looks.
			const sway = Math.sin(b * 0.38 + a * 0.55 + x * 3) * 0.16 * down;
			const drift = 0.35 * down * down;
			return [
				x + 0.03 + sway + drift * (a / wide),
				y + 7.05 - down * 3.6,
				z + 0.07 + (a / wide) * (0.98 - 0.12 * down) + sway * 0.5
			];
		};
		for (let j = 0; j <= high; j++)
			for (let i = 0; i <= wide; i++) {
				const [p, q, r] = [at(i, j), at(i + 0.1, j), at(i, j + 0.1)];
				const [dq, dr] = [p, p].map((o, n) => {
					const to = n ? r : q;
					return new Vector3(to[0] - o[0], to[1] - o[1], to[2] - o[2]);
				}) as [Vector3, Vector3];
				const n = dr.cross(dq).normalize();
				banners.corner(p, [n.x, n.y, n.z], [(i / wide) * 0.98, (j / high) * 3.6]);
				if (i && j) {
					const k = first + j * (wide + 1) + i;
					banners.index.push(k - wide - 2, k - 1, k, k - wide - 2, k, k - wide - 1);
				}
			}
	}
	return { poles, banners };
}
export const FLAGS: readonly V2[] = [
	[1672, -2566.4],
	[1672, -2564],
	[1677.2, -2557.6]
].map(([x, z]) => free(x!, z!));

/** The nearest spot to a wish that no table takes. */
function free(x: number, z: number): V2 {
	for (let r = 0; r < 3; r += 0.2)
		for (let a = 0; a < 12; a++) {
			const [px, pz] = [x + Math.cos(a * 0.524) * r, z + Math.sin(a * 0.524) * r];
			if (SETS.every((t) => Math.hypot(t.x - px, t.z - pz) > 1.5)) return [px, pz];
		}
	return [x, z];
}

export class Cover {
	readonly object = new Group();
	private readonly open: Lot[];
	private readonly closed: Lot[];
	private readonly fixed: Lot[];
	private readonly pole: Mesh;
	private readonly banners: Mesh;

	constructor() {
		const [sun, fold, seat, set] = [umbrella(), folded(), chair(), served()];
		const [woven, frame] = [cloth(), painted(0xffffff, 0.5)];
		const [wood, linen] = [built('oak', 0x9a6a3c, 0.5), painted(0xe8e2d3, 0.9)];
		const places = canopies();
		const plain = places.map(({ tint: _, ...rest }) => rest);
		const { out, stacked } = chairs();
		const far = 400;
		const lot = (items: Item[], what: Mould, skin: typeof woven, until = far) =>
			new Lot(items, [{ shape: what.geometry(), until }], skin);
		const steel = painted(0x2c3a32, 0.4);
		this.open = [
			lot(places, sun.roof, woven),
			lot(out, seat.wood, wood, 60),
			lot(out, seat.frame, steel, 40)
		];
		this.closed = [
			lot(places, fold, woven),
			lot(stacked, seat.wood, wood, 60),
			lot(stacked, seat.frame, steel, 40)
		];
		const tables: Item[] = SERVED.map((t) => ({ x: t.x, y: SLABS, z: t.z, turn: t.turn }));
		this.fixed = [
			lot(plain, sun.mast, frame, 120),
			lot(tables, set.linen, linen, 90),
			lot(tables, set.legs, steel, 30)
		];
		const { poles, banners } = flags();
		this.pole = new Mesh(poles.geometry(), painted(0xe6e6e2, 0.4));
		this.banners = new Mesh(banners.geometry(), lozenges());
		for (const mesh of [this.pole, this.banners]) mesh.castShadow = mesh.receiveShadow = true;
		for (const l of [...this.open, ...this.closed, ...this.fixed]) this.object.add(...l.meshes);
		this.object.add(this.pole, this.banners);
	}

	update(frame: Frame): void {
		const { season, rain, wet, hour, snow } = frame.air;
		const winter = season === 'winter' || snow > 0.2;
		const out = !winter && rain < 0.05 && wet < 0.4 && hour > 9 && hour < 23.2;
		for (const [lots, shown] of [
			[this.open, out],
			[this.closed, !out && !winter],
			[this.fixed, !winter]
		] as const)
			for (const lot of lots) lot.update(frame, shown ? 1 : -2);
		this.banners.visible = !winter;
	}

	dispose(): void {
		for (const lot of [...this.open, ...this.closed, ...this.fixed]) lot.dispose();
		off(this.pole, this.banners);
	}
}
