// All that grows in a city that comes as one goes. Every tree of Munich is there from the start, as a
// few bytes (grove.ts) and as a picture on the card (cards.ts), so there is none to be missed or to
// pop up; those around the eye are living ones, grown by the worker. Hedges and beds come tile by
// tile (part.ts). Films, kept versions and computers plant the whole city at once (engine/plants).
//
// What trees share, and who holds it: the models' corners, the picture of leaves and the sheet of far
// trees belong to this one object for as long as it stands. A new season swaps leaves in place.
import { type BufferAttribute, Group, Mesh } from 'three';
import type { HeightAt } from '../../../city/height';
import type { Season } from '../../../film/types';
import type { Member } from '../../move/offers';
import type { Frame, Turn } from '../../part';
import type { Kit } from '../../parts';
import { willowPicture } from '../../plants/willow';
import { bloom } from '../../plants/bedding';
import { drawing } from '../../plants/leaves';
import { Living, type Shape } from '../../plants/living';
import { Pictures } from '../../plants/pictures';
import { lent } from '../../plants/lent';
import { plants } from '../../plants/shade';
import { attributesOf } from '../../plants/stand';
import { carry } from '../../render/carry';
import { once } from '../../render/once';
import { slim } from '../../render/slim';
import { type Stream, whole } from '../index';
import { Cards } from './cards';
import { Underfoot } from './fallen';
import type { Addresses, Dress, Opened, Sapling } from './gardener';
import { Grove } from './grove';
import { GreenPart } from './part';
import { NearGreen } from './solid';

type Look = Shape & Pick<Dress, 'mean'>;
/** What of a model the page keeps: everything but its corners. */
const lookOf = ({ species, half, radius, near, far, mean }: Sapling): Look => ({
	...{ species, half, radius, near, far, mean }
});
const cornersOf = ({ index, ...arrays }: Sapling): BufferAttribute[] =>
	attributesOf({ arrays, index });

export class Green implements Member {
	readonly layer = 'trees';
	readonly object = new Group();
	readonly part: GreenPart;
	readonly grove: Grove;
	/** Trunks, hedges and crowns around whoever moves (engine/move). */
	readonly indoors: NearGreen;
	private readonly living: Living;
	private readonly cards: Cards;
	private readonly under: Underfoot;
	private readonly pictures: Pictures;
	private asked?: Season;
	private dressing?: Iterator<void>;

	constructor(
		{ renderer, height }: { renderer: Kit['renderer']; height: HeightAt },
		private readonly stream: Stream,
		{ trees, first, tiles }: Pick<Opened, 'trees' | 'first' | 'tiles'>,
		private readonly looks: Look[],
		private readonly corners: BufferAttribute[][],
		private worn: Season
	) {
		const ask = stream.helper.ask.green;
		this.grove = new Grove(trees, looks, first);
		this.living = new Living(this.grove, looks, corners);
		this.cards = new Cards(this.grove);
		this.under = new Underfoot(this.grove, height);
		this.pictures = new Pictures(renderer, looks, corners);
		this.part = new GreenPart(tiles, ask);
		this.indoors = new NearGreen(this.grove, tiles, (id) => ask.hedges(id));
		this.object.name = 'trees';
		lent.trees = { models: looks, first, corners };
		this.object.add(this.living.group, this.part.object, this.under.group);
		this.turned(worn);
		stream.add(this.part);
	}

	/** Lays out all trees, sends their corners to the card and paints them from afar, a step at a time.
	 * After that the page holds none of these numbers. */
	*settle(): Generator<unknown, void> {
		const { sender } = this.stream;
		for (const geometry of this.pictures.shapes) yield* sender.send(new Mesh(geometry));
		for (const mesh of this.cards.lay(this.living.own)) {
			yield* sender.send(mesh);
			this.living.group.add(mesh);
		}
		yield* this.pictures.shots();
	}

	/** A part of the city stands in its place now and plants it itself, or it has gone: in this very
	 * frame the trees of the map make room, or are back. */
	replace(name: string, there: boolean): void {
		this.grove.replace(name, there);
		for (const it of [this.cards, this.under, this.indoors]) it.again();
	}

	update(frame: Frame): void {
		const { season } = frame.air;
		if (this.asked !== season && (this.asked ?? this.worn) !== season) void this.wear(season);
		if (this.dressing?.next().done) this.dressing = undefined;
		this.living.update(frame);
		this.under.update(frame);
		const { eye } = this.stream;
		if (eye) this.indoors.update(eye.x, eye.z);
	}

	/** Whether every tree wears the season it shall. */
	get dressed(): boolean {
		return !this.asked && !this.dressing;
	}

	/** Asks for the leaves of another season; the trees keep their own until those are there. */
	private async wear(season: Season): Promise<void> {
		this.asked = season;
		const all = await this.stream.helper.ask.green.wear(season).catch(() => undefined);
		if (this.asked !== season) return;
		this.asked = undefined;
		// Without an answer it is asked again in the next frame that shows the season.
		if (!all) return;
		this.worn = season;
		this.dressing = this.change(season, all);
	}

	/** One model a frame: its leaves, and its picture for afar. */
	private *change(season: Season, all: Dress[]): Generator<void, void> {
		this.turned(season);
		const shots = this.pictures.shots();
		for (const [i, { leaf, tint, mean }] of all.entries()) {
			const [, , , leaves, tints] = this.corners[i]!;
			fill(leaves!, leaf);
			fill(tints!, tint);
			this.looks[i]!.mean = mean;
			shots.next();
			yield;
		}
		shots.next();
	}

	private turned(season: Season): void {
		this.worn = season;
		plants.uLeafy.value = season === 'winter' ? 0.15 : 1;
		bloom(season);
		for (const it of [this.grove, this.cards, this.under]) it.season(season);
	}

	/** After the stream has let go of whatever it held of it. */
	dispose(): void {
		this.asked = this.dressing = undefined;
		for (const it of [this.living, this.cards, this.under, this.part, this.pictures]) it.dispose();
		plants.uLeaves.value?.dispose();
		if (lent.trees?.corners === this.corners) lent.trees = undefined;
	}
}

/** New numbers for corners whose old ones the page has let go: on the card they lie in the same
 * place, and here they are gone again once they are there. */
function fill(corners: BufferAttribute, array: Float32Array | Uint8Array): void {
	corners.array = array;
	corners.needsUpdate = true;
	corners.onUpload(() => {
		corners.array = new (array.constructor as typeof Float32Array)(0);
	});
}

type Into = { turn: Turn; there?: Iterable<string>; season?: Season };
/** Opens all that grows. `there` names the parts of the city that stand for good and plant their own
 * place. */
export async function openGreen(
	kit: Pick<Kit, 'renderer' | 'height' | 'comes'>,
	stream: Stream,
	files: Addresses,
	{ turn, there = [], season = 'summer' }: Into
): Promise<Green> {
	const own = Object.fromEntries(Object.entries(files).map(([id, at]) => [id, whole(at)]));
	const asked = stream.helper.ask.green.open(own, season);
	// Whoever waits below hears of a failure; until then nobody has to.
	asked.catch(() => {});
	const anisotropy = Math.min(kit.renderer.capabilities.getMaxAnisotropy(), 4);
	const leaves = await turn(function* () {
		const texture = yield* drawing(anisotropy);
		// Later nobody can add the lake's willow to them: their numbers go with the first picture.
		if (kit.comes?.has('lake and Seehaus')) willowPicture(texture);
		yield* slim(texture, carry.side);
		return once(texture);
	});
	const opened = await asked;
	const all = await turn(function* () {
		// The leaves of every city hang in one place; whoever opened last has the say.
		plants.uLeaves.value = leaves;
		const [looks, corners] = [opened.saplings.map(lookOf), opened.saplings.map(cornersOf)];
		opened.saplings = [];
		const green = new Green(kit, stream, opened, looks, corners, season);
		for (const name of there) green.replace(name, true);
		yield* green.settle();
		return green;
	});
	return all;
}
