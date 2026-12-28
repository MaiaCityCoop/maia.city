// The people of the fair, drawn by the city's own code for people: bodies near by, a picture each
// further off, a soft shadow under every pair of feet. They have a chest of clothes of their own,
// opened when the first tent stands and given back when the fair is over.
import {
	type DataTexture,
	Group,
	type IUniform,
	type Mesh,
	type MeshStandardMaterial,
	Vector3,
	type WebGLRenderer,
	type WebGLRenderTarget
} from 'three';
import type { HeightAt } from '../../../city/height';
import type { Season } from '../../../film/types';
import { gardenPoses } from '../../lake/seehaus/poses';
import type { Frame } from '../../part';
import { type Person, SCENES } from '../../people/crowd';
import { farPeople, footShadows, Shown } from '../../people/far';
import { Library, SHELF, table } from '../../people/library';
import { bakePoses, CLIPS, ROWS, WIDTH } from '../../people/motion/clips';
import { Near, type Outfits, wearing } from '../../people/near';
import { pictureNumber, takePictures } from '../../people/pictures';
import { inBlocks, People } from '../../people/table';
import type { Look } from '../../people/wardrobe';
import { Dressing } from '../../places/dressing';
import { off } from '../../render/off';
import { inFairLight } from '../look/light';
import { FairWardrobe, sewn } from './clothes';
import { festive } from './looks';
import type { Folk } from './places';
import { type Extra, Press } from './press';
import { inTracht } from './tracht.glsl';

/** As at the lake: small ones sit a little higher, so that elbows come to lie on the boards. */
const lift = (scale: number): number => 0.822 - 0.805 * scale;

/** The garden's way of sitting; but who talks here stands on their feet, as in the city. */
export function fairPoses(): Float32Array {
	const [out, city] = [gardenPoses(), bakePoses()];
	const { row, poses } = CLIPS.find(({ name }) => name === 'talk')!;
	const [from, to] = [row * WIDTH * 4, (row + poses) * WIDTH * 4];
	out.set(city.subarray(from, to), from);
	return out;
}

type Chest = { library: Library; wardrobe: FairWardrobe };
/** Writes down what everybody wears, a hundred at a time. */
function* dress(
	{ wardrobe }: Chest,
	people: People,
	season: Season,
	warm: boolean
): Generator<void, Outfits> {
	const looks: Look[] = [];
	for (const [i, p] of people.list.entries()) {
		const look = festive(p, season, warm);
		looks.push(look);
		const wet = p.loop ? 'rainy' : 'rainyStill';
		people.dress(i, look, pictureNumber(look.picture), pictureNumber(wet));
		if (i % 100 === 99) yield;
	}
	people.texture.needsUpdate = true;
	yield;
	return yield* wearing(looks, looks.length, wardrobe);
}

type Dressed = {
	chest: Chest;
	people: People;
	outfits: Outfits;
	extras: readonly Extra[];
	poses: Float32Array;
};
/** Everybody at their place and in their clothes, in pieces beside a running picture. */
export function* festively(
	height: HeightAt,
	{ ways, people: all, extras }: Folk
): Generator<void, Dressed> {
	yield* sewn();
	const list: Person[] = [];
	for (const p of all) {
		// At the tables a small one sits higher.
		const y = p.place === 'table' ? lift(festive(p, 'autumn').scale) : p.y;
		list.push(y === p.y ? p : { ...p, y });
		if (list.length % 200 === 0) yield;
	}
	const blocks = inBlocks(list);
	yield;
	const people = new People(blocks, ways, height);
	yield;
	const library = new Library(SHELF);
	const chest = { library, wardrobe: new FairWardrobe(library) };
	yield;
	const outfits = yield* dress(chest, people, 'autumn', true);
	yield;
	const poses = fairPoses();
	yield;
	return { chest, people, extras, outfits, poses };
}

export class FairPeople {
	readonly object = new Group();
	readonly people: People;
	private readonly own: Chest;
	private readonly texture: DataTexture;
	private readonly poses: DataTexture;
	private readonly pictures: WebGLRenderTarget;
	private readonly uniforms: Record<string, IUniform>;
	private readonly near: Near;
	private readonly shown: Shown;
	private readonly afar: readonly Mesh[];
	private readonly share = new Float32Array(SCENES.length);
	private readonly press: Press;
	private readonly dressing = new Dressing();
	private season: Season = 'autumn';
	/** In warm dry weather most come in shirts and blouses. */
	private warm = true;
	private last = -9;

	constructor(renderer: WebGLRenderer, { chest, people, outfits, extras, poses }: Dressed) {
		this.own = chest;
		this.people = people;
		this.press = new Press(people, extras);
		const { library, wardrobe } = chest;
		this.texture = library.texture();
		this.poses = table(poses, WIDTH, ROWS) as DataTexture;
		this.uniforms = {
			uLibrary: { value: this.texture },
			uPeople: { value: this.people.texture },
			uWays: { value: this.people.ways },
			uPoses: { value: this.poses },
			uRain: { value: 0 },
			uCrowd: { value: this.share },
			uEye: { value: new Vector3() }
		};
		const { uniforms } = this;
		wardrobe.posing = true;
		this.pictures = takePictures(renderer, library, wardrobe, {
			uLibrary: uniforms.uLibrary!,
			uPoses: uniforms.uPoses!
		});
		wardrobe.posing = false;
		this.near = new Near(people, library, outfits, uniforms, wardrobe.id('umbrella'));
		this.shown = new Shown(this.people);
		const far = farPeople(this.shown, this.pictures, uniforms);
		inFairLight(inTracht(this.near.bodies.material as MeshStandardMaterial));
		inFairLight(far.material as MeshStandardMaterial);
		this.afar = [far, footShadows(this.shown, uniforms)];
		this.object.add(this.near.object, ...this.afar);
	}

	/** The chest of clothes, for others of the fair who dress from it. */
	get chest() {
		return { ...this.own, texture: this.texture };
	}

	/** `full` is how crowded it is, 0 to 1. */
	update(frame: Frame, full: number): void {
		const { season, rain, snowfall } = frame.air;
		const wet = rain + snowfall * 0.25;
		const warm = wet < 0.2;
		if (season !== this.season || warm !== this.warm) {
			this.warm = warm;
			this.dressing.begin(dress(this.own, this.people, (this.season = season), warm));
		}
		this.near.outfits = this.dressing.step(frame) ?? this.near.outfits;
		this.uniforms.uRain!.value = wet;
		(this.uniforms.uEye!.value as Vector3).copy(frame.camera.position);
		const { x, z } = frame.camera.position;
		// Two pictures of one moment, or a leap in time, are a film's cut.
		const cut = !frame.dt || Math.abs(frame.time - this.last) > 0.5;
		this.last = frame.time;
		this.press.follow(x, z, frame.time, frame.above, cut);
		this.share.fill(full * (1 - 0.45 * wet));
		this.near.update(frame, this.share, wet);
		this.shown.update(frame, this.share);
	}

	dispose(): void {
		this.near.dispose();
		off(...this.afar);
		this.people.dispose();
		for (const kept of [this.texture, this.poses, this.pictures]) kept.dispose();
	}
}
