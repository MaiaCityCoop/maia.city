// Everything that lives at the lake: birds, what flies over the water, and the people of the shore.
import { Group, Vector2 } from 'three';
import type { Part } from '../../part';
import type { Jobs } from '../nearby';
import type { LakeKit } from '../parts';
import { BOX, groundAt, isWater, LEVEL, SHORE, toBank } from '../place';
import { ripple } from '../shore/ripple';
import { Motes, perchesOn } from './air/motes';
import { collect } from './air/splashes';
import { Spray } from './air/spray';
import { modelled } from './birds/aviary';
import { KINDS } from './birds/list';
import { FINENESS } from './birds/model';
import { Plumage } from './birds/painter';
import { Flocks } from './flocks';
import { Folk } from './folk';
import { Stir } from './stir';
import { trace } from './ways/flock';
import { known } from './ways/known';
import { RESIDENTS, SWALLOWS } from './ways/residents';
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
const land = () => (where ??= known({ toBank, height: groundAt, level: LEVEL }, BOX));

export const lifeJobs = (): Jobs => [
	() => void land(),
	...RESIDENTS.map((plan) => () => void ways.set(plan.name, trace(plan, land()))),
	...KINDS.flatMap((kind) => FINENESS.map((fine) => () => void modelled(kind, fine)))
];

export const buildLife = (kit: LakeKit): Part => {
	const object = new Group();
	// The name tells the shadow maps that nothing here is worth a place in the wide ones.
	object.name = 'people';
	const ground = land();
	const coats = new Plumage(kit.renderer, KINDS);
	const swell = (x: number, z: number, time: number) => ripple(x, z, time);
	const coat = { value: coats.texture };
	const flocks = new Flocks(coat, KINDS, RESIDENTS, ground, swell, SWALLOWS, ways);
	ways.clear();
	const splashes = collect(flocks.birds, LEVEL, { count: FISH, at: fishAt });
	const spray = new Spray(splashes, LEVEL);
	const motes = new Motes(perchesOn(SHORE, ground.toBank), LEVEL);
	const folk = new Folk(kit.renderer);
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
};
