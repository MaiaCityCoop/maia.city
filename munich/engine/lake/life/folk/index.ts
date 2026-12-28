// The people of the shore, drawn by the people's own code: its bodies, clothes, pictures for the
// distance and shadows under the feet, with a table of poses that knows how to jog and to feed
// ducks. This file only brings them together.
import { Group, type IUniform, Vector3, type WebGLRenderer } from 'three';
import type { Season } from '../../../../film/types';
import type { Frame } from '../../../part';
import { crowdAt, SCENES } from '../../../people/crowd';
import { farPeople, footShadows, Shown } from '../../../people/far';
import { table } from '../../../people/library';
import { ROWS, WIDTH } from '../../../people/motion/clips';
import { Near, wear } from '../../../people/near';
import { pictureNumber } from '../../../people/pictures';
import { People, type Place } from '../../../people/table';
import { lookOf } from '../../../people/wardrobe';
import { closeChest, openChest } from '../../chest';
import { BENCHES, groundAt, toBank } from '../../place';
import type { Comer } from '../ways/shy';
import { roundTheLake } from './around';
import { type Guest, guests, LANES } from './cast';
import { shorePoses } from './moves';
import { waysOf } from './round';
import { off } from '../../../render/off';
import { pause } from '../../../render/queue';

/** The people's table keeps everybody of one loop together, and those who stay by their place. */
function sorted(all: readonly Guest[]): Guest[] {
	const cell = ({ person: p }: Guest) => Math.floor(p.x / 48) * 1000 + Math.floor(p.z / 48);
	const goes = all.filter((g) => g.person.loop);
	return [...goes, ...all.filter((g) => !g.person.loop).sort((a, b) => cell(a) - cell(b))];
}

export class Folk {
	readonly object = new Group();
	readonly people: People;
	readonly near: Near;
	private readonly crowd = new Float32Array(SCENES.length);
	private readonly shown: Shown;
	private readonly uniforms: Record<string, IUniform>;
	private readonly done: (() => void)[];
	private readonly place: Place = { x: 0, y: 0, z: 0, heading: 0 };
	private season: Season = 'summer';
	private readonly dress: (season: Season) => ReturnType<typeof wear>;

	/** Whoever is there, found and dressed one step after the other. */
	static *gathered(renderer: WebGLRenderer): Generator<void, Folk> {
		const ways = yield* pause(waysOf(yield* pause(yield* roundTheLake()), LANES, groundAt));
		const all = yield* pause(sorted(guests({ toBank, benches: BENCHES }, ways.loops)));
		const list = all.map((g) => g.person);
		const people = yield* pause(new People(list, ways, groundAt));
		const poses = yield* pause(table(shorePoses(), WIDTH, ROWS));
		return new Folk(renderer, all, people, poses);
	}

	private constructor(
		renderer: WebGLRenderer,
		all: readonly Guest[],
		people: People,
		poses: ReturnType<typeof table>
	) {
		const { list } = people;
		const chest = openChest();
		const { library, wardrobe } = chest;
		this.dress = (season) => {
			const looks = all.map(({ person, wears }) => {
				const look = lookOf(person, season);
				wears?.(look);
				return look;
			});
			looks.forEach((look, i) => {
				const wet = pictureNumber(list[i]!.loop ? 'rainy' : 'rainyStill');
				people.dress(i, look, pictureNumber(look.picture), wet);
			});
			people.texture.needsUpdate = true;
			return wear(looks, list.length, wardrobe);
		};
		const uniforms: Record<string, IUniform> = {
			...{ uLibrary: { value: chest.texture }, uPeople: { value: people.texture } },
			...{ uWays: { value: people.ways }, uPoses: { value: poses } },
			...{ uRain: { value: 0 }, uCrowd: { value: this.crowd }, uEye: { value: new Vector3() } }
		};
		this.near = new Near(people, library, this.dress('summer'), uniforms, wardrobe.id('umbrella'));
		this.shown = new Shown(people);
		const far = farPeople(this.shown, chest.pictures(renderer), uniforms);
		const feet = footShadows(this.shown, uniforms);
		this.object.add(this.near.object, far, feet);
		this.people = people;
		this.uniforms = uniforms;
		this.done = [
			() => this.near.dispose(),
			() => off(far, feet),
			() => people.dispose(),
			() => uniforms.uPoses!.value.dispose(),
			() => chest.unseen(),
			closeChest
		];
	}

	update(frame: Frame): void {
		const { air, camera } = frame;
		if (air.season !== this.season) this.near.outfits = this.dress((this.season = air.season));
		const rain = air.rain + air.snowfall * 0.25;
		this.uniforms.uRain!.value = rain;
		(this.uniforms.uEye!.value as Vector3).copy(camera.position);
		crowdAt(air, this.crowd);
		this.near.update(frame, this.crowd, rain);
		this.shown.update(frame, this.crowd);
	}

	/** The nearest people, for the birds to step aside; those with bread are welcome closer. */
	gather({ camera, time }: Frame, out: readonly Comer[]): void {
		const { people, place } = this;
		const { x, z } = camera.position;
		let n = 0;
		for (let i = 0; i < people.list.length && n < out.length; i++) {
			if (people.rank(i) >= this.crowd[people.scene[i]!]!) continue;
			people.whereIs(i, time, place);
			if (Math.hypot(place.x - x, place.z - z) > 60) continue;
			const p = people.list[i]!;
			const c = out[n++]!;
			c.x = place.x;
			c.z = place.z;
			c.speed = p.loop?.pace ?? 0;
			c.reach = p.kind === 'dog' ? 2.4 : p.loop ? 1.1 : 0.7;
		}
		for (; n < out.length; n++) out[n]!.reach = 0;
	}

	dispose(): void {
		for (const it of this.done) it();
	}
}
