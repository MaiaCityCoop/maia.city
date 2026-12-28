// Who has what before them: glasses at every seat, food on some tables, and the mugs that are in
// somebody's hand at this second.
import {
	Group,
	InstancedBufferAttribute,
	InstancedBufferGeometry,
	Matrix4,
	Mesh,
	type MeshStandardMaterial,
	Sphere,
	Vector3
} from 'three';
import { graft, shadowOf } from '../../people/graft';
import type { Person } from '../../people/crowd';
import { PERSON_VERTEX } from '../../people/people-glsl';
import { chance } from '../../people/random';
import type { People, Place } from '../../people/table';
import type { Frame } from '../../part';
import { off } from '../../render/off';
import { doingOf } from './crowd';
import type { Crowd } from './crowd';
import { floorAt } from './floor';
import { drink, plate, pretzel, tray, vessel } from './glasses';
import { type Item, Lot } from './lots';
import { Mould } from './mould';
import { half, place, SEATS, TABLE, TABLES } from './plan';
import { setting } from './settings';
import { beer, glass, painted } from './skins';

type Kind = 'mug' | 'half';
const kindOf = (seed: number): Kind => (chance(seed, 51) < 0.52 ? 'mug' : 'half');

/** A spot on a table in the table's own frame, as an item of the city. */
function on(table: number, x: number, z: number, more: Partial<Item>): Item {
	const t = TABLES[table]!;
	const [wx, wz] = place(t, x, z);
	return { x: wx, z: wz, y: floorAt(t.x, t.z) + TABLE.high, turn: t.turn, ...more };
}

function glasses(kind: Kind) {
	const [full, empty]: [Item[], Item[]] = [[], []];
	for (const s of SEATS) {
		if (kindOf(s.seed) !== kind || doingOf(s) === 'dine') continue;
		const side = Math.sign(s.at[1]);
		const x = s.at[0] + side * (0.17 + chance(s.seed, 52) * 0.06);
		const z = side * (0.1 + chance(s.seed, 53) * 0.12);
		const turn = chance(s.seed, 54) * 6.28;
		const it = on(s.table, x, z, { turn, rank: s.rank });
		empty.push(it);
		const level = 0.12 + 0.88 * chance(s.seed, 55) ** 0.7;
		full.push({ ...it, tall: level });
	}
	return { full, empty };
}

/** What was ordered with it, table by table. */
function food(): { what: Mould; items: Item[] }[] {
	const [breads, trays]: [Item[], Item[]] = [[], []];
	const plates: [Item[], Item[], Item[]] = [[], [], []];
	const small: [Item[], Item[], Item[]] = [[], [], []];
	TABLES.forEach((t, i) => {
		const lying = (k: number, x: number, z: number, turn: number) =>
			small[k as 0 | 1 | 2].push(on(i, x, z, { turn: t.turn + turn, rank: t.rank + 0.03 }));
		// The pot with knives and forks comes before the first guest and is taken in from the rain.
		if (chance(t.seed, 66) < 0.4)
			small[2].push(on(i, (chance(t.seed, 67) - 0.5) * 0.3, 0, { rank: 0.02 }));
		for (let k = 0; k < 3; k++) {
			const seed = t.seed * 8 + k;
			if (chance(seed, 68) > 0.55) continue;
			const x = (k - 1 + (chance(seed, 69) - 0.5) * 0.5) * 0.66 * half(t);
			const side = chance(seed, 70) < 0.5 ? -1 : 1;
			lying(chance(seed, 71) < 0.62 ? 0 : 1, x, side * 0.2, chance(seed, 72) * 6.28);
		}
		for (let k = 0; k < 4; k++) {
			const seed = t.seed * 8 + k;
			const luck = chance(seed, 61);
			const spot = [
				(k - 1.5) * 0.47 * half(t) + chance(seed, 62) * 0.12,
				(chance(seed, 63) - 0.5) * 0.3
			];
			const more = { turn: t.turn + chance(seed, 64) * 6.28, rank: Math.min(t.rank + 0.04, 0.99) };
			if (luck < 0.2) breads.push(on(i, spot[0]!, spot[1]!, more));
			else if (luck < 0.5)
				plates[Math.floor(chance(seed, 65) * 3) as 0 | 1 | 2].push(on(i, spot[0]!, spot[1]!, more));
			else if (luck < 0.57) {
				const lying = { ...more, turn: t.turn + Math.PI / 2 };
				trays.push(on(i, spot[0]!, spot[1]!, lying));
				breads.push(on(i, spot[0]!, spot[1]!, { ...more, size: 1.05 }));
			}
		}
	});
	return [
		...small.map((items, k) => ({ what: setting(k as 0 | 1 | 2), items })),
		{ what: pretzel(true), items: breads },
		{ what: tray(), items: trays },
		...plates.map((items, k) => ({ what: plate(k as 0 | 1 | 2), items }))
	];
}

const REACH = 34;
/** A thing in somebody's hands: which bone it goes with, who has it, and how it is set right. */
type Hold = { name: string; bone: number; has(p: Person): boolean; settle: string };
const MUGS: Hold = {
	...{ name: 'mug', bone: 15, has: (p) => p.doing === 'dine' },
	// Small and tall people put their mug on the same table.
	settle: `placeNow.y += ${TABLE.high.toFixed(3)} * (1.0 - p.scale)
		* (1.0 - smoothstep(0.0, 0.3, hand[3].y - 0.765));`
};
const TRAYS: Hold = {
	...{ name: 'tray', bone: 1, has: (p) => p.arms === 'push' && p.loop !== null },
	settle: ''
};
const placed = (h: Hold) => ({
	head: /* glsl */ `
	attribute float who;
	${PERSON_VERTEX}`,
	body: /* glsl */ `
	Person p = personAt(int(who), uTime);
	mat4 hand = boneOf(p, ${h.bone});
	vec4 inHand = hand * vec4(position, 1.0);
	placeNow = inHand.xyz * p.scale;
	${h.settle}
	placeNow = p.at + facing(placeNow, p.heading);
	normalNow = facing(mat3(hand) * normal, p.heading);`
});

/** A tray as it is carried: before the chest, with two mugs, a plate and a pretzel on it. */
function loaded(): Mould {
	const m = new Mould();
	const at = (x: number, z: number, y = 0) => new Matrix4().makeTranslation(x, 1.02 + y, -0.42 + z);
	m.join(tray(), at(0, 0));
	const gold = [0.72, 0.36, 0.03] as const;
	m.join(drink('mug', 8, gold), at(-0.14, 0.05, 0.008));
	m.join(drink('mug', 8, gold), at(-0.12, -0.08, 0.008));
	m.join(plate(0), at(0.1, 0.02, 0.008));
	return m.join(pretzel(false), at(0.09, -0.02, 0.03));
}

/** Mugs in hands, placed by the same code that places the hands. */
class Held {
	readonly meshes: Mesh[];
	private readonly who: InstancedBufferAttribute;
	private readonly drinkers: { i: number; rank: number }[] = [];
	private readonly at: Place = { x: 0, y: 0, z: 0, heading: 0 };
	private readonly people: People;

	constructor(
		crowd: Crowd,
		how: Hold,
		models: readonly { what: Mould; skin: MeshStandardMaterial; solid: boolean }[]
	) {
		this.people = crowd.people;
		crowd.people.list.forEach((p, i) => {
			if (how.has(p)) this.drinkers.push({ i, rank: p.rank });
		});
		this.who = new InstancedBufferAttribute(new Float32Array(this.drinkers.length), 1);
		const { uniforms } = crowd;
		this.meshes = models.map(({ what, skin, solid }, k) => {
			const plain = what.geometry();
			const g = new InstancedBufferGeometry();
			g.setIndex(plain.index);
			for (const [name, a] of Object.entries(plain.attributes)) g.setAttribute(name, a);
			g.setAttribute('who', this.who);
			g.boundingSphere = new Sphere(new Vector3(), 1e6);
			const place = { name: `held ${how.name}${k}`, uniforms, ...placed(how) };
			const mesh = new Mesh(g, graft(skin, place));
			mesh.customDepthMaterial = shadowOf(place);
			mesh.frustumCulled = false;
			mesh.castShadow = mesh.receiveShadow = solid;
			return mesh;
		});
	}

	update({ camera, time }: Frame, share: number): void {
		const eye = camera.position;
		let n = 0;
		for (const { i, rank } of this.drinkers) {
			if (rank >= share) continue;
			const { x, z } = this.people.whereIs(i, time, this.at);
			if (Math.hypot(x - eye.x, z - eye.z) < REACH) this.who.array[n++] = i;
		}
		this.who.needsUpdate = true;
		for (const mesh of this.meshes) {
			(mesh.geometry as InstancedBufferGeometry).instanceCount = n;
			mesh.visible = n > 0;
		}
	}
}

export class Served {
	readonly object = new Group();
	private readonly lots: Lot[] = [];
	private readonly held: Held[];

	constructor(crowd: Crowd) {
		const [wet, clear] = [beer(), glass()];
		for (const kind of ['mug', 'half'] as const) {
			const { full, empty } = glasses(kind);
			this.lots.push(
				new Lot(
					full,
					[
						{ shape: drink(kind, 14).geometry(), until: 9 },
						{ shape: drink(kind, 7).geometry(), until: 55 }
					],
					wet
				),
				new Lot(
					empty,
					[
						{ shape: vessel(kind, 14).geometry(), until: 9 },
						{ shape: vessel(kind, 7).geometry(), until: 26 }
					],
					clear,
					{ cast: false, receive: false }
				)
			);
		}
		const baked = painted(0xffffff, 0.5);
		for (const { what, items } of food())
			this.lots.push(
				new Lot(items, [{ shape: what.geometry(), until: 24 }], baked, { cast: false })
			);
		this.held = [
			new Held(crowd, MUGS, [
				{ what: drink('mug', 12), skin: beer(), solid: true },
				{ what: vessel('mug', 12), skin: glass(), solid: false }
			]),
			new Held(crowd, TRAYS, [{ what: loaded(), skin: painted(0xffffff, 0.5), solid: true }])
		];
		for (const lot of this.lots) this.object.add(...lot.meshes);
		for (const { meshes } of this.held) this.object.add(...meshes);
	}

	update(frame: Frame, share: number): void {
		for (const lot of this.lots) lot.update(frame, share);
		for (const held of this.held) held.update(frame, share);
	}

	dispose(): void {
		for (const lot of this.lots) lot.dispose();
		for (const { meshes } of this.held) off(...meshes);
	}
}
