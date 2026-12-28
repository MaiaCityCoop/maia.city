// The people of the southern walk, drawn by the people's own code with the bodies and clothes of
// the lake's chest and a table of poses of their own. This file only brings them together.
import { Group, type IUniform, Vector3, type WebGLRenderer, type WebGLRenderTarget } from 'three';
import type { HeightAt } from '../../../city/height';
import type { Season } from '../../../film/types';
import { type Chest, closeChest, openChest } from '../../lake/chest';
import type { Frame } from '../../part';
import { crowdAt, SCENES } from '../../people/crowd';
import { farPeople, footShadows, Shown } from '../../people/far';
import { table } from '../../people/library';
import type { Ways } from '../../people/loops';
import { clip, ROWS, WIDTH } from '../../people/motion/clips';
import { Near, wear } from '../../people/near';
import { PER_PERSON } from '../../people/people-glsl';
import { pictureNumber, takePictures } from '../../people/pictures';
import { People } from '../../people/table';
import { lookOf } from '../../people/wardrobe';
import { fullness } from '../things';
import { stuff } from '../things/field';
import { type Guest, LAWN } from './cast';
import { riverPoses } from './poses';
import { Bicycles, RIDE, type Rider } from './ride';
import { off } from '../../render/off';
import { pause } from '../../render/queue';

type Uniforms = Record<string, IUniform>;

/** The people's table keeps everybody of one loop together, and those who stay by their place. */
function sorted(all: readonly Guest[]): Guest[] {
	const cell = ({ person: p }: Guest) => Math.floor(p.x / 48) * 1000 + Math.floor(p.z / 48);
	const goes = all.filter((g) => g.person.loop);
	return [...goes, ...all.filter((g) => !g.person.loop).sort((a, b) => cell(a) - cell(b))];
}

/** Far off somebody who lies must lie, so these pictures are taken in the river's own poses. They
 * are the same on both walks, so whoever comes second gets the first one's. */
let taken: { target: WebGLRenderTarget; users: number } | undefined;
function openPictures(renderer: WebGLRenderer, { library, wardrobe }: Chest, uniforms: Uniforms) {
	taken ??= { target: takePictures(renderer, library, wardrobe, uniforms), users: 0 };
	taken.users++;
	return taken.target;
}
function closePictures(): void {
	if (!taken || --taken.users > 0) return;
	taken.target.dispose();
	taken = undefined;
}

export class Bathers {
	readonly object = new Group();
	private near!: Near;
	private shown!: Shown;
	private readonly crowd = new Float32Array(SCENES.length);
	private readonly uniforms: Uniforms;
	private readonly pictures: WebGLRenderTarget;
	private flat!: ReturnType<typeof farPeople>[];
	private readonly bicycles: Bicycles;
	private readonly paint = stuff();
	private season: Season = 'summer';

	/** Brings them together, a few milliseconds at every step. */
	static *gathered(
		renderer: WebGLRenderer,
		ways: Ways,
		guests: readonly Guest[],
		ground: HeightAt
	): Generator<void, Bathers> {
		const all = sorted(guests);
		const persons = all.map((g) => g.person);
		const people = yield* pause(new People(persons, ways, ground));
		const chest = yield* pause(openChest());
		const poses = yield* pause(table(riverPoses(), WIDTH, ROWS));
		const own = yield* pause(new Bathers(renderer, all, people, chest, poses));
		const looks = own.looks('summer');
		yield;
		own.drawn(yield* pause(own.dress(looks)));
		return own;
	}

	private constructor(
		renderer: WebGLRenderer,
		private readonly all: readonly Guest[],
		private readonly people: People,
		private readonly chest: Chest,
		poses: ReturnType<typeof table>
	) {
		this.object.name = 'people by the river';
		const riders = this.all.flatMap(({ rides }, i): Rider[] => (rides ? [{ i, tint: rides }] : []));
		// The people's table gives everybody on a way a walk; some ride and some swim.
		this.all.forEach(({ rides, moves }, i) => {
			const move = rides ? RIDE : moves;
			if (move) this.people.rows[(i * PER_PERSON + 1) * 4 + 2] = clip(move);
		});
		this.bicycles = new Bicycles(this.people, riders, this.paint, this.object);
		this.uniforms = {
			...{ uLibrary: { value: chest.texture }, uPeople: { value: people.texture } },
			...{ uWays: { value: people.ways }, uPoses: { value: poses } },
			...{ uRain: { value: 0 }, uCrowd: { value: this.crowd }, uEye: { value: new Vector3() } }
		};
		this.pictures = openPictures(renderer, chest, {
			uLibrary: this.uniforms.uLibrary!,
			uPoses: this.uniforms.uPoses!
		});
	}

	private drawn(dress: ReturnType<typeof wear>): void {
		const { library, wardrobe } = this.chest;
		this.near = new Near(this.people, library, dress, this.uniforms, wardrobe.id('umbrella'));
		this.shown = new Shown(this.people);
		this.flat = [
			farPeople(this.shown, this.pictures, this.uniforms),
			footShadows(this.shown, this.uniforms)
		];
		this.object.add(this.near.object, ...this.flat);
	}

	private looks = (season: Season) =>
		this.all.map(({ person, wears }) => {
			const look = lookOf(person, season);
			wears?.(look, season);
			return look;
		});

	private dress(looks: ReturnType<Bathers['looks']>): ReturnType<typeof wear> {
		looks.forEach((look, i) => {
			const wet = pictureNumber(this.all[i]!.person.loop ? 'rainy' : 'rainyStill');
			this.people.dress(i, look, pictureNumber(look.picture), wet);
		});
		this.people.texture.needsUpdate = true;
		return wear(looks, looks.length, this.chest.wardrobe);
	}

	update(frame: Frame): void {
		const { air, camera } = frame;
		if (air.season !== this.season) {
			this.season = air.season;
			this.near.outfits = this.dress(this.looks(air.season));
		}
		const rain = air.rain + air.snowfall * 0.25;
		this.uniforms.uRain!.value = rain;
		(this.uniforms.uEye!.value as Vector3).copy(camera.position);
		crowdAt(air, this.crowd);
		this.crowd[SCENES.indexOf(LAWN)] = fullness(air);
		const park = SCENES.indexOf('park');
		this.crowd[park] = Math.max(this.crowd[park]!, 0.01);
		this.bicycles.update(frame, this.crowd[park]!);
		this.near.update(frame, this.crowd, rain);
		this.shown.update(frame, this.crowd);
	}

	dispose(): void {
		this.near.dispose();
		this.bicycles.dispose();
		this.paint.dispose();
		off(...this.flat);
		this.people.dispose();
		this.uniforms.uPoses!.value.dispose();
		closePictures();
		closeChest();
	}
}
