// The people of the fair, drawn by the city's own code for people: bodies near by, a picture each
// further off, a soft shadow under every pair of feet. They have a chest of clothes of their own,
// opened when the first tent stands and given back when the fair is over.
import {
	type DataTexture,
	Group,
	type IUniform,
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
import { Near, wear } from '../../people/near';
import { pictureNumber, takePictures } from '../../people/pictures';
import { inBlocks, People } from '../../people/table';
import { inFairLight } from '../look/light';
import { FairWardrobe } from './clothes';
import { festive } from './looks';
import type { Folk } from './places';
import { Press } from './press';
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

export class FairPeople {
	readonly object = new Group();
	readonly people: People;
	private readonly library = new Library(SHELF);
	private readonly wardrobe = new FairWardrobe(this.library);
	private readonly texture: DataTexture;
	private readonly poses: DataTexture;
	private readonly pictures: WebGLRenderTarget;
	private readonly uniforms: Record<string, IUniform>;
	private readonly near: Near;
	private readonly shown: Shown;
	private readonly share = new Float32Array(SCENES.length);
	private readonly press: Press;
	private season: Season = 'autumn';
	/** In warm dry weather most come in shirts and blouses. */
	private warm = true;
	private last = -9;

	constructor(renderer: WebGLRenderer, height: HeightAt, { ways, people, extras }: Folk) {
		const seated = (p: Person): Person =>
			p.place === 'table' ? { ...p, y: lift(festive(p, 'autumn').scale) } : p;
		this.people = new People(inBlocks(people.map(seated)), ways, height);
		this.press = new Press(this.people, extras);
		this.texture = this.library.texture();
		this.poses = table(fairPoses(), WIDTH, ROWS) as DataTexture;
		this.uniforms = {
			uLibrary: { value: this.texture },
			uPeople: { value: this.people.texture },
			uWays: { value: this.people.ways },
			uPoses: { value: this.poses },
			uRain: { value: 0 },
			uCrowd: { value: this.share },
			uEye: { value: new Vector3() }
		};
		const { uniforms, wardrobe } = this;
		wardrobe.posing = true;
		this.pictures = takePictures(renderer, this.library, wardrobe, {
			uLibrary: uniforms.uLibrary!,
			uPoses: uniforms.uPoses!
		});
		wardrobe.posing = false;
		this.near = new Near(
			this.people,
			this.library,
			this.dress('autumn'),
			uniforms,
			wardrobe.id('umbrella')
		);
		this.shown = new Shown(this.people);
		const far = farPeople(this.shown, this.pictures, uniforms);
		inFairLight(inTracht(this.near.bodies.material as MeshStandardMaterial));
		inFairLight(far.material as MeshStandardMaterial);
		this.object.add(this.near.object, far, footShadows(this.shown, uniforms));
	}

	private dress(season: Season) {
		const { list } = this.people;
		const looks = list.map((p) => festive(p, season, this.warm));
		looks.forEach((look, i) => {
			const wet = list[i]!.loop ? 'rainy' : 'rainyStill';
			this.people.dress(i, look, pictureNumber(look.picture), pictureNumber(wet));
		});
		this.people.texture.needsUpdate = true;
		return wear(looks, list.length, this.wardrobe);
	}

	/** The chest of clothes, for others of the fair who dress from it. */
	get chest() {
		const { library, wardrobe, texture } = this;
		return { library, wardrobe, texture };
	}

	/** `full` is how crowded it is, 0 to 1. */
	update(frame: Frame, full: number): void {
		const { season, rain, snowfall } = frame.air;
		const wet = rain + snowfall * 0.25;
		const warm = wet < 0.2;
		if (season !== this.season || warm !== this.warm) {
			this.warm = warm;
			this.near.outfits = this.dress((this.season = season));
		}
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
		this.people.dispose();
		for (const kept of [this.texture, this.poses, this.pictures]) kept.dispose();
	}
}
