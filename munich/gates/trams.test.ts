// Holds the trams to the timetable: every line on its real way in both directions, at every stop
// and at no other, as many of them as the hour has, and never two in one place.
import { beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { type Pt, WORLD } from '../city/geo';
import { Walls } from '../city/outlines';
import { readLines, type Way } from '../engine/lines';
import { TRAM_CABINS } from '../engine/move/cabins';
import type { Baked } from '../engine/parts';
import { cut, even, nearest, pointAt } from '../engine/traffic/network/line';
import { PLATES } from '../engine/traffic/look/paper';
import { PAST } from '../engine/traffic/network/lines/routes';
import { buildPlan, type Plan } from '../engine/traffic/network/plan';
import { Bars } from '../engine/traffic/sim/bars';
import { STEP } from '../engine/traffic/sim/cars';
import { TRAM } from '../engine/traffic/sim/kinds';
import { newPose, tramPose } from '../engine/traffic/sim/pose';
import { State, TRAMS } from '../engine/traffic/sim/state';
import { Trams } from '../engine/traffic/sim/trams';
import { World } from '../engine/traffic/sim/world';
import { asset, ground, outlines } from './read';

setDefaultTimeout(180000);
const HOUR = 3600;
/** Hours that show a full day: the last trams, the night, the first ones, rush hour, noon, evening. */
const HOURS = [0, 1, 3, 4, 5, 6, 8, 13, 20, 23];

let ways: Way[];
let plan: Plan;
/** The runs of the timetable, one for each of its ways; after them come the empty ones. */
let real: Plan['runs'];

beforeAll(() => {
	const walls = new Walls(outlines().list);
	const names = ['streets', 'props', 'lines'] as const;
	const baked = Object.fromEntries(names.map((n) => [n, asset(n)])) as unknown as Baked;
	ways = readLines(baked.lines!).filter((w) => w.kind === 'tram' && w.halts.some((h) => h.inside));
	plan = buildPlan(baked, ground(), (x, z, r) => walls.blocks(x, z, r));
	real = plan.runs.filter((r) => r.number);
});

const inBox = ([x, z]: readonly number[]) =>
	x! > WORLD.minX && x! < WORLD.maxX && z! > WORLD.minZ && z! < WORLD.maxZ;
const at = (run: number) => plan.routes[plan.runs[run]!.route]!.line;
const title = (w: Way) => `${w.line} ${w.from} - ${w.to}`;
const count = (hourly: number[], hour: number) => hourly[hour] ?? 0;

test('every line of the timetable runs in both directions, by day and by night', () => {
	expect(real.map((r) => `${r.number} ${r.to}`)).toEqual(ways.map((w) => `${w.line} ${w.sign}`));
	const day = ['12', '16', '17', '18', '19', '20', '21', '25', '27', '28'];
	expect([...new Set(ways.map((w) => w.line))].sort()).toEqual(
		[...day, 'N17', 'N19', 'N20', 'N27'].sort()
	);
	const ends = (line: string) =>
		ways.filter((w) => w.line === line).map((w) => `${w.from} - ${w.to}`);
	for (const [line, a, b] of [
		['17', 'Amalienburgstraße', 'St. Emmeram'],
		['18', 'Gondrellplatz', 'Schwanseestraße'],
		['19', 'Pasing Bf.', 'St.-Veit-Straße'],
		['20', 'Moosach Bahnhof', 'Karlsplatz (Stachus)'],
		['21', 'Westfriedhof', 'Berg am Laim Bf.'],
		['27', 'Petuelring', 'Sendlinger Tor'],
		['28', 'Scheidplatz', 'Sendlinger Tor']
	] as const) {
		expect(ends(line)).toContain(`${a} - ${b}`);
		expect(ends(line)).toContain(`${b} - ${a}`);
	}
});

test('each one stays within six metres of its official way, over all of it', () => {
	const wrong: string[] = [];
	ways.forEach((w, i) => {
		const { halts } = real[i]!;
		const own = cut(at(i), halts[0]!.at, halts.at(-1)!.at);
		const off = (a: Pt[], b: Pt[]) =>
			Math.max(
				...even(a, 4)
					.filter(inBox)
					.map((p) => nearest(b, p).d),
				0
			);
		if (off(own, w.way) > 6) wrong.push(`${title(w)}: ${off(own, w.way)} m beside its way`);
		if (off(w.way, at(i)) > 6) wrong.push(`${title(w)}: ${off(w.way, at(i))} m left out`);
		// Between two stops it goes as far as the timetable says: no loop too many.
		const list = w.halts.filter((h) => h.inside);
		const first = halts.findIndex((h) => h.name === list[0]!.name);
		const told = list.at(-1)!.along - list[0]!.along;
		const metres = halts[first + list.length - 1]!.at - halts[first]!.at;
		if (told && Math.abs(metres / told - 1) > 0.02)
			wrong.push(`${title(w)}: ${metres}, not ${told} m`);
	});
	expect(wrong).toEqual([]);
});

test('it comes in at the edge of the world or out of a loop, and goes the same way', () => {
	for (const [i, r] of real.entries()) {
		const line = at(i);
		if (!r.begins) expect([title(ways[i]!), inBox(line[0]!)]).toEqual([title(ways[i]!), false]);
		if (!r.next.length)
			expect([title(ways[i]!), inBox(line.at(-1)!)]).toEqual([title(ways[i]!), false]);
		for (const n of r.next) expect(plan.runs[n]!.begins).toBe(true);
	}
});

test('its stops are those of the timetable, in order, on its right', () => {
	ways.forEach((w, i) => {
		const { halts } = real[i]!;
		const own = halts.filter((h) => inBox(pointAt(at(i), h.at).p)).map((h) => h.name);
		const told = w.halts.filter((h) => h.inside).map((h) => h.name);
		expect(own.join(), title(w)).toContain(told.slice(1, -1).join());
		expect(halts.length).toBeGreaterThanOrEqual(told.length);
		halts.forEach((h, k) => {
			if (k) expect(h.at - halts[k - 1]!.at, `${title(w)} ${h.name}`).toBeGreaterThan(80);
			const { p, dir } = pointAt(at(i), h.at);
			const [best] = w.halts
				.filter((q) => q.name === h.name)
				.map((q) => ({ d: Math.hypot(q.x - p[0], q.z - p[1]), x: q.x - p[0], z: q.z - p[1] }))
				.sort((q, o) => q.d - o.d);
			expect(best!.d, `${title(w)} ${h.name}`).toBeLessThan(12);
			// x runs east and z south, so right of a heading (dx, dz) is (-dz, dx).
			const right = best!.x * -dir[1] + best!.z * dir[0];
			expect(right, `${title(w)} ${h.name}`).toBeGreaterThan(-3);
		});
	});
});

const DOORS = [TRAM_CABINS.head, TRAM_CABINS.power, TRAM_CABINS.middle, TRAM_CABINS.tail];
type Call = { tram: number; run: number; stop: number; step: number; run0: number };
type Drive = {
	now: State;
	trams: Trams;
	calls: Call[];
	most: number;
	least: number;
	bad: string[];
};

/** Whether two trams, each a row of joined boxes, stand in each other. */
function touching(now: State, trams: Trams): string[] {
	const pose = newPose();
	const world = { plan, now, into: 0 } as unknown as World;
	const boxes: { t: number; x: number; z: number; fx: number; fz: number }[] = [];
	for (let t = 0; t < TRAMS; t++)
		for (let k = 0; k < trams.sections[t]! && now.tramRun[t] !== -1; k++) {
			const { x, z, fx, fz } = tramPose(world, t, k, TRAM.section, pose);
			if (inBox([x, z])) boxes.push({ t, x, z, fx, fz });
		}
	type Box = (typeof boxes)[number];
	const half = (q: Box, x: number, z: number) =>
		Math.abs(q.fx * x + q.fz * z) * (TRAM.section / 2) +
		Math.abs(-q.fz * x + q.fx * z) * (TRAM.width / 2);
	const out: string[] = [];
	for (const [i, a] of boxes.entries())
		for (const b of boxes.slice(0, i)) {
			const [dx, dz] = [b.x - a.x, b.z - a.z];
			if (a.t === b.t || Math.abs(dx) + Math.abs(dz) > 14) continue;
			const apart = [a, b].some((q) =>
				[
					[q.fx, q.fz],
					[-q.fz, q.fx]
				].some(([x, z]) => Math.abs(dx * x! + dz * z!) > half(a, x!, z!) + half(b, x!, z!) - 0.02)
			);
			if (!apart) out.push(`${a.t} and ${b.t} at ${a.x.toFixed(0)}, ${a.z.toFixed(0)}`);
		}
	return out;
}

/** The trams of an hour alone on their rails, for a whole hour. */
function drive(hour: number): Drive {
	const paths = plan.rails + plan.routes.length;
	const now = new State(paths);
	const trams = new Trams(plan, now, new Bars(paths), new Float32Array(1));
	now.hour[0] = hour;
	now.clock[0] = 0;
	trams.place();
	const out: Drive = { now, trams, calls: [], most: 0, least: TRAMS, bad: [] };
	const stood = new Int32Array(TRAMS);
	const last = new Int32Array(TRAMS).fill(-1);
	for (let step = 0; step < HOUR / STEP; step++) {
		trams.announce();
		for (let t = 0; t < TRAMS; t++) trams.decide(t);
		for (let t = 0; t < TRAMS; t++) trams.move(t);
		now.clock[0]!++;
		let n = 0;
		for (let t = 0; t < TRAMS; t++) {
			const run = now.tramRun[t]!;
			if (run === -1) continue;
			n++;
			const { begins, number } = plan.runs[run]!;
			const open = now.tramHalt[t]! > 0;
			// At its terminus one may wait with closed doors until it is due, and behind another.
			const early = begins && !now.tramStop[t];
			stood[t] = open || early || now.tramV[t]! > 0.2 ? 0 : stood[t]! + 1;
			if (stood[t] === 150 / STEP) out.bad.push(`${number} stands still, ${step} ${t}`);
			const key = run * 100 + now.tramStop[t]!;
			if (open && number && last[t] !== key) {
				last[t] = key;
				out.calls.push({ tram: t, run, stop: now.tramStop[t]!, step, run0: now.tramZero[t]! });
			}
		}
		out.most = Math.max(out.most, n);
		out.least = Math.min(out.least, n);
		if (step % 10 === 0) out.bad.push(...touching(now, trams));
	}
	return out;
}
const drives = new Map<number, Drive>();
const driven = (hour: number) => {
	if (!drives.has(hour)) drives.set(hour, drive(hour));
	return drives.get(hour)!;
};

test('nobody runs into anybody and nobody stands in the way', () => {
	for (const hour of HOURS) expect([hour, driven(hour).bad.slice(0, 5)]).toEqual([hour, []]);
});

test('as many set out as the timetable has in that hour, and none of another line', () => {
	const seen: string[] = [];
	for (const hour of HOURS) {
		const { calls, most, least } = driven(hour);
		seen.push(`${hour} h: ${least} to ${most}`);
		for (const line of new Set(ways.map((w) => w.line))) {
			const of = (i: number) => plan.runs[i]!.number === line;
			const told = ways.reduce((n, w, i) => n + (of(i) ? count(w.hourly, hour) : 0), 0);
			// The middle stop, so that nobody is counted twice where a line ends.
			const middle = (r: number) => plan.runs[r]!.halts.length >> 1;
			const drove = calls.filter((c) => of(c.run) && c.stop === middle(c.run)).length;
			// One may be there a little before the hour ends or after it.
			expect(
				Math.abs(drove - told),
				`${hour} h, line ${line}: ${drove}, not ${told}`
			).toBeLessThanOrEqual(told ? 1 : 0);
		}
	}
	console.log(`trams at once: ${seen.join(', ')}`);
	expect(driven(8).most).toBeGreaterThan(40);
	expect(driven(3).most).toBeLessThan(10);
});

test('each calls at every stop in turn, on time, with a door at its sign', () => {
	const pose = newPose();
	for (const hour of HOURS) {
		const { calls, trams } = driven(hour);
		const late: number[] = [];
		const before = new Map<number, Call>();
		for (const c of calls) {
			const was = before.get(c.tram);
			if (was && was.run === c.run && was.run0 === c.run0) expect(c.stop).toBe(was.stop + 1);
			before.set(c.tram, c);
			const { after } = plan.runs[c.run]!;
			late.push((c.step - c.run0) * STEP - after[c.stop]!);
		}
		late.sort((a, b) => a - b);
		expect(calls.length).toBeGreaterThan(100);
		// One or two may be held up by others; nobody else is two minutes behind.
		expect(late[Math.floor(late.length * 0.98)]!, `${hour} h`).toBeLessThan(120);
		expect(trams.length[0]).toBeGreaterThan(27);
	}
	const now = new State(plan.rails + plan.routes.length);
	const world = { plan, now, into: 0 } as unknown as World;
	real.forEach((r, i) => {
		r.halts.forEach((h, k) => {
			now.tramRoute[0] = r.route;
			now.tramS[0] = plan.tramStops[i]![k]! - 1;
			const { p } = pointAt(at(i), h.at);
			const doors = DOORS.slice(0, 2).flatMap((cabin, n) => {
				tramPose(world, 0, n, TRAM.section, pose);
				return cabin.doors.map((d) => {
					expect(d.side).toBe(-1);
					const ahead = d.at[2];
					return Math.hypot(pose.x + pose.fx * ahead - p[0], pose.z + pose.fz * ahead - p[1]);
				});
			});
			expect(Math.min(...doors), `${r.number} ${h.name}`).toBeLessThan(2.5);
		});
	});
	expect(PAST).toBeLessThan(TRAM.section);
});

test('every tram and bus finds its sign on the sheet, above the number plates', () => {
	const all = readLines(asset('lines')).filter((w) => w.kind === 'bus');
	const buses = new Set(all.map((w) => `${w.line} ${w.sign}`));
	expect(plan.tramSigns.length + buses.size).toBeLessThanOrEqual(PLATES * 2);
	for (const r of plan.runs) expect(plan.tramSigns[r.sign]).toEqual({ line: r.number, to: r.to });
	// One that comes from the depot has no line on it before its first stop.
	const early = real.findIndex((r) => !r.begins && r.halts[0]!.at > 1000);
	expect(plan.tramSigns[plan.service.sign(early, 200)]!.line).toBe('');
	real.forEach((r, i) => {
		for (const h of r.halts) expect(plan.service.sign(i, h.at)).toBe(r.sign);
	});
});

test('the same second of an hour finds every tram in the same place', () => {
	const paths = plan.rails + plan.routes.length;
	const drives = [0, 1].map(() => {
		const now = new State(paths);
		const trams = new Trams(plan, now, new Bars(paths), new Float32Array(1));
		now.hour[0] = 17;
		now.clock[0] = 4321;
		trams.place();
		for (let step = 0; step < 300; step++) {
			trams.announce();
			for (let t = 0; t < TRAMS; t++) trams.decide(t);
			for (let t = 0; t < TRAMS; t++) trams.move(t);
			now.clock[0]!++;
		}
		return [...now.tramS, ...now.tramRun];
	});
	expect(drives[0]).toEqual(drives[1]!);
});

test('trams of one line follow each other evenly', () => {
	for (const hour of [8, 13]) {
		const { calls } = driven(hour);
		real.forEach((r, i) => {
			if (count(ways[i]!.hourly, hour) < 6) return;
			const stop = r.halts.length >> 1;
			const steps = calls.filter((c) => c.run === i && c.stop === stop).map((c) => c.step * STEP);
			const gaps = steps.slice(1).map((s, k) => s - steps[k]!);
			expect(Math.min(...gaps), `${r.number} to ${r.to}, ${hour} h`).toBeGreaterThan(300);
			expect(Math.max(...gaps), `${r.number} to ${r.to}, ${hour} h`).toBeLessThan(900);
		});
	}
});

test('nor do cars, bicycles and buses lock them up: every stop is served in the rush hour', () => {
	const world = new World(plan);
	const { now } = world;
	const [hour, minutes] = [8, 20];
	const calls = new Map<string, number>();
	const stood = new Int32Array(TRAMS);
	const stuck: string[] = [];
	for (let s = 0; s <= minutes * 60; s++) {
		world.to(s + 0.0001, hour);
		for (let t = 0; t < TRAMS; t++) {
			const r = plan.runs[now.tramRun[t]!];
			const open = now.tramHalt[t]! > 0;
			const halt = r?.halts[now.tramStop[t]!];
			if (open && r?.number && halt && stood[t] !== -1)
				calls.set(halt.name, (calls.get(halt.name) ?? 0) + 1);
			const rests = !r || (r.begins && !now.tramStop[t]);
			stood[t] = open ? -1 : rests || now.tramV[t]! > 0.1 ? 0 : Math.max(stood[t]!, 0) + 1;
			if (stood[t] === 300) stuck.push(`${r!.number} to ${r!.to}, ${s} s, before ${halt?.name}`);
		}
	}
	expect(stuck).toEqual([]);
	const told = new Map<string, number>();
	for (const w of ways)
		for (const h of w.halts)
			if (h.inside) told.set(h.name, (told.get(h.name) ?? 0) + count(w.hourly, hour));
	const missed = [...told]
		.filter(([name, n]) => n >= 6 && (calls.get(name) ?? 0) < (n * minutes) / 60 / 2)
		.map(([name, n]) => `${name}: ${calls.get(name) ?? 0} of ${n / 3}`);
	expect(missed).toEqual([]);
});

test('a step of all trams costs little', () => {
	const { now, trams } = drive(17);
	const start = performance.now();
	for (let step = 0; step < 500; step++) {
		trams.announce();
		for (let t = 0; t < TRAMS; t++) trams.decide(t);
		for (let t = 0; t < TRAMS; t++) trams.move(t);
		now.clock[0]!++;
	}
	const cost = (performance.now() - start) / 500;
	console.log(
		`${cost.toFixed(3)} ms a step for ${now.tramRun.filter((r) => r !== -1).length} trams`
	);
	// Five steps a second: one in twelve pictures.
	expect(cost).toBeLessThan(1);
});
