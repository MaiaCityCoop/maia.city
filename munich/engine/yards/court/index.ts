// Every inner courtyard at eye level: its paving, what stands and grows in it, what hangs on its
// walls. Only the yards round the eye exist; they are furnished as one walks up to their gateways,
// a piece a frame. Each is three draws, and only those in sight are drawn: from the street the one
// behind the gateway one looks through, often none.
import { Group, Mesh, Vector3 } from 'three';
import type { HeightAt } from '../../../city/height';
import { readHouses } from '../../facades/houses';
import type { Indoors } from '../../move/space';
import type { Frame, Part } from '../../part';
import type { Kit } from '../../parts';
import { carry, FULL } from '../../render/carry';
import { mouthsOf, waysIn, type Yard, yardsIn } from '../plan';
import { tellSeats } from '../life/guests';
import { type Court, courtOf, drain } from './court';
import { merged } from './heap';
import { Glow } from './glow';
import { isOpen, Paved, regionOf, Town } from './region';
import { type Known, type Rect, within } from './site';
import { sees } from './sight';
import { floorSkin, leafSkin, solidSkin, turnYear } from './skins';
import { stemsIn } from './trees';

/** Metres from a yard's border within which it is drawn, how many at most, and from how high up. */
const [NEAR, MOST, HIGH] = [48, 5, 60];
/** Yards that stay furnished after one has left them. */
const KEPT = 14;
/** How many of them are drawn at once. */
const IN_SIGHT = 3;
/** On a phone only the yard one is in and the next one, without shadows of their own. */
const phone = () => carry.side < FULL.side;
/** Half a walker's width. */
const BODY = 0.3;
/** Metres in one frame that nobody travels: a cut, and all has to be there at once. */
const CUT = 40;

const radius = (y: Yard) => Math.sqrt(y.area / Math.PI) * 1.25;

/** Trees and sheds the map already has in the yards, by yard. */
export function knownIn(kit: Pick<Kit, 'baked'>): (y: Yard) => Known {
	const { at, trees } = kit.baked.props.arrays as Record<string, ArrayLike<number>>;
	const stems = Array.from({ length: trees!.length / 3 }, (_, i) => ({
		x: at![i * 3 + 1]! / 100,
		z: at![i * 3 + 2]! / 100,
		r: 0.25 + trees![i * 3 + 1]! / 700
	})).concat(stemsIn(kit.baked.buildings.arrays).map((t) => ({ ...t, r: 0.4 })));
	const list = (kit.baked.buildings.arrays.sheds ?? []) as ArrayLike<number>;
	const sheds = Array.from({ length: Math.floor(list.length / 8) }, (_, i): Rect => {
		const n = (k: number) => list[i * 8 + k]!;
		return {
			...{ x: n(0) / 100, z: n(1) / 100, turn: -n(3) / 1000 },
			...{ hx: n(4) / 200, hz: n(5) / 200, tall: n(6) / 100 }
		};
	});
	return ({ at: [x, z], ...y }) => {
		const reach = radius(y as Yard) * 1.6 + 12;
		const near = (t: { x: number; z: number }) => Math.hypot(t.x - x, t.z - z) < reach;
		return { trees: stems.filter(near), sheds: sheds.filter(near) };
	};
}

export type Maker = { yards: Yard[]; steps: (y: Yard) => Generator<void, Court> };
/** Reads the houses and the map's paving in pieces, then furnishes any yard it is asked for. */
function* makerSteps(baked: Kit['baked'], height: HeightAt): Generator<void, Maker> {
	const { arrays } = baked.buildings;
	const [ways, yards] = [waysIn(arrays, height), yardsIn(arrays)];
	const mouths = mouthsOf(ways);
	yield;
	const houses = readHouses(arrays);
	yield;
	const town = new Town(houses);
	yield;
	const paved = new Paved(baked.ground.arrays);
	yield;
	const known = knownIn({ baked });
	function* steps(y: Yard): Generator<void, Court> {
		const there = known(y);
		const taken = (x: number, z: number) =>
			there.sheds.some((t) => within(t, x, z, 0.5)) ||
			there.trees.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 0.4);
		const region = regionOf(y, town, paved, ways, mouths, taken);
		yield;
		// A shed outside of this yard's own walls belongs to its neighbour.
		const sheds = there.sheds.filter((t) => isOpen(region, t.x, t.z));
		return yield* courtOf(region, { trees: there.trees, sheds }, height);
	}
	return { yards, steps };
}

/** Whoever furnishes yards, without anything drawn: for gates and tools. */
export function makerOf(baked: Kit['baked'], height: HeightAt) {
	const { yards, steps } = drain(makerSteps(baked, height));
	return { yards, make: (y: Yard) => drain(steps(y)) };
}

const NAMES = ['floor of the yards', 'things in the yards', 'leaves in the yards'];
/** A furnished yard as it is drawn. */
type Slot = { court: Court; winter: boolean; object: Group; seen: boolean };

export class Courts implements Part {
	readonly layer = 'facades' as const;
	readonly object = new Group();
	readonly indoors: Indoors;
	private maker?: Maker;
	private opening?: Generator<void, Maker>;
	/** The yard that is being furnished, a piece a frame. */
	private job?: { id: number; work: Generator<void, Court> };
	private readonly made = new Map<number, Court>();
	private shown: Court[] = [];
	private winter = false;
	/** The yards round the eye, and where it was when they were last looked up. */
	private around: Yard[] = [];
	private readonly seen = new Vector3(Infinity, 0, 0);
	/** Where the eye was a frame ago. */
	private readonly last = new Vector3(Infinity, 0, 0);
	private readonly skins = [floorSkin(), solidSkin(), leafSkin()];
	private readonly slots = new Map<Court, Slot>();
	/** Yards that have to be asked again whether they are in sight, one in a frame. */
	private asked: Slot[] = [];
	private readonly askedAt = new Vector3(Infinity, 0, 0);
	private readonly glow: Glow;

	constructor(private readonly kit: Kit) {
		this.object.name = 'courts';
		this.glow = new Glow(kit, () => this.object.visible);
		this.object.add(this.glow.object);
		this.indoors = {
			floor: () => null,
			free: (x, y, z) => (this.stands(x, y, z) ? false : null)
		};
	}

	private stands(x: number, y: number, z: number): boolean {
		for (const { rects, cold } of this.shown)
			for (const t of this.winter ? rects.concat(cold.rects) : rects)
				if (this.winter && t.warm) continue;
				else if (Math.abs(t.x - x) < 6 && within(t, x, z, BODY))
					if (y < this.kit.height(t.x, t.z) + t.tall) return true;
		return false;
	}

	private near(eye: Vector3): Yard[] {
		if (eye.distanceToSquared(this.seen) < 1) return this.around;
		const { x, z } = this.seen.copy(eye);
		this.around = this.maker!.yards.map((y) => ({
			y,
			far: Math.hypot(y.at[0] - x, y.at[1] - z) - radius(y)
		}))
			.filter(({ far }) => far < NEAR)
			.sort((a, b) => a.far - b.far)
			.slice(0, phone() ? 2 : MOST)
			.map(({ y }) => y);
		return this.around;
	}

	update(frame: Frame): void {
		turnYear(frame.air.season, frame.air.snow);
		const eye = frame.camera.position;
		const cut = !(eye.distanceTo(this.last) < CUT);
		this.last.copy(eye);
		this.object.visible = frame.above < HIGH;
		if (!this.object.visible) return;
		const live = frame.dt > 0 && !cut;
		if (!this.maker) {
			this.opening ??= makerSteps(this.kit.baked, this.kit.height);
			this.maker = live ? this.step(this.opening) : drain(this.opening);
			if (!this.maker) return;
		}
		const wanted = this.near(eye);
		if (live) this.furnish(wanted);
		else {
			this.job = undefined;
			for (const y of wanted)
				if (!this.made.has(y.id)) this.made.set(y.id, drain(this.maker.steps(y)));
		}
		const list = wanted.flatMap((y) => this.made.get(y.id) ?? []);
		const winter = frame.air.season === 'winter';
		const same = list.length === this.shown.length && list.every((c) => this.shown.includes(c));
		if (!same || winter !== this.winter) {
			this.winter = winter;
			this.show(list);
		}
		this.look(eye, frame.above, !live || !same);
		this.glow.update(frame);
	}

	/** One piece of a longer work; its result once it is done. */
	private step<T>(work: Generator<void, T>): T | undefined {
		const { done, value } = work.next();
		return done ? (value as T) : undefined;
	}

	/** The next piece of the nearest yard that is not furnished yet. */
	private furnish(wanted: readonly Yard[]): void {
		if (!this.job) {
			const y = wanted.find(({ id }) => !this.made.has(id));
			if (y) this.job = { id: y.id, work: this.maker!.steps(y) };
		}
		if (!this.job) return;
		const court = this.step(this.job.work);
		if (!court) return;
		this.made.set(this.job.id, court);
		this.job = undefined;
	}

	private show(list: Court[]): void {
		this.shown = list;
		const { winter, slots } = this;
		for (const slot of [...slots.values()])
			if (slot.winter !== winter || !list.includes(slot.court)) this.drop(slot);
		for (const c of list) if (!slots.has(c)) slots.set(c, this.draw(c));
		tellSeats(
			this.kit.scene,
			list.flatMap((c) => (winter ? c.cold.seats : c.seats))
		);
		for (const id of this.made.keys()) {
			if (this.made.size <= KEPT) break;
			if (!list.includes(this.made.get(id)!)) this.made.delete(id);
		}
	}

	private draw(court: Court): Slot {
		const { winter, skins } = this;
		const piles = [
			[court.floor],
			[court.solid, winter ? court.cold.solid : court.warm.solid],
			winter ? [court.leaves] : [court.leaves, court.warm.leaves]
		];
		const object = new Group();
		piles.forEach((pile, i) => {
			const geometry = merged(pile);
			if (!geometry.index) return;
			const mesh = new Mesh(geometry, skins[i]);
			mesh.name = NAMES[i]!;
			mesh.receiveShadow = true;
			mesh.castShadow = i === 1 && !phone();
			mesh.matrixAutoUpdate = false;
			object.add(mesh);
		});
		this.object.add(object);
		return { court, winter, object, seen: false };
	}

	private drop(slot: Slot): void {
		this.object.remove(slot.object);
		for (const mesh of slot.object.children) (mesh as Mesh).geometry.dispose();
		this.slots.delete(slot.court);
	}

	/** Which of the yards one sees from here; with `all` at once, else one more in each frame. */
	private look(eye: Vector3, above: number, all: boolean): void {
		if (all || (!this.asked.length && eye.distanceToSquared(this.askedAt) > 0.5)) {
			this.asked = [...this.slots.values()];
			this.askedAt.copy(eye);
		}
		let turned = all;
		for (const slot of all ? this.asked.splice(0) : this.asked.splice(0, 1)) {
			const seen = sees(slot.court.region, eye, above, this.kit.walls);
			turned ||= seen !== slot.seen;
			slot.seen = seen;
		}
		// Each yard is three draws, so of many in sight only the nearest are drawn.
		const far = ({ court }: Slot) =>
			Math.hypot(court.region.yard.at[0] - eye.x, court.region.yard.at[1] - eye.z) -
			radius(court.region.yard);
		const drawn = [...this.slots.values()]
			.filter(({ seen }) => seen)
			.sort((a, b) => far(a) - far(b))
			.slice(0, IN_SIGHT);
		for (const slot of this.slots.values()) slot.object.visible = drawn.includes(slot);
		if (turned) this.glow.set(this.shown.flatMap((c) => (this.slots.get(c)?.seen ? c.lamps : [])));
	}

	dispose(): void {
		for (const slot of [...this.slots.values()]) this.drop(slot);
		for (const skin of this.skins) skin.dispose();
		this.glow.dispose();
	}
}

/** As one stage of the yards' own part (engine/yards/index.ts). */
export const courtStage = ({ kit }: { kit: Kit }): Courts => new Courts(kit);
