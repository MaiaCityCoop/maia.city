// The gravel of the beer garden and the slabs of the terrace, laid a finger over the lake's own
// ground, and the leaves that lie on gravel and tables.
import {
	BufferAttribute,
	BufferGeometry,
	Float32BufferAttribute,
	Group,
	Mesh,
	type MeshStandardMaterial
} from 'three';
import type { Pt } from '../../../city/geo';
import { chance } from '../../people/random';
import type { Frame } from '../../part';
import { toBank } from '../place';
import { floorAt, gravelAt, SLABS } from './floor';
import { type Item, Lot } from './lots';
import { Mould } from './mould';
import { inside, place, SETS, TABLE } from './plan';
import { TERRACE } from './site';
import { gravel } from './gravel';
import { dappled, leafy } from './dapple';
import { built, leaves } from './skins';
import { GARDEN_TREES } from './trees';

/** What feet have kept free of grass: the garden, the ways around the house, the bank. */
const TRODDEN: readonly Pt[] = [
	[1650, -2596],
	[1668.5, -2597],
	[1669.2, -2579],
	[1671, -2578.5],
	[1690, -2578.5],
	[1690, -2536],
	[1713, -2542],
	[1723, -2540],
	[1722, -2505],
	[1708, -2503],
	[1690, -2504.5],
	[1676, -2503.5],
	[1655, -2502],
	[1636, -2503],
	[1636, -2520],
	[1650, -2545]
];
function toEdge(x: number, z: number): number {
	let least = 99;
	TRODDEN.forEach((a, i) => {
		const b = TRODDEN[(i + 1) % TRODDEN.length]!;
		const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
		const t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz);
		const k = Math.min(Math.max(t, 0), 1);
		least = Math.min(least, Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k));
	});
	return inside(TRODDEN, x, z) ? least : -least;
}

/** A sheet of points half a metre apart; `rim` runs from 0 at its ragged edge to 1 inside. */
function sheet(): BufferGeometry {
	const step = 0.75;
	const [x0, z0, x1, z1] = [1636, -2597, 1723, -2502];
	const [w, h] = [Math.round((x1 - x0) / step) + 1, Math.round((z1 - z0) / step) + 1];
	const at = new Float32Array(w * h * 3);
	const rim = new Float32Array(w * h);
	const index: number[] = [];
	for (let j = 0; j < h; j++)
		for (let i = 0; i < w; i++) {
			const [x, z] = [x0 + i * step, z0 + j * step];
			const k = j * w + i;
			at.set([x, gravelAt(x, z), z], k * 3);
			rim[k] = Math.min(toEdge(x, z) / 1.6, (toBank(x, z) - 0.25) / 0.5, 1.2);
			if (!i || !j) continue;
			const four = [k - w - 1, k - 1, k, k - w];
			if (four.every((c) => rim[c]! < -0.4)) continue;
			index.push(four[0]!, four[1]!, four[2]!, four[0]!, four[2]!, four[3]!);
		}
	const g = new BufferGeometry();
	g.setAttribute('position', new BufferAttribute(at, 3));
	g.setAttribute('rim', new BufferAttribute(rim, 1));
	g.setIndex(index);
	g.computeVertexNormals();
	return g;
}

function terrace(): BufferGeometry {
	const m = new Mould();
	const y = SLABS;
	const ring = [...TERRACE];
	const first = m.corners;
	for (const [x, z] of ring) m.corner([x, y, z], [0, 1, 0], [x, z]);
	for (let i = 1; i + 1 < ring.length; i++) m.index.push(first, first + i + 1, first + i);
	ring.forEach((a, i) => {
		const b = ring[(i + 1) % ring.length]!;
		m.quad([b[0], y - 1, b[1]], [a[0], y - 1, a[1]], [a[0], y, a[1]], [b[0], y, b[1]]);
	});
	return m.geometry();
}

/** One dry leaflet, bent along its rib. */
function leaflet(): BufferGeometry {
	const g = new BufferGeometry();
	const [a, b, c] = [0.5, 0.17, 0.09];
	const p = [-a, 0, 0, -0.1, c, b, -0.1, c, -b, 0.18, c, b * 0.92, 0.18, c, -b * 0.92];
	g.setAttribute('position', new Float32BufferAttribute([...p, a, 0.02, 0, 0, 0.01, 0], 3));
	g.setIndex([0, 1, 6, 0, 6, 2, 1, 3, 6, 6, 4, 2, 3, 5, 6, 6, 5, 4]);
	g.computeVertexNormals();
	const white = new Float32Array(21).fill(1);
	g.setAttribute('color', new BufferAttribute(white, 3));
	return g;
}

const BROWNS = [
	[0.16, 0.085, 0.03],
	[0.24, 0.14, 0.05],
	[0.2, 0.17, 0.05],
	[0.12, 0.14, 0.04],
	[0.09, 0.055, 0.025]
] as const;

/** Leaves fall all summer under chestnuts: most on the ground, some on every table. */
function fallen(): Item[] {
	const out: Item[] = [];
	const add = (x: number, y: number, z: number, seed: number) => {
		const [r, g, b] = BROWNS[Math.floor(chance(seed, 3) * BROWNS.length)]!;
		const size = 0.045 + chance(seed, 4) * 0.075;
		out.push({
			...{ x, y, z, size, turn: chance(seed, 5) * 6.28, tint: [r, g, b] },
			lean: (chance(seed, 6) - 0.5) * 0.7
		});
	};
	GARDEN_TREES.forEach((t, i) => {
		for (let k = 0; k < 230; k++) {
			const seed = 700000 + i * 512 + k;
			const [a, r] = [chance(seed, 1) * 6.28, Math.sqrt(chance(seed, 2)) * t.wide * 0.62];
			const [x, z] = [t.x + Math.cos(a) * r, t.z + Math.sin(a) * r];
			if (toBank(x, z) > 0.4) add(x, floorAt(x, z) + 0.004, z, seed);
		}
	});
	SETS.forEach((t, i) => {
		const under = GARDEN_TREES.some((o) => Math.hypot(o.x - t.x, o.z - t.z) < o.wide * 0.6);
		const many = under ? 5 : 1;
		for (let k = 0; k < many; k++) {
			const seed = 900000 + i * 16 + k;
			const at = [(chance(seed, 1) - 0.5) * 2.1, (chance(seed, 2) - 0.5) * 0.64] as const;
			const [x, z] = place(t, ...at);
			add(x, floorAt(t.x, t.z) + TABLE.high + 0.003, z, seed);
		}
	});
	return out;
}

export class Floor {
	readonly object = new Group();
	private readonly litter: Lot;
	private readonly skins: MeshStandardMaterial[];

	constructor() {
		this.skins = [gravel(), dappled(built('slabs', 0xb1a898))];
		const [stones, slabs] = [new Mesh(sheet(), this.skins[0]), new Mesh(terrace(), this.skins[1])];
		stones.receiveShadow = slabs.receiveShadow = true;
		this.litter = new Lot(fallen(), [{ shape: leaflet(), until: 26 }], leaves(), { cast: false });
		this.object.add(stones, slabs, ...this.litter.meshes);
	}

	update(frame: Frame): void {
		leafy.value = { winter: 0, spring: 0.85, summer: 1, autumn: 0.9 }[frame.air.season];
		this.litter.meshes[0]!.visible = frame.air.snow < 0.5;
		this.litter.update(frame);
	}

	dispose(): void {
		for (const child of this.object.children) if (child instanceof Mesh) child.geometry.dispose();
		for (const skin of this.skins) skin.dispose();
	}
}
