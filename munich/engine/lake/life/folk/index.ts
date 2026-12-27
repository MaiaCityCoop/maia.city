// The people of the shore, drawn by the people's own code: its bodies, clothes, pictures for the
// distance and shadows under the feet, with a table of poses that knows how to jog and to feed
// ducks. This file only brings them together.
import { Group, type IUniform, Vector3, type WebGLRenderer } from 'three';
import type { Season } from '../../../../film/types';
import type { Frame } from '../../../part';
import { crowdAt, SCENES } from '../../../people/crowd';
import { farPeople, footShadows, Shown } from '../../../people/far';
import { Library, table } from '../../../people/library';
import { bakePoses, ROWS, WIDTH } from '../../../people/motion/clips';
import { Near, wear } from '../../../people/near';
import { pictureNumber, takePictures } from '../../../people/pictures';
import { People, type Place } from '../../../people/table';
import { lookOf } from '../../../people/wardrobe';
import { BENCHES, groundAt, PATHS, toBank } from '../../place';
import type { Comer } from '../ways/shy';
import { type Guest, guests, LANES } from './cast';
import { shorePoses } from './moves';
import { roundOf, smoothRound, waysOf } from './round';
import { ShoreWardrobe } from './things';

/** Corners of the way round the lake; between them the shortest mapped way counts. */
const CORNERS = [
	[1391, -2473],
	[1516, -2142],
	[1563, -2093],
	[1683, -2446],
	[1686, -2609],
	[1654, -2728],
	[1554, -2714]
] as const;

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

	constructor(renderer: WebGLRenderer) {
		const round = smoothRound(roundOf(PATHS, CORNERS), 0.8);
		const ways = waysOf(round, LANES, groundAt);
		const all = sorted(guests({ toBank, benches: BENCHES }, ways.loops));
		const list = all.map((g) => g.person);
		const people = new People(list, ways, groundAt);
		const library = new Library();
		const wardrobe = new ShoreWardrobe(library);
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
			...{ uLibrary: { value: null }, uPeople: { value: people.texture } },
			...{ uWays: { value: people.ways }, uPoses: { value: null } },
			...{ uRain: { value: 0 }, uCrowd: { value: this.crowd }, uEye: { value: new Vector3() } }
		};
		uniforms.uLibrary!.value = library.texture();
		// The pictures for the distance show the city's own moves; only then the shore's take over.
		const street = table(bakePoses(), WIDTH, ROWS);
		uniforms.uPoses!.value = street;
		const pictures = takePictures(renderer, library, wardrobe, uniforms);
		street.dispose();
		const poses = table(shorePoses(), WIDTH, ROWS);
		uniforms.uPoses!.value = poses;
		this.near = new Near(people, library, this.dress('summer'), uniforms, wardrobe.id('umbrella'));
		this.shown = new Shown(people);
		const far = farPeople(this.shown, pictures, uniforms);
		const feet = footShadows(this.shown, uniforms);
		this.object.add(this.near.object, far, feet);
		this.people = people;
		this.uniforms = uniforms;
		this.done = [
			() => this.near.dispose(),
			...[far, feet].map((mesh) => () => {
				mesh.geometry.dispose();
				mesh.customDepthMaterial?.dispose();
			}),
			...[pictures, people, poses].map((it) => () => it.dispose())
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
