// Fellow riders within a few metres: the city's own people in the clothes of the fair, sitting in
// the seats of the rides. Whoever is farther off is a plain figure of the yard (folk.ts); the two
// wear the same colours, so nobody changes as one comes nearer.
import {
	type Camera,
	type DataTexture,
	Frustum,
	Group,
	Matrix4,
	type MeshStandardMaterial,
	Vector3
} from 'three';
import { also } from '../../../lake/seehaus/skins';
import type { Quality } from '../../../part';
import { packed, PLAIN } from '../../../people/build';
import type { ChunkMesh } from '../../../people/chunks';
import { SCENES, someone } from '../../../people/crowd';
import { type Library, table } from '../../../people/library';
import { Near, type Outfits, wear } from '../../../people/near';
import { PEOPLE_ROW, PER_PERSON } from '../../../people/people-glsl';
import { pictureNumber } from '../../../people/pictures';
import { chance } from '../../../people/random';
import type { People } from '../../../people/table';
import type { Look, Wardrobe } from '../../../people/wardrobe';
import { festive } from '../../crowd/looks';
import { inTracht } from '../../crowd/tracht.glsl';
import { inFairLight } from '../../look/light';
import type { Mate, Riding } from '../kinds';
import { inMood, inSeats, PER_SEAT } from './close.glsl';
import { type Manner, rowsFor, STAGES, WAYS, WIDE } from './grips';

/** The most that are drawn as the closest, fine and plain models, and the metres up to which. */
export const MOST: Record<Quality, readonly [number, number, number]> = {
	high: [5, 14, 44],
	medium: [3, 8, 24],
	low: [1, 4, 10]
};
const REACH = [3.4, 9, 24] as const;
/** The rides that would take a hat off, and those on which one sits with bare hands only. */
const WINDY = new Set(['coaster', 'drop', 'chains', 'mouse', 'boats', 'slide', 'disc']);
const HATS = /^(hat|hair-(cap|beanie|hood|sunhat)|head-?scarf)$/;
const CARRIED = /^(phone|camera|satchel|backpack|shopping|suitcase|umbrella|sunglasses)$/;

/** Nobody rides in a short skirt, and where one sits face to face or goes feet first in none. */
const SHORT = /^(skirt|dress)$/;
const SKIRT = /^(skirt|dress|midi|dirndl)$/;
const FACING = new Set(['boats', 'disc', 'slide']);
const unfit = (look: Look, ride: string): boolean =>
	look.pieces.some((name) => (FACING.has(ride) ? SKIRT : SHORT).test(name));

/** What somebody in a seat wears: always the same on the same seat. */
export function lookOf(mate: Mate, ride: string): Look {
	const own = { seated: true, doing: 'dine', place: 'table' } as const;
	let seed = mate.seed * 31 + 7;
	// More in dirndl and leather breeches than in the lanes, the band without exception.
	for (let i = 0; i < 5 && chance(seed, 90) > 0.42 && (mate.pose === 'horn' || i < 1); i++)
		seed += 7919;
	let look = festive(someone(seed, own), 'autumn');
	for (let i = 0; i < 40 && unfit(look, ride); i++) {
		seed += 101;
		look = festive(someone(seed, own), 'autumn');
	}
	look.scale = 1 + (look.scale - 1) * 0.35;
	const bare = look.woman ? 'hair-bun' : 'hair-short';
	look.pieces = look.pieces
		.filter((name) => !CARRIED.test(name))
		.map((name) => (WINDY.has(ride) && HATS.test(name) ? bare : name));
	return look;
}

/** Somebody who sits there at this second, told by folk.ts. */
export type Sitting = {
	/** Their number among all who ever ride. */
	who: number;
	/** From the seat to the field, and how far its middle is from the eye. */
	at: Matrix4;
	far: number;
	/** How far the arms are up. */
	cheers: number;
	there: boolean;
};
type Chest = { library: Library; wardrobe: Wardrobe; texture: DataTexture };
type Sits = { mate: Mate; ride: Riding; look: Look };

const LINE = PEOPLE_ROW * PER_PERSON;
function rowsOf(all: readonly Sits[]): DataTexture {
	const high = Math.max(Math.ceil(all.length / PEOPLE_ROW), 1);
	const data = new Float32Array(LINE * high * 4);
	// At a table: so the fair's clothes do not dissolve before whoever comes close.
	const scene = SCENES.indexOf('table');
	const light = pictureNumber('sitLight');
	all.forEach(({ mate, look }, i) => {
		const at = (Math.floor(i / PEOPLE_ROW) * LINE + (i % PEOPLE_ROW) * PER_PERSON) * 4;
		data.set([look.scale, 0, scene, 0], at + 8);
		data.set(look.colours.slice(0, 8), at + 12);
		const build = packed(look.girth, look.build ?? PLAIN);
		data.set([chance(mate.seed, 30), build, look.head, light], at + 20);
	});
	return table(data, LINE, high);
}

export class CloseRiders {
	readonly object = new Group();
	private readonly bodies: ChunkMesh;
	private readonly shadows: ChunkMesh;
	private readonly outfits: Outfits;
	private readonly library: Library;
	private readonly seats: DataTexture;
	private readonly kept: DataTexture[];
	/** The first row of everybody's way of sitting. */
	private readonly rows: Uint16Array;
	private readonly view = new Frustum();
	private readonly m = new Matrix4();
	private readonly at = new Vector3();
	private now: Sitting[] = [];

	constructor(
		all: readonly Sits[],
		{ library, wardrobe, texture }: Chest,
		/** From the field to the city. */
		private readonly place: Matrix4,
		poses: { data: Float32Array; rows: Uint16Array }
	) {
		this.library = library;
		this.rows = poses.rows;
		const looks = all.map(({ look }) => look);
		this.outfits = wear(looks, looks.length, wardrobe);
		const people = rowsOf(all);
		const high = Math.max(Math.ceil(all.length / PEOPLE_ROW), 1);
		const wide = PEOPLE_ROW * PER_SEAT;
		this.seats = table(new Float32Array(wide * high * 4), wide, high);
		const moves = table(poses.data, WIDE, poses.data.length / WIDE / 4);
		this.kept = [people, this.seats, moves];
		const uniforms = {
			...{ uLibrary: { value: texture }, uPeople: { value: people } },
			...{ uSeats: { value: this.seats }, uPoses: { value: moves } }
		};
		// The city's class makes the materials; who is near is chosen here.
		const city = new Near({} as People, library, this.outfits, uniforms, 0);
		this.bodies = city.bodies;
		this.shadows = city.shadows;
		const skin = also(
			inTracht(this.bodies.material as MeshStandardMaterial),
			'in seats',
			(shader) => {
				shader.vertexShader = inSeats(shader.vertexShader);
				shader.fragmentShader = inMood(shader.fragmentShader);
			}
		);
		inFairLight(skin);
		const dark = this.shadows.customDepthMaterial as unknown as MeshStandardMaterial;
		also(dark, 'in seats', (shader) => {
			shader.vertexShader = inSeats(shader.vertexShader);
		});
		this.object.add(this.bodies, this.shadows);
		this.object.name = 'riders close by';
	}

	/** Metres within which everybody is drawn here, so that the yard leaves them out. */
	choose(sitting: Sitting[], quality: Quality): number {
		this.now = sitting.filter((s) => s.there && s.far < REACH[2]).sort((a, b) => a.far - b.far);
		const most = MOST[quality][2];
		const past = this.now[most];
		this.now.length = Math.min(this.now.length, most);
		return past ? past.far : REACH[2];
	}

	/** Writes the seats of those chosen and which of their clothes are drawn. */
	draw(camera: Camera, time: number, quality: Quality): void {
		const { bodies, shadows, now, m, at, view } = this;
		view.setFromProjectionMatrix(
			m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
		);
		bodies.begin();
		shadows.begin();
		const [closest, fine] = MOST[quality];
		now.forEach((s, k) => {
			m.multiplyMatrices(this.place, s.at);
			this.seat(s, time);
			this.cast(s.who);
			at.set(0, 0.35, 0.1).applyMatrix4(m);
			if (view.planes.some((p) => p.distanceToPoint(at) < -1.1)) return;
			this.dress(s.who, k < closest && s.far < REACH[0] ? 0 : k < fine && s.far < REACH[1] ? 1 : 2);
		});
		bodies.end();
		shadows.end();
		if (now.length) this.seats.needsUpdate = true;
	}
	private seat({ who, cheers }: Sitting, time: number): void {
		const data = this.seats.image.data as unknown as Float32Array;
		const { elements: e } = this.m;
		const o = (Math.floor(who / PEOPLE_ROW) * PEOPLE_ROW + (who % PEOPLE_ROW)) * PER_SEAT * 4;
		for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) data[o + r * 4 + c] = e[c * 4 + r]!;
		// Up in two goes, or the arms would shrink on the way; there they wave a little.
		const high = cheers > 0.5 ? 1 : 0;
		const life = 0.93 + 0.07 * Math.sin(time * 5.3 + who);
		const row = this.rows[who]! + high;
		data.set([row, row + 1, Math.min(cheers * 2 - high, 1) * (high ? life : 1), cheers], o + 12);
	}
	private dress(who: number, less: 0 | 1 | 2): void {
		const { first, pieces, closest } = this.outfits;
		const all = this.library.pieces;
		for (let k = first[who]!; k < first[who + 1]!; k++) {
			const piece = pieces[k]!;
			this.bodies.put(who, all[less ? piece + less - 1 : closest[piece] || piece]!);
		}
	}
	private cast(who: number): void {
		const { first, pieces, small, shade } = this.outfits;
		const all = this.library.pieces;
		if (shade[who]) this.shadows.put(who, all[shade[who]!]!);
		for (let k = first[who]!; k < first[who + 1]!; k++)
			if (!small[pieces[k]!]) this.shadows.put(who, all[pieces[k]! + 1]!);
	}
	/** Triangles and people drawn right now, for the gate and the report. */
	get shown(): { people: number; triangles: number; lost: number } {
		const { bodies, shadows, now } = this;
		return { people: now.length, triangles: bodies.used * 32, lost: bodies.lost + shadows.lost };
	}
	dispose(): void {
		for (const mesh of [this.bodies, this.shadows]) {
			mesh.geometry.dispose();
			mesh.material.dispose();
			mesh.customDepthMaterial?.dispose();
		}
		for (const it of this.kept) it.dispose();
	}
}

/** All ways of sitting there are, each told once: rides differ in where their bars are. */
export function* sitting(
	all: readonly Sits[],
	poses: Record<Manner, Parameters<typeof rowsFor>[1]>
): Generator<void, { data: Float32Array; rows: Uint16Array }> {
	const known = new Map<string, number>();
	const parts: Float32Array[] = [];
	const rows = new Uint16Array(all.length);
	for (const [i, { mate, ride }] of all.entries()) {
		const manner = mate.pose ?? 'rest';
		const way = Math.floor(chance(mate.seed, 47) * WAYS);
		const name = `${ride.name} ${manner} ${way}`;
		if (!known.has(name)) {
			known.set(name, parts.length * STAGES);
			parts.push(rowsFor(manner, poses[manner], ride, way));
			yield;
		}
		rows[i] = known.get(name)!;
	}
	const data = new Float32Array(parts.length * STAGES * WIDE * 4);
	parts.forEach((part, i) => {
		data.set(part, i * STAGES * WIDE * 4);
	});
	return { data, rows };
}
export type { Sits };
