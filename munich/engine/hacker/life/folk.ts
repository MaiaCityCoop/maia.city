// Draws everybody of the bridge with the people's own code: its bodies, clothes, pictures for the
// distance and shadows. Made when somebody first comes near.
import { Group, type IUniform, Vector3, type WebGLRenderer } from 'three';
import type { HeightAt } from '../../../city/height';
import type { Season } from '../../../film/types';
import { closeChest, openChest } from '../../lake/chest';
import type { Frame } from '../../part';
import { SCENES } from '../../people/crowd';
import { farPeople, footShadows, Shown } from '../../people/far';
import { table } from '../../people/library';
import { bakePoses, ROWS, WIDTH } from '../../people/motion/clips';
import { Near, wear } from '../../people/near';
import { pictureNumber } from '../../people/pictures';
import { inBlocks, People } from '../../people/table';
import { lookOf } from '../../people/wardrobe';
import { everybody, passingNow, sittingNow } from './crowd';
import { off } from '../../render/off';

export class Folk {
	readonly object = new Group();
	private readonly uniforms: Record<string, IUniform>;
	private readonly people: People;
	private readonly near: Near;
	private readonly shown: Shown;
	private readonly chest = openChest();
	private readonly share = new Float32Array(SCENES.length);
	private readonly done: (() => void)[];
	private season: Season = 'summer';

	constructor(renderer: WebGLRenderer, city: HeightAt, land: HeightAt) {
		const { people, ways } = everybody(city, land);
		this.people = new People(inBlocks(people), ways, city);
		const { library, wardrobe, texture } = this.chest;
		this.uniforms = {
			uLibrary: { value: texture },
			uPeople: { value: this.people.texture },
			uWays: { value: this.people.ways },
			uPoses: { value: table(bakePoses(), WIDTH, ROWS) },
			uRain: { value: 0 },
			uCrowd: { value: this.share },
			uEye: { value: new Vector3() }
		};
		const { uniforms } = this;
		this.near = new Near(
			...([this.people, library, this.dress('summer')] as const),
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

	private dress(season: Season) {
		const { list } = this.people;
		const looks = list.map((p) => lookOf(p, season));
		looks.forEach((look, i) => {
			this.people.dress(i, look, pictureNumber(look.picture), pictureNumber('rainyStill'));
		});
		this.people.texture.needsUpdate = true;
		return wear(looks, list.length, this.chest.wardrobe);
	}

	update(frame: Frame): void {
		const { season, rain, snowfall } = frame.air;
		if (season !== this.season) this.near.outfits = this.dress((this.season = season));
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
