// Whoever wants to ride in the streets as the page shows them, with everybody who walks there: they
// stand at the big stops where a door will open, and get on when the timetable says so. A tram
// stops before the one who stands in front of it. The page opens at ten.
import { beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { airFor } from '../engine/air';
import { Crossing } from '../engine/guest/crossing';
import { busDoor, tramDoor } from '../engine/guest/spot/lines';
import type { City, Spot } from '../engine/guest/spots';
import { opened } from '../engine/guest/streets';
import { wholeOf } from '../engine/guest/whole';
import { DAY, sunAt } from '../engine/sun';
import { TRAM } from '../engine/traffic/sim/kinds';
import { newPose, tramPose } from '../engine/traffic/sim/pose';
import { BUSES, CARS, TRAMS } from '../engine/traffic/sim/state';
import { readWays } from '../engine/under/data';
import { asset } from './read';
import { baked, driven, height, parked, plan, walls } from './solid/town';

setDefaultTimeout(400000);

/** Streets in which the queues of a quarter of an hour would stand by now. */
const [START, HOUR] = [900, 10] as const;
/** Seconds one is there before it leaves, and how late a tram and a bus may be: a bus stands in the
 * same red lights and queues as the cars. */
const [READY, TRAM_LATE, BUS_LATE] = [40, 45, 120] as const;

/** Seconds in which every line that sets out every ten minutes has to come twice. */
const [SINCE, UNTIL] = [300, 1800] as const;
const OFTEN = 5;
const STOPS = ['Sendlinger Tor', 'Karlsplatz (Stachus)', 'Marienplatz (Theatinerstr.)'];

const air = airFor('summer', 'clear', HOUR, sunAt(DAY.summer, HOUR));
let whole: ReturnType<typeof wholeOf>;
let city: City;
beforeAll(() => {
	const world = opened(driven());
	const ways = readWays(asset('under') as never);
	whole = wholeOf({ plan: plan(), parked: parked(), walls, height, baked, ways, air, world });
	city = { town: whole.town, world, lifts: whole.lifts };
});

/** The next departure somebody can wait for: where a door will open, and in how many seconds. */
type Next = { place: Spot; left: number; line: string };

/** Seconds until something leaves a stop that sets out in these minutes of the day. The hour goes
 * round (network/lines/service.ts), so what sets out in it comes again and again. */
function leaves(starts: readonly number[], after: number): number {
	const own = starts.filter((m) => Math.floor(m / 60) % 24 === HOUR);
	return Math.min(
		...own.map((m) => {
			const left = (((m % 60) * 60 + after - START - READY) % 3600) + 3600;
			return (left % 3600) + READY;
		})
	);
}
const sooner = (a: Next | null, b: Next) => (a && a.left <= b.left ? a : b);

function nextTram(name: string): Next | null {
	const { now } = whole.world;
	let best: Next | null = null;
	plan().runs.forEach((run, n) => {
		const t = now.tramRun.indexOf(n);
		run.halts.slice(0, -1).forEach((halt, k) => {
			if (halt.name !== name || t < 0) return;
			const place = tramDoor(city, t, plan().tramStops[n]![k]!);
			const left = leaves(run.starts, run.after[k]!);
			if (place) best = sooner(best, { place, left, line: `${run.number} to ${run.to}` });
		});
	});
	return best;
}

function nextBus(name: string): Next | null {
	const { buses } = whole.world;
	let best: Next | null = null;
	for (let i = CARS; i < CARS + BUSES; i++) {
		const line = buses.lineOf(i);
		line?.halts.slice(0, -1).forEach((halt) => {
			if (halt.name !== name) return;
			const place = busDoor(city, i, halt.at);
			const left = leaves(line.way.starts, halt.after);
			if (place) best = sooner(best, { place, left, line: `${line.line} to ${line.sign}` });
		});
	}
	return best;
}

/** Seconds by which somebody gets on later than the timetable has it leave. */
function late(name: string, next: (name: string) => Next | null): number {
	whole.world.to(START, HOUR);
	const wish = next(name);
	if (!wish) throw new Error(`nothing leaves ${name}`);
	const trip = new Crossing(whole, START, wish.place);
	const got = trip.does('board', wish.left + 240);
	const took = got ? trip.go.time - START : Infinity;
	console.log(
		`${name}: ${wish.line} leaves in ${wish.left.toFixed(0)} s, on board after ${took.toFixed(0)} s`
	);
	return took - wish.left;
}

for (const name of STOPS)
	test(`somebody gets on a tram at ${name} when the timetable says so`, () => {
		expect(late(name, nextTram)).toBeLessThan(TRAM_LATE);
	});

test('somebody gets on a bus in the old town when the timetable says so', () => {
	expect(late('Viktualienmarkt', nextBus)).toBeLessThan(BUS_LATE);
});

/** How often each line stood at each of these stops, those that never came too; and any bus. */
function calls(stops: readonly string[], bus: string) {
	const { world } = whole;
	const { now, buses } = world;
	const trams = new Map<string, number>();
	for (const run of plan().runs)
		for (const { name } of run.halts.slice(0, -1))
			if (stops.includes(name))
				if (run.starts.filter((m) => Math.floor(m / 60) === HOUR).length >= OFTEN)
					trams.set(`${name}: ${run.number} to ${run.to}`, 0);
	const seen = new Map(trams);
	const stood = new Set<string>();
	const note = (who: string, what: string, here: boolean) => {
		if (here && !stood.has(who)) seen.set(what, (seen.get(what) ?? 0) + 1);
		if (here) stood.add(who);
		else stood.delete(who);
	};
	for (let s = SINCE; s <= UNTIL; s++) {
		world.to(s, HOUR);
		for (let t = 0; t < TRAMS; t++) {
			const run = plan().runs[now.tramRun[t]!];
			const name = run?.halts[now.tramStop[t]!]?.name ?? '';
			const here = stops.includes(name) && now.tramHalt[t]! > 0;
			note(`tram ${t}`, `${name}: ${run?.number} to ${run?.to}`, here);
		}
		for (let i = CARS; i < CARS + BUSES; i++) {
			const halt = buses.lineOf(i)?.halts[now.served[i]!];
			note(`bus ${i}`, 'buses', halt?.name === bus && now.halt[i]! > 0);
		}
	}
	return { trams: [...trams.keys()].map((k) => [k, seen.get(k)!] as const), seen };
}

test('every line comes to the big stops again and again while the streets are full', () => {
	const { trams, seen } = calls(STOPS, 'Viktualienmarkt');
	const buses = seen.get('buses') ?? 0;
	const rare = trams.filter(([, n]) => n < 2);
	console.log(`${trams.length} lines at the big stops, ${rare.length} came less than twice`);
	console.log(`${buses} buses at Viktualienmarkt`);
	expect(trams.length).toBeGreaterThan(20);
	expect(rare).toEqual([]);
	expect(buses).toBeGreaterThan(3);
});

test('a tram stops before the one who stands on its rails among all the others', () => {
	const { world } = whole;
	const { now } = world;
	world.to(START, HOUR);
	const spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };
	const pose = newPose();
	const [paths, rails] = [plan().paths, plan().rails];
	const fast = Array.from({ length: TRAMS }, (_, t) => t)
		.filter((t) => now.tramRoute[t] !== -1 && now.tramV[t]! > 4)
		.filter((t) => now.tramS[t]! + 60 < paths.length[rails + now.tramRoute[t]!]!);
	expect(fast.length).toBeGreaterThan(3);
	for (const t of fast.slice(0, 6)) {
		world.to(START, HOUR);
		const [route, begin] = [now.tramRoute[t]!, now.tramS[t]!];
		paths.at(rails + route, begin + 40, spot);
		const { x, z } = spot;
		world.people.walker = { x, z, fx: spot.dz, fz: -spot.dx, v: 0, half: 0.3, wide: 0.3 };
		let near = Infinity;
		for (let s = 1; s <= 40; s++) {
			world.to(START + s, HOUR);
			if (now.tramRoute[t] !== route) break;
			tramPose(world, t, 0, TRAM.section, pose);
			near = Math.min(near, Math.hypot(pose.x - x, pose.z - z) - TRAM.section / 2);
		}
		world.people.walker = null;
		expect([t, near > 0.3]).toEqual([t, true]);
	}
});
