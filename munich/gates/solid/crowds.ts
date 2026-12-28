// The crowds that gates/solid/moving.ts leaves out: whoever sits or is a dog in the streets, those
// who live in the yards, the people of the lake and of both Isar walks, north and south. Each
// is asked for by the very functions its part is drawn from, so nobody is counted who is not there.
import { BENCHES, groundAt, toBank } from '../../engine/lake/place';
import { guests as shoreGuests, LANES as SHORE_LANES } from '../../engine/lake/life/folk/cast';
import { roundTheLake } from '../../engine/lake/life/folk/around';
import { waysOf } from '../../engine/lake/life/folk/round';
import { passing } from '../../engine/isar/folk/passing';
import { onBenches, pathsOf, roundsOf } from '../../engine/isar/north/folk';
import { stuffOf } from '../../engine/isar/north/furniture';
import { drinkers } from '../../engine/isar/north/garden';
import { walkOf } from '../../engine/isar/north/opened';
import type { Kit } from '../../engine/parts';
import { crowdAt, type Person, SCENES } from '../../engine/people/crowd';
import type { Ways } from '../../engine/people/loops';
import { People } from '../../engine/people/table';
import type { HeightAt } from '../../city/height';
import { bridged, onDeck } from '../../engine/riverside/decks';
import { yardLife } from '../../engine/yards/life';
import { BEHIND } from '../../engine/yards/life/errands';
import { once } from '../standing/town';
import { around, nameOf } from './fixed';
import type { Fault } from './lists';
import { south } from './south';
import { hits, meet, type Turned } from './shape';
import { baked, height, town, walls } from './town';

type Crowd = {
	name: string;
	people: readonly Person[];
	ways: Ways;
	on: HeightAt;
	/** Whether this is the place behind a door, on the stairs, where somebody is out of sight. They
	 * are counted apart and told, for only the wall of that house is forgiven them. */
	home?: (x: number, z: number) => boolean;
};
type Body = Turned & { i: number; person: Person; home: boolean };

const dry = { season: 'summer', rain: 0, snowfall: 0 };
/** Halves of a body: length and breadth, and how low and how high it is. */
const SHAPE = {
	dog: [0.35, 0.1, 0.15, 0.6],
	seated: [0.12, 0.2, 0.5, 1.2],
	adult: [0.12, 0.2, 0.35, 1.7]
} as const;
/** What somebody who sits there belongs to. */
const SEAT = /table|bench|chair|stop|stall|parasol|tub/;

/** What comes out of something that is made in slices. */
function whole<T>(steps: Generator<void, T>): T {
	for (;;) {
		const { done, value } = steps.next();
		if (done) return value as T;
	}
}

function lake(): Crowd {
	const ways = waysOf(whole(roundTheLake()), SHORE_LANES, groundAt);
	const people = shoreGuests({ toBank, benches: BENCHES }, ways.loops).map((g) => g.person);
	return { name: 'the lake', people, ways, on: groundAt };
}

function north(): Crowd {
	const walk = walkOf(height)!;
	const over = bridged(height);
	const on: HeightAt = (x, z) => (onDeck(x, z) ? over(x, z) : height(x, z));
	const { things } = whole(stuffOf(walk, baked));
	const ways = whole(roundsOf(pathsOf(baked.streets), walk, on, things));
	const people = [...passing(ways.loops), ...onBenches(things), ...drinkers(walk)];
	return { name: 'the Isar walk, north', people: people.map((g) => g.person), ways, on };
}

function yards(): Crowd {
	const ways: Ways = { at: [], loops: [] };
	const kit = { baked, height, walls } as unknown as Pick<Kit, 'baked' | 'height' | 'walls'>;
	const { people, doors } = yardLife(kit, ways, town().floor);
	// They go in at their door, and there the wall of the house is behind them.
	const home = (x: number, z: number) =>
		doors.some(({ at, out }) => {
			const [dx, dz] = [x - at[0], z - at[1]];
			const deep = -(dx * out[0] + dz * out[1]);
			return deep > -0.35 && deep < BEHIND + 0.1 && Math.abs(dx * out[1] - dz * out[0]) < 0.6;
		});
	return { name: 'the yards', people, ways, on: height, home };
}

const streets = (): Crowd => {
	const { people, ways } = town();
	return { name: 'the streets', people, ways, on: height };
};

export const CROWDS = once(() => [streets(), yards(), lake(), north(), south()]);

/** Everybody of a crowd who is out, as bodies; in the streets only those nobody else looks at. */
function out(crowd: Crowd, table: People, hour: number, time: number): Body[] {
	const share = crowdAt({ hour, ...dry });
	const at = { x: 0, y: 0, z: 0, heading: 0 };
	return crowd.people.flatMap((person, i): Body[] => {
		if (person.rank >= share[SCENES.indexOf(person.place)]!) return [];
		const { x, y, z, heading } = table.whereIs(i, time, at);
		const shape = person.kind === 'dog' ? 'dog' : person.seated ? 'seated' : 'adult';
		const [half, wide, low, high] = SHAPE[shape];
		return [
			{
				...{ x, z, fx: Math.sin(heading), fz: -Math.cos(heading), half, wide },
				...{ low: y + low, high: y + high, i, person },
				home: crowd.home?.(x, z) ?? false
			}
		];
	});
}

const say = ({ person: p }: Body) =>
	p.kind === 'dog' ? 'a dog' : p.seated ? `somebody (${p.doing})` : p.loop ? 'a walker' : p.doing;

/** Meetings of one crowd with everything fixed and with each other, each pair once. */
export function met(crowd: Crowd): {
	fixed: Fault[];
	each: Fault[];
	about: number;
	/** People and pairs of them behind their own door, inside the wall of their house. */
	indoors: number;
} {
	const table = new People([...crowd.people], crowd.ways, crowd.on);
	const [fixed, each] = [new Map<string, Fault>(), new Map<string, Fault>()];
	const own = crowd.name === 'the streets';
	const quiet = (b: Body) => own && b.person.kind !== 'dog' && !b.person.seated;
	const tell = (into: Map<string, Fault>, key: string, a: Body, much: number, what: string) => {
		const was = into.get(key);
		if (!was || was.much < much) into.set(key, { x: a.x, z: a.z, much, what });
	};
	const indoors = new Set<string>();
	let about = 0;
	for (const hour of [13, 18])
		for (let t = 0; t < 30; t += 1) {
			const list = out(crowd, table, hour, t);
			if (!t) about = Math.max(about, list.filter((b) => !quiet(b)).length);
			const cells = new Map<number, Body[]>();
			for (const a of list) {
				const { seated, loop } = a.person;
				if (!quiet(a) && (loop || !t))
					for (const b of around(a.x, a.z, a.half)) {
						if (seated && SEAT.test(b.body.what)) continue;
						const much = hits(a, b);
						const what = `${say(a)} of ${crowd.name} in ${nameOf(b)}`;
						if (much > 0.05 && a.home && b.body.of === 'houses') indoors.add(`${a.i}`);
						else if (much > 0.05) tell(fixed, `${a.i} ${b.x},${b.z}`, a, much, what);
					}
				const key = Math.floor(a.x) * 8192 + Math.floor(a.z);
				for (let i = -1; i <= 1; i++)
					for (let k = -1; k <= 1; k++)
						for (const o of cells.get(key + i * 8192 + k) ?? []) {
							if (quiet(a) && quiet(o)) continue;
							const much = meet(a, o);
							const what = `${say(a)} in ${say(o)} of ${crowd.name}`;
							if (much > 0.12 && a.home && o.home) indoors.add(`${o.i} ${a.i}`);
							else if (much > 0.12) tell(each, `${o.i} ${a.i}`, a, much, what);
						}
				const cell = cells.get(key);
				if (cell) cell.push(a);
				else cells.set(key, [a]);
			}
		}
	return { fixed: [...fixed.values()], each: [...each.values()], about, indoors: indoors.size };
}
