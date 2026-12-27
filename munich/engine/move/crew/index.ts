// The city's own people in something that moves. They live in the frame of its body, which carries
// them along, and are drawn by the people's own code: the same faces, hair and clothes as in the
// street. Trams, buses and trains all take their passengers from here; what they do and how they
// are lit is said by whoever asks.
import {
	Group,
	type IUniform,
	type Matrix4,
	Matrix4 as Matrix,
	type MeshStandardMaterial,
	type PerspectiveCamera,
	PerspectiveCamera as Lens,
	Vector3
} from 'three';
import type { Season } from '../../../film/types';
import { type Chest, closeChest, openChest } from '../../lake/chest';
import type { Frame } from '../../part';
import { type Person, SCENES, someone } from '../../people/crowd';
import { Near, wear } from '../../people/near';
import { PER_PERSON } from '../../people/people-glsl';
import { chance } from '../../people/random';
import { People } from '../../people/table';
import { type Look, lookOf } from '../../people/wardrobe';
import { gripping, hairOnTop } from './grip';
import { ARMS, aboardTable, DOES } from './poses';

/** Somebody aboard: who they are, what their body does, and what each hand does (-1: nothing). */
export type Soul = {
	person: Person;
	does: number;
	rightArm: number;
	leftArm: number;
	/** With a child on their lap there is no room for a bag. */
	holds?: boolean;
};
export type Stand = { x: number; y: number; z: number; heading: number };

/** A cushion is this high; whoever is small sits on it all the same, with dangling feet. */
export const CUSHION = 0.455;

/** Who has a bag in their lap when they sit; without one their hands lie on their knees. */
export const hasBag = ({ kind, seed }: Person): boolean =>
	kind === 'adult' && chance(seed, 92) < 0.6;

/** Clothes and bags of somebody aboard; books and what lies in a lap are put away to walk. */
export function dressed(soul: Soul, season: Season, walks = false): Look {
	const { person, does, rightArm, leftArm, holds } = soul;
	const look = lookOf(person, season);
	look.right = rightArm;
	look.left = leftArm;
	look.umbrella = 9;
	if (does === DOES.reads && !walks) look.pieces.push('book');
	const lap = rightArm === ARMS.lap && leftArm === ARMS.lap && hasBag(person);
	if (lap && !walks && !holds) look.pieces.push('lap');
	if (rightArm < 0 && leftArm < 0 && !person.seated && person.kind === 'adult') {
		if (chance(person.seed, 91) < 0.3) look.pieces.push('shopping');
		if (look.pieces.includes('shopping')) look.left = ARMS.carry;
	}
	return look;
}

/** How far a small body is lifted, so that it sits on the cushion and not in it. */
export const lifted = (scale: number, sits: boolean): number =>
	sits ? Math.max(CUSHION - 0.45 * scale, 0) : 0;

const EMPTY: Look = {
	...{ scale: 1, girth: 1, head: 1, colours: [0, 0, 0, 0, 0, 0, 0, 0], pieces: [] },
	...{ umbrella: 9, right: -1, left: -1, shade: null, picture: '' }
};

/** What all people aboard share: clothes, poses, and how many of them are there. */
export type Common = {
	chest: Chest;
	poses: IUniform;
	share: Float32Array;
};

/** How the people of a crew are lit: said once, when their material is made. */
export type Light = (m: MeshStandardMaterial, of: Crew) => void;

/** The places of one body, each with somebody in it or nobody. */
export class Crew {
	readonly near: Near;
	/** Whether somebody asked for it in this frame. */
	used = false;
	/** What whoever lights them keeps with them. */
	own?: unknown;
	private readonly people: People;
	private readonly looks: Look[];
	private readonly nobody: Person;
	private readonly souls: (Soul | null)[];
	private readonly walks: boolean[];
	private readonly eye = new Vector3();
	private season: Season = 'summer';
	private fresh = true;

	constructor(
		readonly count: number,
		private readonly common: Common,
		light: Light
	) {
		const { chest, poses, share } = common;
		const nobody = Array.from({ length: count }, (_, i) => someone(i, { rank: 2 }));
		this.people = new People(nobody, { at: [0, 0, 0, 0], loops: [] }, () => 0);
		this.looks = nobody.map(() => EMPTY);
		this.nobody = someone(0, { rank: 2 });
		this.souls = nobody.map(() => null);
		this.walks = nobody.map(() => false);
		const uniforms: Record<string, IUniform> = {
			uLibrary: { value: chest.texture },
			uPeople: { value: this.people.texture },
			uWays: { value: this.people.ways },
			uPoses: poses,
			uRain: { value: 0 },
			uCrowd: { value: share },
			uEye: { value: this.eye }
		};
		const outfits = wear(this.looks, count, chest.wardrobe);
		const umbrella = chest.wardrobe.id('umbrella');
		this.near = new Near(this.people, chest.library, outfits, uniforms, umbrella);
		this.near.shadows.visible = false;
		this.near.object.matrixAutoUpdate = false;
		const material = this.near.bodies.material as MeshStandardMaterial;
		light(material, this);
		gripping(material);
		hairOnTop(material);
	}

	private row(i: number, n: number): number {
		return (i * PER_PERSON + n) * 4;
	}

	scale = (i: number): number => this.looks[i]!.scale;
	who = (i: number): Soul | null => this.souls[i]!;

	/** Somebody takes place `i`, or it is left empty; `walks` is on the way to it or from it. */
	seat(i: number, soul: Soul | null, walks = false): void {
		if (this.souls[i] === soul && this.walks[i] === walks) return;
		this.souls[i] = soul;
		this.walks[i] = walks;
		this.dress(i);
		this.fresh = true;
	}

	private dress(i: number): void {
		const { people, souls, nobody } = this;
		const soul = souls[i];
		const look = soul ? dressed(soul, this.season, this.walks[i]) : EMPTY;
		this.looks[i] = look;
		people.list[i] = soul?.person ?? nobody;
		people.dress(i, look, 0, 0);
		people.rows[this.row(i, 2) + 1] = soul ? soul.person.rank : 2;
		if (soul) people.rows[this.row(i, 1) + 2] = soul.does;
	}

	/** Puts somebody at a place of the body, doing what they do there or something else. */
	put(i: number, { x, y, z, heading }: Stand, does = -1, arms = true): void {
		const { rows, texture } = this.people;
		const at = this.row(i, 0);
		const { right, left } = this.looks[i]!;
		const clip = does < 0 ? (this.souls[i]?.does ?? 0) : does;
		const holds = arms ? right + 1 + (left + 1) * 16 : 0;
		const same =
			rows[at] === Math.fround(x) &&
			rows[at + 1] === Math.fround(y) &&
			rows[at + 2] === Math.fround(z) &&
			rows[at + 3] === Math.fround(heading) &&
			rows[at + 6] === clip &&
			rows[at + 7] === holds;
		if (same) return;
		rows[at] = x;
		rows[at + 1] = y;
		rows[at + 2] = z;
		rows[at + 3] = heading;
		rows[at + 6] = clip;
		rows[at + 7] = holds;
		texture.needsUpdate = true;
	}

	/** Leaves somebody out of the picture, or lets them back in. */
	hide(i: number, hidden: boolean): void {
		const at = this.row(i, 2) + 1;
		const rank = hidden ? 2 : (this.souls[i]?.person.rank ?? 2);
		if (this.people.rows[at] === Math.fround(rank)) return;
		this.people.rows[at] = rank;
		this.people.texture.needsUpdate = true;
	}

	/** Chooses the bodies for an eye given in this body's own frame. */
	show(matrix: Matrix4, lens: PerspectiveCamera, time: number, season: Season): void {
		const { near, common, looks } = this;
		if (season !== this.season) {
			this.season = season;
			for (let i = 0; i < this.count; i++) this.dress(i);
			this.fresh = true;
		}
		if (this.fresh) {
			near.outfits = wear(looks, this.count, common.chest.wardrobe);
			this.people.texture.needsUpdate = true;
			this.fresh = false;
		}
		near.object.matrix.copy(matrix);
		near.object.matrixWorldNeedsUpdate = true;
		this.eye.copy(lens.position);
		near.update({ camera: lens, time, above: 1.65 } as Frame, common.share, 0);
	}

	dispose(): void {
		this.near.dispose();
		this.people.dispose();
	}
}

/** All bodies with people in them, by any name; what is not asked for in a frame is not drawn. */
export class Crews {
	readonly object = new Group();
	private readonly common: Common;
	private readonly crews = new Map<string, Crew>();
	/** The eye as the body sees it. */
	private readonly lens = new Lens();
	private readonly back = new Matrix();

	constructor(private readonly light: Light) {
		const chest = openChest();
		const share = new Float32Array(SCENES.length).fill(1);
		this.common = { chest, poses: { value: aboardTable() }, share };
	}

	/** `share` of all who could be there are. */
	begin(share = 1): void {
		this.common.share.fill(share);
		for (const crew of this.crews.values()) crew.used = false;
	}

	/**
	 * The people of a body; `count` places are made when it is asked for the first time, or taken
	 * over from a body of that size which is out of sight.
	 */
	of(name: string, count: number, first?: (crew: Crew) => void): Crew {
		let crew = this.crews.get(name);
		if (crew) return crew;
		for (const [old, idle] of this.crews) {
			if (first || idle.count !== count || idle.used || idle.near.object.visible) continue;
			this.crews.delete(old);
			this.crews.set(name, idle);
			return idle;
		}
		crew = new Crew(count, this.common, this.light);
		this.crews.set(name, crew);
		this.object.add(crew.near.object);
		first?.(crew);
		return crew;
	}

	/** Where the eye of this frame is in the frame of a body. */
	eye(matrix: Matrix4, camera: PerspectiveCamera): Vector3 {
		const { lens, back } = this;
		back.copy(matrix).invert();
		lens.matrixWorld.multiplyMatrices(back, camera.matrixWorld);
		return lens.position.setFromMatrixPosition(lens.matrixWorld);
	}

	/** Draws a crew where its body stands now, as the camera of this frame sees it. */
	show(crew: Crew, matrix: Matrix4, camera: PerspectiveCamera, time: number, season: Season): void {
		crew.used = true;
		this.eye(matrix, camera);
		this.lens.projectionMatrix.copy(camera.projectionMatrix);
		crew.show(matrix, this.lens, time, season);
	}

	/** Hides those nobody asked for, and lets go of the oldest when there are too many. */
	end(most = 24): void {
		for (const [name, crew] of this.crews) {
			crew.near.object.visible = crew.used;
			if (crew.used || this.crews.size <= most) continue;
			this.object.remove(crew.near.object);
			crew.dispose();
			this.crews.delete(name);
		}
	}

	dispose(): void {
		for (const crew of this.crews.values()) crew.dispose();
		this.common.poses.value.dispose();
		closeChest();
	}
}

export { ARMS, DOES };
