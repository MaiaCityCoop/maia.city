// Draws everybody of the bridge with the people's own code: its bodies, clothes, pictures for the
// distance and shadows. Made when somebody first comes near.
import { Group, type IUniform, Vector3, type WebGLRenderer } from 'three';
import type { HeightAt } from '../../../city/height';
import type { Season } from '../../../film/types';
import { type Chest, closeChest, mouldChest, openChest } from '../../lake/chest';
import type { Frame } from '../../part';
import type { Kit } from '../../parts';
import { SCENES } from '../../people/crowd';
import { farPeople, footShadows, Shown } from '../../people/far';
import { table } from '../../people/library';
import { bakePoses, ROWS, WIDTH } from '../../people/motion/clips';
import { Near, type Outfits, wear } from '../../people/near';
import { pictureNumber } from '../../people/pictures';
import { inBlocks, People } from '../../people/table';
import { type Look, lookOf } from '../../people/wardrobe';
import { Dressing } from '../../places/dressing';
import { everybody, passingNow, sittingNow } from './crowd';
import { off } from '../../render/off';

type Dressed = { people: People; season: Season; outfits: Outfits; poses: Float32Array };

/** Writes down what everybody wears, a hundred at a time. */
function* dress(people: People, season: Season, { wardrobe }: Chest): Generator<void, Outfits> {
	const looks: Look[] = [];
	const wet = pictureNumber('rainyStill');
	for (const [i, p] of people.list.entries()) {
		const look = lookOf(p, season);
		looks.push(look);
		people.dress(i, look, pictureNumber(look.picture), wet);
		if (i % 100 === 99) yield;
	}
	people.texture.needsUpdate = true;
	return wear(looks, looks.length, wardrobe);
}

/** Everybody at their place and in their clothes, in pieces, for whoever builds beside a running
 * picture. The chest is held until they have taken it themselves. */
export function* gathered(
	{ renderer, now }: Pick<Kit, 'renderer' | 'now'>,
	city: HeightAt,
	land: HeightAt
): Generator<void, Folk> {
	yield* mouldChest();
	const chest = openChest();
	yield;
	chest.pictures(renderer);
	yield;
	const { people: list, ways } = everybody(city, land);
	yield;
	const people = new People(inBlocks(list), ways, city);
	yield;
	const season = now?.()?.air.season ?? 'summer';
	const outfits = yield* dress(people, season, chest);
	yield;
	const poses = bakePoses();
	yield;
	const folk = new Folk(renderer, { people, season, outfits, poses });
	chest.unseen();
	closeChest();
	return folk;
}

export class Folk {
	readonly object = new Group();
	private readonly uniforms: Record<string, IUniform>;
	private readonly people: People;
	private readonly near: Near;
	private readonly shown: Shown;
	private readonly chest = openChest();
	private readonly share = new Float32Array(SCENES.length);
	private readonly done: (() => void)[];
	private readonly dressing = new Dressing();
	private season: Season;

	constructor(renderer: WebGLRenderer, { people, season, outfits, poses }: Dressed) {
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
		this.shown = new Shown(this.people);
		const far = farPeople(this.shown, this.chest.pictures(renderer), uniforms);
		const feet = footShadows(this.shown, uniforms);
		this.object.name = 'people of the bridge';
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

	update(frame: Frame): void {
		const { season, rain, snowfall } = frame.air;
		if (season !== this.season)
			this.dressing.begin(dress(this.people, (this.season = season), this.chest));
		this.near.outfits = this.dressing.step(frame) ?? this.near.outfits;
		const wet = rain + snowfall * 0.25;
		this.uniforms.uRain!.value = wet;
		(this.uniforms.uEye!.value as Vector3).copy(frame.camera.position);
		const [sit, pass] = [sittingNow(frame.air), passingNow(frame.air)];
		this.share[SCENES.indexOf('park')] = sit;
		this.share[SCENES.indexOf('market')] = Math.min(sit * 0.9 + 0.06 * pass, 1);
		this.share[SCENES.indexOf('walk')] = pass;
		this.share[SCENES.indexOf('square')] = pass;
		this.near.update(frame, this.share, wet);
		this.shown.update(frame, this.share);
	}

	dispose(): void {
		for (const it of this.done) it();
	}
}
