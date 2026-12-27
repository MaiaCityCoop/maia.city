// What stands around the tables: clipped hedges, tubs of oleander, bicycles at the fence, prams,
// the low wall of the terrace and the stone edge at the water.
import { DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three';
import { thing, type Thing } from '../../people/catalog';
import type { Floor as Paving } from '../../people/floor';
import { Library } from '../../people/library';
import { chance } from '../../people/random';
import { Things } from '../../people/things';
import type { Frame } from '../../part';
import { weathered } from '../../surface';
import { LEVEL } from '../place';
import { floorAt, gravelAt, SLABS } from './floor';
import { greenery } from './green';
import { Mould, type V3 } from './mould';
import { SETS } from './plan';
import { bankLine, FRONT, TERRACE } from './site';
import { glowing } from './skins';
import { material } from '../../materials';

/** Rows of bicycles: at the mapped stands behind the house, and leaning before the pavilion. */
function parked(): Thing[] {
	const out: Thing[] = [];
	const paint = [0x22252a, 0x2e4a6a, 0x7d2b2a, 0x8b8f92, 0x2d5a44, 0xc9c5ba, 0x5b3f6b, 0xb06a2c];
	const row = (
		a: [number, number],
		b: [number, number],
		turn: number,
		gap: number,
		seed: number
	) => {
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		for (let i = 0; i * gap < long; i++) {
			if (chance(seed + i, 1) < 0.16) continue;
			const t = (i * gap) / long;
			const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
			const tint = paint[Math.floor(chance(seed + i, 2) * paint.length)]!;
			out.push(thing('bike', x, z, { heading: turn + (chance(seed + i, 3) - 0.5) * 0.24, tint }));
		}
	};
	row([1714.4, -2565], [1716.4, -2551], 1.4, 0.62, 100);
	row([1717, -2549], [1722.4, -2538], 1.2, 0.62, 200);
	row([1667.3, -2591], [1667.5, -2581.5], 1.5, 0.7, 300);
	return out;
}

/** Rough blocks along the terrace, and the curb that holds the gravel over the water. */
function stones(): Mould {
	const m = new Mould();
	TERRACE.forEach((a, i) => {
		const b = TERRACE[(i + 1) % TERRACE.length]!;
		// Only where the slabs end in the open, towards the lake.
		if (a[0] > 1684 && b[0] > 1684) return;
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const n = Math.round(long / 0.85);
		const turn = -Math.atan2(b[1] - a[1], b[0] - a[0]);
		for (let k = 0; k < n; k++) {
			const t = (k + 0.5) / n;
			const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
			const g = 0.8 + chance(i * 64 + k, 3) * 0.35;
			m.tint = [g, g, g];
			m.box(
				[x, SLABS - 0.27 + chance(i * 64 + k, 4) * 0.012, z],
				[long / n - 0.012, 0.62, 0.34],
				turn
			);
		}
	});
	// The curb at the water: old stones of every size, sunk to different depths.
	let z = FRONT.from - 14;
	for (let i = 0; z < FRONT.to + 1; i++) {
		const long = 0.34 + chance(i, 5) * 0.75;
		const [a, b] = bankLine(z, z + long, 0.1 + chance(i, 6) * 0.1, long);
		z += long;
		if (!a || !b) continue;
		const g = 0.7 + chance(i, 7) * 0.45;
		m.tint = [g, g * (0.96 + chance(i, 10) * 0.05), g * (0.88 + chance(i, 11) * 0.1)];
		const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
		const y = Math.min(gravelAt(a[0] + 0.45, a[1]), LEVEL + 0.5) - 0.3 - chance(i, 8) * 0.1;
		const size: V3 = [Math.hypot(dx, dz) - 0.03, 0.62, 0.24 + chance(i, 9) * 0.16];
		const turn = -Math.atan2(dz, dx) + (chance(i, 12) - 0.5) * 0.14;
		m.box([a[0] + dx / 2, y, a[1] + dz / 2], size, turn);
	}
	return m;
}

function skins() {
	const green = weathered(new MeshStandardMaterial({ roughness: 0.55, side: DoubleSide }), {
		soak: 0.25,
		film: 0.35
	});
	green.vertexColors = true;
	glowing(green, [1.2, 1.25, 0.5], { back: 0.9, against: 1.1, narrow: 4, clear: 0.12, own: true });
	const plain = weathered(new MeshStandardMaterial({ roughness: 0.85 }), { soak: 0.35 });
	plain.vertexColors = true;
	const stone = material('sandstone', { map: 'box', colour: 0x9d978b });
	stone.vertexColors = true;
	return { green, plain, stone };
}

export class Yard {
	readonly object = new Group();
	private readonly things: Things;

	constructor() {
		const library = new Library();
		const uniforms = { uLibrary: { value: null as unknown } };
		const level = { lift: () => 0 } as unknown as Paving;
		const near = parked().filter((t) => SETS.every((s) => Math.hypot(s.x - t.x, s.z - t.z) > 1.7));
		this.things = new Things(near, library, level, floorAt, uniforms);
		uniforms.uLibrary.value = library.texture();
		const { leaves, dark, pots } = greenery();
		const { green, plain, stone } = skins();
		for (const [what, skin] of [
			[leaves, green],
			[dark, plain],
			[pots, plain],
			[stones(), stone]
		] as const) {
			const mesh = new Mesh(what.geometry(), skin);
			// The bodies behind the leaves throw a shadow for all of them.
			mesh.castShadow = what !== leaves;
			mesh.receiveShadow = true;
			mesh.matrixAutoUpdate = false;
			this.object.add(mesh);
		}
		this.object.add(this.things.object);
	}

	update(frame: Frame): void {
		this.things.update(frame);
	}

	dispose(): void {
		this.things.dispose();
		for (const child of this.object.children) if (child instanceof Mesh) child.geometry.dispose();
	}
}
