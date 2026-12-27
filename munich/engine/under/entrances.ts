// The ways in from the street: a low granite wall round the stairs, a rail on it, the U or the S on
// its post and the station's name. Until the ground has real holes, an unseen sheet over each
// opening keeps the pavement away from it, so one looks down the stairs that were drawn before.
import {
	BufferAttribute,
	BufferGeometry,
	Group,
	Mesh,
	MeshBasicMaterial,
	MeshStandardMaterial,
	type Vector3
} from 'three';
import type { HeightAt } from '../../city/height';
import type { V2, V3 } from '../rooms/contract';
import { joined, Sheet } from '../rooms/shapes';
import { weathered } from '../surface';
import type { Ways } from './data';
import type { Entrance, Plan } from './plan';
import { signAtlas, signUv, stationOf } from './boards';
import { FOOT, POST, postOf, THICK, WALL } from './rims';
import { beam, pipe } from './stations/parapets';

/**
 * Metres from the eye within which one looks down the stairs, and those within which a station is
 * made ready. Whoever flies high above the city needs neither.
 */
const [SEES, SOON] = [45, 80];

type Way = { entrance: Entrance; plan: Plan; floor: number; ring: V2[] };

export const GRANITE = {
	colour: /* glsl */ `
		float fleck = cityHash(floor(vCity.xy * 260.0) + floor(vCity.z * 260.0));
		float near = 1.0 - smoothstep(0.002, 0.008, fwidth(vCity.y));
		diffuseColor.rgb *= mix(1.0, 0.66 + 0.68 * fleck, near) * (0.9 + 0.2 * cityNoise(vCity.xz * 1.7 + vCity.y));
		// Splashes and soles have darkened its foot.
		diffuseColor.rgb *= 0.78 + 0.22 * cityNoise(vec2(vCity.x + vCity.z, vCity.y) * 5.0);`
};

export class Entrances {
	readonly object = new Group();
	private readonly sheets = new Group();
	readonly list: Way[];
	private readonly holes: Mesh[] = [];
	private readonly owned: { dispose(): void }[] = [];

	constructor(ways: Ways, height: HeightAt) {
		this.object.name = 'ways in';
		this.sheets.renderOrder = -10;
		this.object.add(this.sheets);
		this.list = ways.plans.flatMap((plan) =>
			plan.entrances.map(
				(entrance): Way => ({
					...{ entrance, plan },
					floor: ways.floors.findIndex((f) => f.name === plan.wells[entrance.well]!.from),
					ring: entrance.ring.map((p): V2 => [p[0], p[1]])
				})
			)
		);
		this.build(ways, height);
		this.cover(height);
	}

	private build(ways: Ways, height: HeightAt): void {
		const [stone, signs] = [new Sheet(), new Sheet()];
		const steel: BufferGeometry[] = [];
		for (const { entrance: e, plan, ring } of this.list) {
			// In a house the map draws, its owner decides how the stairs look.
			if (e.indoors) continue;
			const [tl, tr, br, bl] = ring as [V2, V2, V2, V2];
			const top = e.y + WALL;
			const low = Math.min(...ring.map(([x, z]) => height(x, z))) - FOOT;
			for (const [a, b] of [
				[tr, br],
				[br, bl],
				[bl, tl]
			] as const) {
				beam(stone, a, b, [low, top], THICK);
				const [p, q]: [V3, V3] = [
					[a[0], top + 0.1, a[1]],
					[b[0], top + 0.1, b[1]]
				];
				steel.push(pipe(p, q, 0.024));
			}
			this.sign(e, plan, ways, [tl, tr, br, bl], top, steel, signs);
		}
		const granite = weathered(new MeshStandardMaterial({ color: 0x8d8b86, roughness: 0.78 }), {
			colour: GRANITE.colour
		});
		const metal = weathered(
			new MeshStandardMaterial({ color: 0xb4b6b8, roughness: 0.34, metalness: 1 }),
			{
				soak: 0
			}
		);
		const glowing = weathered(new MeshStandardMaterial({ map: signAtlas(ways), roughness: 0.3 }), {
			...{ soak: 0, snow: false },
			// Lit from inside from the dusk on.
			glow: 'totalEmissiveRadiance += diffuseColor.rgb * (0.02 + 1.3 * uNight);'
		});
		for (const [g, m] of [
			[stone.geometry(), granite],
			[joined(steel), metal],
			[signs.geometry(), glowing]
		] as const) {
			const mesh = new Mesh(g, m);
			mesh.castShadow = mesh.receiveShadow = true;
			mesh.matrixAutoUpdate = false;
			this.object.add(mesh);
			this.owned.push(g, m);
		}
	}

	/** The post with the letters at the top step, and the name on the wall's far side. */
	private sign(
		e: Entrance,
		plan: Plan,
		ways: Ways,
		[, , br, bl]: [V2, V2, V2, V2],
		top: number,
		steel: BufferGeometry[],
		signs: Sheet
	): void {
		const station = stationOf(ways, plan.folder);
		const [dx, dz] = e.down;
		const right: V2 = [-dz, dx];
		const foot = postOf(e);
		steel.push(pipe([foot[0], e.y - 0.3, foot[1]], [foot[0], e.y + POST, foot[1]], 0.045));
		let y = e.y + POST;
		for (const system of ['s', 'u'] as const) {
			if (!station[system].length) continue;
			cube(signs, [foot[0], y, foot[1]], 0.62, [dx, dz], signUv(system));
			y += 0.7;
		}
		const uv = signUv(plan.folder);
		// Read from outside: its left lies at the corner on the reader's left, who looks up the stairs.
		const long = Math.min(Math.hypot(bl[0] - br[0], bl[1] - br[1]) - 0.1, 2.6);
		const m: V2 = [
			(bl[0] + br[0]) / 2 + dx * (THICK + 0.012),
			(bl[1] + br[1]) / 2 + dz * (THICK + 0.012)
		];
		const at = (s: number): V2 => [m[0] + right[0] * s * -1, m[1] + right[1] * s * -1];
		plate(signs, at(-long / 2), at(long / 2), [top - 0.16 - long / 8, top - 0.16], uv);
	}

	private cover(height: HeightAt): void {
		const unseen = new MeshBasicMaterial({ colorWrite: false });
		this.owned.push(unseen);
		for (const { ring, entrance } of this.list) {
			const [tl, tr, br, bl] = ring as [V2, V2, V2, V2];
			const rows = 8;
			const pos: number[] = [];
			const index: number[] = [];
			for (let i = 0; i <= rows; i++) {
				const t = i / rows;
				for (const [a, b] of [
					[tl, bl],
					[tr, br]
				] as const) {
					const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
					pos.push(x, Math.max(height(x, z), entrance.y - 0.2) + 0.05, z);
				}
				if (i === rows) continue;
				const k = i * 2;
				index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k, k + 2, k + 1, k + 1, k + 2, k + 3);
			}
			const g = new BufferGeometry();
			g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
			g.setIndex(index);
			const mesh = new Mesh(g, unseen);
			mesh.matrixAutoUpdate = false;
			mesh.visible = false;
			this.holes.push(mesh);
			this.sheets.add(mesh);
			this.owned.push(g);
		}
	}

	/** Metres to the middle of a way in. */
	private far(i: number, eye: Vector3): number {
		const { ring } = this.list[i]!;
		const [x, z] = [(ring[0]![0] + ring[2]![0]) / 2, (ring[0]![1] + ring[2]![1]) / 2];
		return Math.hypot(eye.x - x, eye.z - z);
	}

	/**
	 * Opens the sheets one looks at from above; `open` tells whether the floor below can be shown,
	 * `prepare` gets one ready that is still some steps away.
	 */
	look(eye: Vector3, open: (floor: number) => boolean, prepare: (floor: number) => void): void {
		for (let i = 0; i < this.list.length; i++) {
			const { entrance, floor } = this.list[i]!;
			const far = Math.max(this.far(i, eye), eye.y - entrance.y);
			const seen = eye.y > entrance.y + 0.06 && !entrance.indoors;
			if (seen && far < SOON) prepare(floor);
			this.holes[i]!.visible = seen && far < SEES && open(floor);
		}
	}

	/**
	 * What the ears and the skin notice before the eyes: `warm` air that rises from the stairs, 0 to
	 * 1, and how much of the city's sound has given way to the `echo` of the hall. For the sound.
	 */
	cue(eye: Vector3, out: { warm: number; echo: number }): void {
		out.warm = out.echo = 0;
		for (let i = 0; i < this.list.length; i++) {
			const { entrance } = this.list[i]!;
			const far = this.far(i, eye);
			if (far > 14 || eye.y < entrance.y - 9 || eye.y > entrance.y + 12) continue;
			const deep = Math.min(Math.max((entrance.y + 1.65 - eye.y) / 5, 0), 1);
			out.warm = Math.max(out.warm, Math.max(1 - far / 14, deep) * (1 - 0.5 * deep));
			out.echo = Math.max(out.echo, deep);
		}
	}

	dispose(): void {
		for (const it of this.owned) it.dispose();
	}
}

export type Uv = [number, number, number, number];
export function plate(sheet: Sheet, l: V2, r: V2, [y0, y1]: V2, [u0, v0, u1, v1]: Uv): void {
	sheet.face(
		[
			[l[0], y0, l[1]],
			[r[0], y0, r[1]],
			[r[0], y1, r[1]],
			[l[0], y1, l[1]]
		],
		[
			[u0, v0],
			[u1, v0],
			[u1, v1],
			[u0, v1]
		]
	);
}

/** A cube with the same picture on its four sides. */
export function cube(sheet: Sheet, [x, y, z]: V3, size: number, [dx, dz]: V2, uv: Uv): void {
	const h = size / 2;
	const corners = (
		[
			[1, 1],
			[1, -1],
			[-1, -1],
			[-1, 1]
		] as const
	).map(([a, b]): V2 => [x + dx * a * h - dz * b * h, z + dz * a * h + dx * b * h]);
	// Seen from above they run against the clock, so from outside from left to right.
	corners.forEach((l, i) => plate(sheet, l, corners[(i + 1) % 4]!, [y, y + size], uv));
	const dark: Uv = [uv[0] + 0.002, uv[1] + 0.002, uv[0] + 0.003, uv[1] + 0.003];
	const lid = (up: number, list: V2[]) =>
		sheet.face(
			list.map(([a, b]): V3 => [a, up, b]),
			list.map((): V2 => [dark[0], dark[1]])
		);
	lid(y + size, corners);
	lid(y, [...corners].reverse());
}
