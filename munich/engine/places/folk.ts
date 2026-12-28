// Everybody who sits at the two places, drawn by the people's own code: its bodies, clothes,
// pictures for the distance and shadows, with one table of poses for benches and for grass. They
// are made when somebody first comes near, so a phone in the old town never carries them.
import {
	Group,
	type IUniform,
	type MeshStandardMaterial,
	Vector3,
	type WebGLRenderer
} from 'three';
import type { HeightAt } from '../../city/height';
import type { Season } from '../../film/types';
import { type Chest, closeChest, openChest } from '../lake/chest';
import type { Frame } from '../part';
import { type Person, SCENES } from '../people/crowd';
import { farPeople, footShadows, Shown } from '../people/far';
import { table } from '../people/library';
import { ROWS, WIDTH } from '../people/motion/clips';
import { Near, type Outfits, wear } from '../people/near';
import { pictureNumber } from '../people/pictures';
import { chance } from '../people/random';
import { inBlocks, People } from '../people/table';
import { type Look, lookOf } from '../people/wardrobe';
import { Dressing } from './dressing';
import { dappled } from './garden/dapple';
import { placePoses } from './moves';
import { off } from '../render/off';

/** Shirts as photographs of the garden have them: white, sky, navy, wine, checks from afar. */
const TOPS = [
	0xe8e4da, 0xf0eee8, 0xe9e6e0, 0xb9cbd8, 0xc9ccce, 0xb8382f, 0x7fa864, 0xc8ac62, 0xc79aa0,
	0x5a5d60, 0x33363b, 0x1f242d, 0x26324a, 0x4b2529, 0x6b7378, 0x8d9aa3, 0x59634c, 0x7c3a34,
	0xd9b8a2, 0x93a7b6
];
const HATS: Record<string, string> = { 'hair-cap': 'hair-short', 'hair-sunhat': 'hair-long' };

/** Under the leaves nearly everybody takes the hat off; the band wears white shirts and vests. */
function dressed(p: Person, look: Look, season: Season): Look {
	// In the garden's pictures whoever talks has a bench under them; those who stand need another.
	if (!p.seated) look.picture = look.picture === 'talkLight' ? 'shirt' : 'jacket';
	if (p.arms === 'photo' && p.place === 'table') {
		look.pieces = look.pieces.filter((piece) => piece !== 'phone' && piece !== 'camera');
		look.colours[2] = chance(p.seed, 75) < 0.5 ? 0x7a2a22 : 0xece8de;
		return look;
	}
	if (season !== 'summer') return look;
	const bare = chance(p.seed, 76) < 0.8;
	look.pieces = look.pieces.map((piece) => (bare && HATS[piece]) || piece);
	if (!look.pieces.includes('dress') || chance(p.seed, 77) < 0.5)
		look.colours[2] = TOPS[Math.floor(chance(p.seed, 78) * TOPS.length)]!;
	return look;
}

/** Share of the garden and of the hill that is taken, 0 to 1. */
export type Full = { garden: number; hill: number };

/** Writes down what everybody wears, a hundred at a time. */
function* dress(people: People, season: Season, { wardrobe }: Chest): Generator<void, Outfits> {
	const looks: Look[] = [];
	const wet = pictureNumber('rainyStill');
	for (const [i, p] of people.list.entries()) {
		const look = dressed(p, lookOf(p, season), season);
		looks.push(look);
		people.dress(i, look, pictureNumber(look.picture), wet);
		if (i % 100 === 99) yield;
	}
	people.texture.needsUpdate = true;
	return wear(looks, looks.length, wardrobe);
}

type Seated = { people: People; season: Season; outfits: Outfits; poses: Float32Array };
/** Everybody at their place and in their clothes. */
export function* seated(
	list: Person[],
	height: HeightAt,
	chest: Chest,
	season: Season
): Generator<void, Seated> {
	const people = new People(inBlocks(list), { at: [0, 0, 0, 0], loops: [] }, height);
	yield;
	const outfits = yield* dress(people, season, chest);
	yield;
	return { people, season, outfits, poses: placePoses() };
}

export class Folk {
	readonly object = new Group();
	readonly uniforms: Record<string, IUniform>;
	readonly people: People;
	private readonly near: Near;
	private readonly shown: Shown;
	private readonly chest = openChest();
	private readonly share = new Float32Array(SCENES.length);
	private readonly done: (() => void)[];
	private readonly dressing = new Dressing();
	private season: Season;

	constructor(renderer: WebGLRenderer, { people, season, outfits, poses }: Seated) {
		this.people = people;
		this.season = season;
		const { library, wardrobe, texture } = this.chest;
		this.uniforms = {
			uLibrary: { value: texture },
			uPeople: { value: this.people.texture },
			uWays: { value: this.people.ways },
			uPoses: { value: table(poses, WIDTH, ROWS) },
			uRain: { value: 0 },
			uCrowd: { value: this.share },
			uEye: { value: new Vector3() }
		};
		const { uniforms } = this;
		this.near = new Near(
			...([this.people, library, outfits] as const),
			...([uniforms, wardrobe.id('umbrella')] as const)
		);
		dappled(this.near.bodies.material as MeshStandardMaterial);
		this.shown = new Shown(this.people);
		const far = farPeople(this.shown, this.chest.pictures(renderer), uniforms);
		const feet = footShadows(this.shown, uniforms);
		this.object.add(this.near.object, far, feet);
		this.done = [
			() => this.near.dispose(),
			() => this.chest.unseen(),
			closeChest,
			() => this.people.dispose(),
			() => (uniforms.uPoses!.value as { dispose(): void }).dispose(),
			() => off(far, feet)
		];
	}

	update(frame: Frame, { garden, hill }: Full): void {
		const { season, rain, snowfall } = frame.air;
		if (season !== this.season)
			this.dressing.begin(dress(this.people, (this.season = season), this.chest));
		this.near.outfits = this.dressing.step(frame) ?? this.near.outfits;
		const wet = rain + snowfall * 0.25;
		this.uniforms.uRain!.value = wet;
		(this.uniforms.uEye!.value as Vector3).copy(frame.camera.position);
		this.share.fill(garden);
		this.share[SCENES.indexOf('park')] = hill;
		this.object.visible = garden > 0 || hill > 0;
		this.near.update(frame, this.share, wet);
		this.shown.update(frame, this.share);
	}

	dispose(): void {
		for (const it of this.done) it();
	}
}
