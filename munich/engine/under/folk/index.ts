// The people below the streets, drawn by the people's own code: its bodies, clothes and pictures
// for the distance. The stations' lamps light them instead of the sun, and they throw no shadow on
// the map of the street above. They are made when somebody first goes down.
import {
	Group,
	type IUniform,
	type MeshStandardMaterial,
	Vector3,
	type WebGLRenderer
} from 'three';
import type { Season } from '../../../film/types';
import { closeChest, openChest } from '../../lake/chest';
import type { Frame, Quality } from '../../part';
import { SCENES } from '../../people/crowd';
import { farPeople, footShadows, Shown } from '../../people/far';
import { table } from '../../people/library';
import { bakePoses, ROWS, WIDTH } from '../../people/motion/clips';
import { Near, wear } from '../../people/near';
import { pictureNumber } from '../../people/pictures';
import { inBlocks, People } from '../../people/table';
import { lookOf } from '../../people/wardrobe';
import type { DarkUniforms } from '../dark';
import type { Ways } from '../data';
import type { Floor } from '../plan';
import type { Soon } from '../soon';
import type { Fleet } from '../trains/fleet';
import { inStation } from './light';
import { MOST, Riders, SEES } from './riders';
import { whoIsBelow } from './who';
import { off } from '../../render/off';

/** Share of the fullest platform, by the hour: work begins, work ends, the last train. */
const DAY: readonly (readonly [number, number])[] = [
	...([
		[0, 0.3],
		[1.5, 0.06],
		[4, 0.03],
		[6, 0.35],
		[8, 0.95],
		[10, 0.5]
	] as const),
	...([
		[13, 0.6],
		[17, 1],
		[19, 0.75],
		[22, 0.45],
		[24, 0.3]
	] as const)
];
export function fullAt(hour: number): number {
	const h = ((hour % 24) + 24) % 24;
	const i = Math.max(
		DAY.findIndex(([at]) => at > h),
		1
	);
	const [[a, p], [b, q]] = [DAY[i - 1]!, DAY[i]!];
	return p + ((q - p) * (h - a)) / (b - a);
}

/** Bodies are by far the most a station costs: a weak card gets fewer people, and fewer full cars. */
export const FEWER: Record<Quality, { share: number; cars: number }> = {
	low: { share: 0.35, cars: 1 },
	medium: { share: 0.7, cars: 2 },
	high: { share: 1, cars: MOST }
};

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

	constructor(renderer: WebGLRenderer, ways: Ways, floors: Floor[], dark: DarkUniforms) {
		const { people, lanes } = whoIsBelow(ways, floors);
		this.people = new People(inBlocks(people), lanes, () => 0);
		const { library, wardrobe, texture } = this.chest;
		const poses = table(bakePoses(), WIDTH, ROWS);
		const uniforms: Record<string, IUniform> = {
			uLibrary: { value: texture },
			uPeople: { value: this.people.texture },
			uWays: { value: this.people.ways },
			uPoses: { value: poses },
			uRain: { value: 0 },
			uCrowd: { value: this.share },
			uEye: { value: new Vector3() }
		};
		this.uniforms = uniforms;
		this.near = new Near(
			...([this.people, library, this.dress('summer')] as const),
			...([uniforms, wardrobe.id('umbrella')] as const)
		);
		// The sun's shadow maps belong to the street above.
		this.near.shadows.visible = false;
		this.shown = new Shown(this.people);
		const far = farPeople(this.shown, this.chest.pictures(renderer), uniforms);
		far.castShadow = false;
		const feet = footShadows(this.shown, uniforms);
		inStation(this.near.bodies.material as MeshStandardMaterial, dark);
		inStation(far.material as MeshStandardMaterial, dark);
		this.object.add(this.near.object, far, feet);
		// Before the unseen sheets over the stairs (entrances.ts), so that the street sees them too.
		this.object.renderOrder = this.near.object.renderOrder = -15;
		this.done = [
			() => this.near.dispose(),
			() => this.chest.unseen(),
			closeChest,
			() => this.people.dispose(),
			() => poses.dispose(),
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
		const { season, hour } = frame.air;
		if (season !== this.season) this.near.outfits = this.dress((this.season = season));
		(this.uniforms.uEye!.value as Vector3).copy(frame.camera.position);
		this.share.fill(fullAt(hour) * FEWER[frame.quality].share);
		const { above } = frame;
		// Whoever stands below is at no height over the people there.
		frame.above = 1.65;
		this.near.update(frame, this.share, 0);
		this.shown.update(frame, this.share);
		frame.above = above;
	}

	dispose(): void {
		for (const it of this.done) it();
	}
}

/** The people of one station at a time: whoever rides to the next one finds that one's. */
export class Folks {
	readonly object = new Group();
	private now?: Folk;
	private place = '';
	private riders?: Riders;

	constructor(
		private readonly renderer: WebGLRenderer,
		private readonly ways: Ways,
		private readonly dark: DarkUniforms,
		private readonly soon: Soon
	) {
		this.object.name = 'folk';
	}

	/** `floor` is the one the eye is on or looks down to, or nothing far from every station. */
	update(frame: Frame, floor: Floor | null, fleet: Fleet): void {
		if (floor) this.atStation(frame, floor);
		if (this.now) {
			const { object } = this.now;
			object.visible = !!floor && (!frame.dt || this.soon.warm(object));
		}
		if (fleet.object.visible) this.inTrains(frame, fleet);
		else if (this.riders) this.riders.object.visible = false;
	}

	private inTrains(frame: Frame, fleet: Fleet): void {
		const eye = frame.camera.position;
		if (!this.riders) {
			let some = false;
			fleet.around(eye, SEES, 1, () => {
				some = true;
			});
			if (!some) return;
			this.riders = new Riders(this.dark);
			this.object.add(this.riders.object);
		}
		const { riders } = this;
		riders.object.visible = true;
		const { share, cars } = FEWER[frame.quality];
		riders.begin((0.25 + 0.75 * fullAt(frame.air.hour)) * share);
		fleet.around(eye, SEES, cars, ({ look, crowd, matrix }) =>
			riders.fill(look, crowd, matrix, frame)
		);
		riders.end();
	}

	/** Has the people of a station dressed and compiled before anybody looks down at them. */
	prepare(floor: Floor): void {
		this.come(floor);
		if (!this.soon.warm(this.now!.object) || this.riders) return;
		this.riders = new Riders(this.dark);
		this.riders.object.visible = false;
		this.object.add(this.riders.object);
		this.soon.warm(this.riders.first());
	}

	private atStation(frame: Frame, floor: Floor): void {
		this.come(floor);
		this.now!.update(frame);
	}

	private come(floor: Floor): void {
		const place = floor.folder ?? floor.name;
		if (place !== this.place) {
			const floors = this.ways.floors.filter((f) => (f.folder ?? f.name) === place);
			const last = this.now;
			// The new ones first, so that the chest of clothes they share stays open.
			this.now = new Folk(this.renderer, this.ways, floors, this.dark);
			if (last) this.object.remove(last.object);
			last?.dispose();
			this.now.object.visible = false;
			this.object.add(this.now.object);
			this.place = place;
		}
	}

	dispose(): void {
		this.now?.dispose();
		this.riders?.dispose();
	}
}
