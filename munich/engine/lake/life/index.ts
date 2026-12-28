// Everything that lives at the lake: birds, what flies over the water, and the people of the shore.
import { Group, Vector2 } from 'three';
import type { Part } from '../../part';
import type { Jobs } from '../nearby';
import type { LakeKit } from '../parts';
import { BOX, groundAt, isWater, LEVEL, SHORE, toBank } from '../place';
import { ripple } from '../shore/ripple';
import { made, pause } from '../../render/queue';
import { Motes, perchesOn } from './air/motes';
import { collect } from './air/splashes';
import { Spray } from './air/spray';
import { Aviary } from './birds/aviary';
import { KINDS } from './birds/list';
import { FINENESS } from './birds/model';
import { Plumage } from './birds/painter';
import { STEPS, type Stock, stocked } from './birds/stock';
import { Flocks, HUNTS } from './flocks';
import { Folk } from './folk';
import { Stir } from './stir';
import { trace, traced } from './ways/flock';
import { known } from './ways/known';
import { RESIDENTS, SWALLOWS } from './ways/residents';
import { hunting } from './ways/swoop';
import type { Track } from './ways/track';

/** What moves about the lake and makes birds go aside; boats and walkers may write into it. */
export const stir = new Stir();

/** Fish that come up in one round of the flocks. The lake has carp and rudd; the number is chosen. */
const FISH = 420;
const fishAt = (a: number, b: number): readonly [number, number] | null => {
	const [x, z] = [1400 + 260 * a, -2700 + 400 * b];
	return isWater(x, z) ? [x, z] : null;
};

/** Ways and models that are made while somebody is still coming to the lake. */
const ways = new Map<string, Track[]>();
let where: ReturnType<typeof known> | undefined;
let birds: Generator<void, Stock> | undefined;
let stock: Stock | undefined;
const land = () => (where ??= known({ toBank, height: groundAt, level: LEVEL }, BOX));

/** One more step towards all birds. */
function hatch(): void {
	const { done, value } = (birds ??= stocked(KINDS)).next();
	if (!done) return;
	stock = value;
	birds = undefined;
}

export const lifeJobs = (): Jobs => [
	() => void land(),
	...RESIDENTS.map((plan) => () => void ways.set(plan.name, trace(plan, land()))),
	...Array<() => void>(KINDS.length * FINENESS.length * STEPS + 1).fill(hatch)
];

export const buildLife = (kit: Living): Part => made(alive(kit));

type Living = Pick<LakeKit, 'renderer'>;
/** All of it in pieces, for a lake that comes and goes (lake/sites.ts). */
export function* living(kit: Living): Generator<void, Part> {
	const ground = yield* pause(land());
	for (const plan of RESIDENTS) ways.set(plan.name, yield* pause(yield* traced(plan, ground)));
	const hunts: Track[] = [];
	for (const plan of SWALLOWS) hunts.push(yield* pause(yield* hunting(plan, ground)));
	ways.set(HUNTS, hunts);
	stock = yield* stocked(KINDS);
	return yield* alive(kit);
}

function* alive(kit: Living): Generator<void, Part> {
	const object = new Group();
	// The name tells the shadow maps that nothing here is worth a place in the wide ones.
	object.name = 'people';
	const ground = land();
	const coats = yield* pause(yield* Plumage.painted(kit.renderer, KINDS));
	const swell = (x: number, z: number, time: number) => ripple(x, z, time);
	const coat = { value: coats.texture };
	const aviary = yield* pause(new Aviary(KINDS, coat, stock));
	stock = undefined;
	const flocks = yield* pause(
		new Flocks(coat, KINDS, RESIDENTS, ground, swell, SWALLOWS, ways, aviary)
	);
	ways.clear();
	const splashes = yield* pause(collect(flocks.birds, LEVEL, { count: FISH, at: fishAt }));
	const spray = yield* pause(new Spray(splashes, LEVEL));
	const motes = yield* pause(new Motes(perchesOn(SHORE, ground.toBank), LEVEL));
	// Finding the ways took four megabytes of answers that hardly anybody asks for again.
	ground.forget();
	const folk = yield* pause(yield* Folk.gathered(kit.renderer));
	object.add(flocks.aviary.object, spray.object, motes.object, folk.object);
	const size = new Vector2();
	return {
		layer: 'people',
		object,
		update(frame) {
			const high = kit.renderer.getDrawingBufferSize(size).y;
			folk.update(frame);
			folk.gather(frame, stir.folk);
			stir.gather(frame);
			// They are in Africa from October to March.
			flocks.summer = frame.air.season === 'summer' || frame.air.season === 'spring';
			flocks.update(frame, stir.comers, stir.swims);
			spray.update(frame, high);
			motes.update(frame, high);
		},
		dispose() {
			for (const it of [flocks, coats, spray, motes, folk, stir]) it.dispose();
			where = undefined;
		}
	};
}
