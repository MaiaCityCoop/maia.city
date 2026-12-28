// What stands around the tables: clipped hedges, tubs of oleander, bicycles at the fence, prams,
// the low wall of the terrace and the stone edge at the water.
import { DoubleSide, Group, Mesh, MeshStandardMaterial, type Texture } from 'three';
import type { Floor as Paving } from '../../people/floor';
import { Library } from '../../people/library';
import { chance } from '../../people/random';
import { Things } from '../../people/things';
import type { Frame } from '../../part';
import { off } from '../../render/off';
import { pause } from '../../render/queue';
import { weathered } from '../../surface';
import { LEVEL } from '../place';
import { bicycles } from './bikes';
import { floorAt, gravelAt, SLABS } from './floor';
import { growing } from './green';
import { leafy, leavesOf } from './leaves';
import { Mould, type V3 } from './mould';
import { bankLine, FRONT, TERRACE } from './site';
import { built, glowing, painted } from './skins';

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
	// The curb at the water: old stones of every length, their tops level with the gravel they hold.
	let z = FRONT.from - 14;
	for (let i = 0; z < FRONT.to + 1; i++) {
		const long = 0.3 + chance(i, 5) ** 2 * 0.8;
		const [a, b] = bankLine(z, z + long, 0.1 + chance(i, 6) * 0.1, long);
		z += long;
		if (!a || !b) continue;
		const g = 0.85 + chance(i, 7) * 0.5;
		m.tint = [g, g * (0.96 + chance(i, 10) * 0.05), g * (0.88 + chance(i, 11) * 0.1)];
		const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
		const y = Math.min(gravelAt(a[0] + 0.45, a[1]), LEVEL + 0.5) - 0.29 - chance(i, 8) * 0.05;
		const size: V3 = [Math.hypot(dx, dz) - 0.025, 0.62, 0.36 + chance(i, 9) * 0.14];
		const turn = -Math.atan2(dz, dx) + (chance(i, 12) - 0.5) * 0.07;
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
	// A hedge is a sieve: with the sun behind it even the leaves on this side glow.
	glowing(green, [1.5, 1.35, 0.5], { back: 0.8, against: 1.4, narrow: 4, clear: 0.55, own: true });
	return { green, plain: painted(0xffffff, 0.85), stone: built('sandstone', 0x857868) };
}

export class Yard {
	readonly object = new Group();
	private readonly things: Things;
	/** The bicycles' own model. */
	private readonly uniforms = { uLibrary: { value: null as Texture | null } };

	/** All that grows and stands there, one thing after the other. */
	static *grown(): Generator<void, Yard> {
		const skin = skins();
		const { leaves, dark, pots } = yield* growing();
		const hedges = yield* pause(leavesOf(leaves, leafy(skin.green)));
		return new Yard(skin, hedges, dark, pots);
	}

	private constructor(
		{ plain, stone }: ReturnType<typeof skins>,
		hedges: Mesh,
		dark: Mould,
		pots: Mould
	) {
		const library = new Library();
		const { uniforms } = this;
		const level = { lift: () => 0 } as unknown as Paving;
		this.things = new Things(bicycles(), library, level, floorAt, uniforms);
		uniforms.uLibrary.value = library.texture();
		const bodies = [
			[dark, plain],
			[pots, plain],
			[stones(), stone]
		] as const;
		for (const mesh of [
			// The bodies behind the leaves throw a shadow for all of them.
			hedges,
			...bodies.map(([what, skin]) =>
				Object.assign(new Mesh(what.geometry(), skin), { castShadow: true })
			)
		]) {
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
		this.uniforms.uLibrary.value!.dispose();
		for (const child of this.object.children) if (child instanceof Mesh) off(child);
	}
}
