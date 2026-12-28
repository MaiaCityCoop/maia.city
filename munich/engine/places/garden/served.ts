// What stands on the tables: a mug before everybody who is not drinking, pretzels, plates, trays;
// and the mugs that are in a hand at this second, placed by the code that places the hands.
import {
	Group,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Mesh,
	type MeshStandardMaterial,
	Sphere,
	Vector3
} from 'three';
import type { HeightAt } from '../../../city/height';
import { drink, plate, pretzel, tray, vessel } from '../../lake/seehaus/glasses';
import { type Item, Lot } from '../../lake/seehaus/lots';
import type { Mould } from '../../lake/seehaus/mould';
import { place, TABLE } from '../../lake/seehaus/plan';
import { beer, glass, painted } from '../../lake/seehaus/skins';
import type { Frame } from '../../part';
import { graft, shadowOf } from '../../people/graft';
import { PERSON_VERTEX } from '../../people/people-glsl';
import { chance } from '../../people/random';
import type { People } from '../../people/table';
import type { Folk } from '../folk';
import { doingOf } from './guests';
import type { Seat, TableSet } from './plan';

type On = (table: number, x: number, z: number, more: Partial<Item>) => Item;

function mugs(seats: readonly Seat[], on: On) {
	const [full, empty]: [Item[], Item[]] = [[], []];
	for (const s of seats) {
		if (doingOf(s) === 'dine') continue;
		const side = Math.sign(s.at[1]);
		const x = s.at[0] + side * (0.17 + chance(s.seed, 52) * 0.06);
		const z = side * (0.1 + chance(s.seed, 53) * 0.12);
		const it = on(s.table, x, z, { turn: chance(s.seed, 54) * 6.28, rank: s.rank });
		empty.push(it);
		full.push({ ...it, tall: 0.12 + 0.88 * chance(s.seed, 55) ** 0.7 });
	}
	return { full, empty };
}

/** Half a hen, dumplings, a pretzel as big as a face: at the tables where somebody sits. */
function food(taken: ReadonlyMap<number, number>, tables: readonly TableSet[], on: On) {
	const [breads, trays]: [Item[], Item[]] = [[], []];
	const plates: [Item[], Item[], Item[]] = [[], [], []];
	for (const [i, rank] of taken) {
		const t = tables[i]!;
		for (let k = 0; k < 4; k++) {
			const seed = t.seed * 8 + k;
			const luck = chance(seed, 61);
			const [x, z] = [
				(k - 1.5) * 0.5 + chance(seed, 62) * 0.12,
				(chance(seed, 63) - 0.5) * 0.3
			] as const;
			const more = { turn: t.turn + chance(seed, 64) * 6.28, rank: Math.min(rank + 0.04, 0.99) };
			if (luck < 0.24) breads.push(on(i, x, z, more));
			else if (luck < 0.52)
				plates[Math.floor(chance(seed, 65) * 3) as 0 | 1 | 2].push(on(i, x, z, more));
			else if (luck < 0.62) {
				trays.push(on(i, x, z, { ...more, turn: t.turn + Math.PI / 2 }));
				breads.push(on(i, x, z, { ...more, size: 1.05 }));
			}
		}
	}
	return [
		{ what: pretzel(false), items: breads },
		{ what: tray(), items: trays },
		...plates.map((items, k) => ({ what: plate(k as 0 | 1 | 2), items }))
	];
}

const REACH = 26;
const IN_HAND = {
	head: `attribute float who;\n${PERSON_VERTEX}`,
	// Small and tall people put their mug on the same table.
	body: /* glsl */ `
	Person p = personAt(int(who), uTime);
	mat4 hand = boneOf(p, 15);
	placeNow = (hand * vec4(position, 1.0)).xyz * p.scale;
	placeNow.y += ${TABLE.high.toFixed(3)} * (1.0 - p.scale)
		* (1.0 - smoothstep(0.0, 0.3, hand[3].y - 0.765));
	placeNow = p.at + facing(placeNow, p.heading);
	normalNow = facing(mat3(hand) * normal, p.heading);`
};

/** The mugs in hands. */
class Held {
	readonly meshes: Mesh[];
	private readonly who: InstancedBufferAttribute;
	private readonly drinkers: { i: number; x: number; z: number; rank: number }[] = [];

	constructor(people: People, uniforms: Folk['uniforms']) {
		people.list.forEach((p, i) => {
			if (p.doing === 'dine') this.drinkers.push({ i, x: p.x, z: p.z, rank: p.rank });
		});
		this.who = new InstancedBufferAttribute(new Float32Array(this.drinkers.length), 1);
		const models = [
			{ what: drink('mug', 10), skin: beer(), solid: true },
			{ what: vessel('mug', 10), skin: glass(), solid: false }
		];
		this.meshes = models.map(({ what, skin, solid }, k) =>
			this.mesh(what, skin, solid, k, uniforms)
		);
	}

	private mesh(
		...[what, skin, solid, k, uniforms]: [
			Mould,
			MeshStandardMaterial,
			boolean,
			number,
			Folk['uniforms']
		]
	): Mesh {
		const plain = what.geometry();
		const g = new InstancedBufferGeometry();
		g.setIndex(plain.index);
		for (const [name, a] of Object.entries(plain.attributes)) g.setAttribute(name, a);
		g.setAttribute('who', this.who);
		g.boundingSphere = new Sphere(new Vector3(), 1e6);
		const how = { name: `park mug ${k}`, uniforms, ...IN_HAND };
		const mesh = new Mesh(g, graft(skin, how));
		mesh.customDepthMaterial = shadowOf(how);
		mesh.frustumCulled = false;
		mesh.castShadow = mesh.receiveShadow = solid;
		return mesh;
	}

	update({ camera }: Frame, share: number): void {
		const { x, z } = camera.position;
		let n = 0;
		for (const one of this.drinkers)
			if (one.rank < share && Math.hypot(one.x - x, one.z - z) < REACH) this.who.array[n++] = one.i;
		this.who.needsUpdate = true;
		for (const mesh of this.meshes) {
			(mesh.geometry as InstancedBufferGeometry).instanceCount = n;
			mesh.visible = n > 0;
		}
	}
}

/** Fills the mugs and lays the tables, one kind of thing after the other. */
export function* serve(
	tables: readonly TableSet[],
	seats: readonly Seat[],
	height: HeightAt
): Generator<void, Lot[]> {
	const on: On = (table, x, z, more) => {
		const t = tables[table]!;
		const [wx, wz] = place(t, x, z);
		return { x: wx, z: wz, y: height(t.x, t.z) + TABLE.high, turn: t.turn, ...more };
	};
	const taken = new Map<number, number>();
	for (const s of seats) taken.set(s.table, Math.min(taken.get(s.table) ?? 1, s.rank));
	const { full, empty } = mugs(seats, on);
	yield;
	const mug = (what: Mould, until: number) => ({ shape: what.geometry(), until });
	const lots = [new Lot(full, [mug(drink('mug', 12), 8), mug(drink('mug', 6), 60)], beer())];
	lots[0]!.meshes[1]!.castShadow = false;
	yield;
	const clear = [mug(vessel('mug', 12), 8), mug(vessel('mug', 6), 24)];
	lots.push(new Lot(empty, clear, glass(), { cast: false, receive: false }));
	yield;
	const baked = painted(0xffffff, 0.5);
	for (const { what, items } of food(taken, tables, on)) {
		lots.push(new Lot(items, [mug(what, 22)], baked, { cast: false }));
		yield;
	}
	return lots;
}

export class Served {
	readonly object = new Group();
	private readonly held: Held;

	constructor(
		folk: Folk,
		private readonly lots: readonly Lot[]
	) {
		this.held = new Held(folk.people, folk.uniforms);
		for (const lot of this.lots) this.object.add(...lot.meshes);
		this.object.add(...this.held.meshes);
	}

	update(frame: Frame, share: number): void {
		for (const lot of this.lots) lot.update(frame, share);
		this.held.update(frame, share);
	}

	dispose(): void {
		for (const lot of this.lots) lot.dispose();
		for (const mesh of this.held.meshes) mesh.geometry.dispose();
	}
}
