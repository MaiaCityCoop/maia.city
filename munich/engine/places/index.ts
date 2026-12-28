// The two best loved places of the English Garden: the beer garden round the Chinese Tower and the
// hill of the Monopteros, with everybody who sits there. Tower and temple themselves are modelled
// in engine/riverside/houses; here is what makes them places.
//
// The city's own join asks two more things of this folder: `trodden(x, z)` in site.ts says where
// no blade of the meadow may grow, `bodiesHere(outlines)` in replaced.ts which plain bodies the
// huts stand in for.
import { Group } from 'three';
import type { HeightAt } from '../../city/height';
import { closeChest, mouldChest, openChest } from '../lake/chest';
import { crowdNow } from '../lake/seehaus/plan';
import type { Indoors } from '../move/space';
import type { Frame, Part } from '../part';
import type { Kit } from '../parts';
import type { Person } from '../people/crowd';
import { made } from '../render/queue';
import { bareOf } from '../riverside/decks';
import { HILL, hillAt } from '../riverside/hill';
import { openFloors } from './floors';
import { Folk, type Full, seated } from './folk';
import { Brass } from './garden/brass';
import { Carousel } from './garden/carousel';
import { leafy, shadeOf } from './garden/dapple';
import { Furniture, setTables } from './garden/furniture';
import { Floor, LIFT } from './garden/ground';
import { gathering } from './garden/guests';
import { Huts, mouldHuts } from './garden/huts';
import { Lights, mouldLights } from './garden/lights';
import { laidTables, seatsAt, type TableSet, trunksOf } from './garden/plan';
import { serve, Served } from './garden/served';
import { Mist } from './hill/mist';
import { Paths } from './hill/paths';
import { hillNow, onTheHill } from './hill/sitters';
import { MIDDLE, onGravel } from './site';

/** Metres from its middle at which a place is drawn, and at which its people are made. */
const [SEEN, MET] = [620, 420];

/** From below the clouds everything counts; from far away nothing of this is a pixel high. */
const farFrom = ({ camera }: Frame, [x, z]: readonly [number, number], y: number) =>
	Math.hypot(camera.position.x - x, camera.position.y - y, camera.position.z - z);

type Tables = {
	tables: TableSet[];
	seats: ReturnType<typeof seatsAt>;
	onFloor: HeightAt;
};
/** The guests, in pieces too; the chest is held until they have taken it themselves. */
function* sitDown({ renderer, now }: Kit, list: Person[], { tables, seats, onFloor }: Tables) {
	yield* mouldChest();
	const chest = openChest();
	yield;
	chest.pictures(renderer);
	yield;
	const all = yield* seated(list, onFloor, chest, now?.()?.air.season ?? 'summer');
	yield;
	const folk = new Folk(renderer, all);
	chest.unseen();
	closeChest();
	yield;
	return { folk, served: new Served(folk, yield* serve(tables, seats, onFloor)) };
}

/** Built in pieces: at every `yield` the picture that is already running draws a frame. */
export function* buildPlaces(kit: Kit): Generator<void, Part & { indoors: Indoors }> {
	const bare = bareOf(kit.height);
	const onHill: HeightAt = (x, z) => bare(x, z) + hillAt(x, z);
	const onFloor: HeightAt = (x, z) => onHill(x, z) + (z < -1550 && onGravel(x, z) > 0 ? LIFT : 0);
	const trunks = trunksOf(kit.baked.props.arrays);
	const tables = yield* laidTables(trunks);
	const seats = seatsAt(tables);
	yield;
	const guests = yield* gathering(seats);
	yield;
	const { people, rugs } = onTheHill();
	const level = bare(...MIDDLE);
	const shade = shadeOf(trunks, level);

	const object = new Group();
	object.name = 'places';
	const [garden, crowd] = [new Group(), new Group()];
	const lamps = yield* mouldLights(trunks, tables, onFloor);
	const lights = new Lights(kit, () => garden.visible && object.visible, lamps);
	yield;
	const floor = new Floor(bare);
	yield;
	const furniture = new Furniture(tables, onFloor, yield* setTables(tables, onFloor));
	yield;
	const huts = new Huts(bare, yield* mouldHuts(bare));
	yield;
	const carousel = new Carousel(bare);
	yield;
	const parts = [floor, furniture, huts, carousel, lights];
	const brass = new Brass(bare);
	yield;
	const paths = new Paths(onHill, rugs);
	yield;
	const mist = new Mist(bare);
	garden.add(...parts.map((p) => p.object), ...brass.lots.flatMap((l) => l.meshes));
	object.add(garden, paths.object, mist.object, crowd);

	let there: { folk: Folk; served: Served } | null = null;
	const meet = function* () {
		const met = yield* sitDown(kit, [...guests, ...people], { tables, seats, onFloor });
		garden.add(met.served.object);
		crowd.add(met.folk.object);
		return met;
	};
	// Who comes to a place that is built as one gets near comes for its guests, too: made later, they
	// would hold up the picture that is already running.
	if (kit.comes?.has('beer garden and temple hill')) {
		yield;
		there = yield* meet();
	}
	return {
		layer: 'facades',
		object,
		/** For whoever walks: engine/move asks every part for its floors. */
		indoors: openFloors(onHill),
		update(frame: Frame) {
			const far = [farFrom(frame, MIDDLE, level), farFrom(frame, HILL.at, level)] as const;
			leafy.value = { summer: 1, spring: 0.8, autumn: 0.55, winter: 0 }[frame.air.season];
			garden.visible = far[0] < SEEN;
			paths.object.visible = far[1] < SEEN;
			const full: Full = { garden: crowdNow(frame.air), hill: hillNow(frame.air) };
			if (garden.visible) {
				for (const part of parts) part.update(frame);
				brass.update(frame, full.garden);
			}
			paths.update(full.hill);
			mist.update(frame);
			if (!there && Math.min(...far) < MET) there = made(meet());
			crowd.visible = Math.min(...far) < SEEN;
			if (!there || !crowd.visible) return;
			there.folk.update(frame, full);
			if (garden.visible) there.served.update(frame, full.garden);
		},
		dispose() {
			const own = [...parts, brass, paths, mist, there?.folk, there?.served, shade];
			for (const part of own) part?.dispose();
		}
	};
}
