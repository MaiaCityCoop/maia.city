// The guests: the city's own people, in a table of their own because they sit differently here.
// Who sits where comes from plan.ts; who has come at this hour, too.
import { Group, type IUniform, type Mesh, type MeshStandardMaterial, Vector3 } from 'three';
import type { Season } from '../../../film/types';
import { type Person, SCENES, someone } from '../../people/crowd';
import { farPeople, footShadows, Shown } from '../../people/far';
import { table } from '../../people/library';
import { ROWS, WIDTH } from '../../people/motion/clips';
import { Near, wear } from '../../people/near';
import { pictureNumber } from '../../people/pictures';
import { chance } from '../../people/random';
import { inBlocks, People } from '../../people/table';
import { type Look, lookOf } from '../../people/wardrobe';
import type { Frame } from '../../part';
import { closeChest, openChest } from '../chest';
import type { LakeKit } from '../parts';
import { dappled } from './dapple';
import { floorAt } from './floor';
import { SEATS, type Seat } from './plan';
import { gardenPoses } from './poses';
import { walking } from './walks';
import { off } from '../../render/off';
import { pause } from '../../render/queue';

const HERE = SCENES.indexOf('table');

/** What a guest does: one in four has the mug in hand, a few laugh, the rest talk or listen. */
export function doingOf(seat: Seat): 'dine' | 'talk' | 'rest' | 'sit' {
	const luck = chance(seat.seed, 21);
	if (seat.child) return luck < 0.5 ? 'sit' : 'talk';
	return luck < 0.27 ? 'dine' : luck < 0.52 ? 'talk' : luck < 0.68 ? 'rest' : 'sit';
}

/**
 * How far a body is lifted so that its elbows come to lie on the boards. Tall people need nothing,
 * small ones sit a little higher on the bench than they would.
 */
const lift = (scale: number, child: boolean): number =>
	child ? 0.475 - 0.46 * scale : 0.822 - 0.805 * scale;

function guests(): Person[] {
	return SEATS.map((seat) => {
		const one = someone(seat.seed + 5_000_000, {
			...{ x: seat.x, z: seat.z, heading: seat.heading, rank: seat.rank },
			...{ kind: seat.child ? 'child' : 'adult', doing: doingOf(seat) },
			...{ place: 'table', seated: true }
		});
		return { ...one, y: lift(lookOf(one, 'summer').scale, seat.child) };
	});
}

export class Crowd {
	readonly object = new Group();
	readonly uniforms: Record<string, IUniform>;
	readonly people: People;
	private readonly near: Near;
	/** Whoever is far off, as pictures, and the shade under their feet. */
	private readonly afar: readonly Mesh[];
	private readonly shown: Shown;
	private readonly chest = openChest();
	private readonly share = new Float32Array(SCENES.length);
	private season: Season = 'summer';

	/** Whoever is there, found and seated one step after the other. */
	static *gathered(kit: Pick<LakeKit, 'renderer'>): Generator<void, Crowd> {
		const { ways, people: walkers } = yield* walking();
		const all = yield* pause(inBlocks([...walkers, ...guests()]));
		const people = yield* pause(new People(all, ways, floorAt));
		const poses = yield* pause(table(gardenPoses(), WIDTH, ROWS));
		return new Crowd(kit, people, poses);
	}

	private constructor(
		{ renderer }: Pick<LakeKit, 'renderer'>,
		people: People,
		poses: ReturnType<typeof table>
	) {
		this.people = people;
		const { library, wardrobe, texture } = this.chest;
		this.uniforms = {
			uLibrary: { value: texture },
			uPeople: { value: this.people.texture },
			uWays: { value: this.people.ways },
			uPoses: { value: poses },
			uRain: { value: 0 },
			uCrowd: { value: this.share },
			uEye: { value: new Vector3() }
		};
		const { uniforms } = this;
		this.near = new Near(
			...([this.people, library, this.dress('summer')] as const),
			...([uniforms, wardrobe.id('umbrella')] as const)
		);
		// The light through the leaves moves over the guests as it does over their tables.
		dappled(this.near.bodies.material as MeshStandardMaterial);
		this.shown = new Shown(this.people);
		this.afar = [
			farPeople(this.shown, this.chest.pictures(renderer), uniforms),
			footShadows(this.shown, uniforms)
		];
		this.object.add(this.near.object, ...this.afar);
	}

	private dress(season: Season) {
		const { list } = this.people;
		const looks = list.map((p) => summery(p, lookOf(p, season), season));
		looks.forEach((look, i) => {
			const wet = list[i]!.loop ? 'rainy' : 'rainyStill';
			this.people.dress(i, look, pictureNumber(look.picture), pictureNumber(wet));
		});
		this.people.texture.needsUpdate = true;
		return wear(looks, list.length, this.chest.wardrobe);
	}

	/** `share` is how full the garden is, 0 to 1. */
	update(frame: Frame, share: number): void {
		const { season, rain, snowfall } = frame.air;
		if (season !== this.season) this.near.outfits = this.dress((this.season = season));
		const wet = rain + snowfall * 0.25;
		this.uniforms.uRain!.value = wet;
		(this.uniforms.uEye!.value as Vector3).copy(frame.camera.position);
		this.share.fill(share);
		this.share[HERE] = share;
		this.object.visible = share > 0;
		this.near.update(frame, this.share, wet);
		this.shown.update(frame, this.share);
	}

	dispose(): void {
		this.near.dispose();
		off(...this.afar);
		this.chest.unseen();
		closeChest();
		this.people.dispose();
		(this.uniforms.uPoses!.value as { dispose(): void }).dispose();
	}
}

/** Tops as an evening photograph has them: white, grey, navy, wine, now and then a colour. */
const TOPS = [
	0xe8e4da, 0xf0eee8, 0xe9e6e0, 0xdedcd6, 0xc9ccce, 0xb8382f, 0x7fa864, 0xc8ac62, 0xc79aa0,
	0x5a5d60, 0x33363b, 0x1f242d, 0x26324a, 0x4b2529, 0x6b7378, 0x8d9aa3, 0x59634c, 0x7c3a34,
	0xb7a68c, 0x93a7b6
];
const HATS: Record<string, string> = { 'hair-cap': 'hair-short', 'hair-sunhat': 'hair-long' };

/** Under the leaves nearly everybody takes the hat off, and few wear a loud colour. */
function summery(p: Person, look: Look, season: Season): Look {
	if (season !== 'summer') return look;
	const bare = chance(p.seed, 76) < 0.72;
	look.pieces = look.pieces.map((piece) => (bare && HATS[piece]) || piece);
	if (!look.pieces.includes('dress') || chance(p.seed, 77) < 0.5)
		look.colours[2] = TOPS[Math.floor(chance(p.seed, 78) * TOPS.length)]!;
	return look;
}
