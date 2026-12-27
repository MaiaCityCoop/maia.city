// The Hackerbrücke as numbers: six arches of the size the city's building office gives, piers that
// stand between the tracks, trains that fit under it and stay on their rails, and people who are
// there on warm evenings and gone in the rain.
import { describe, expect, test } from 'bun:test';
import { arches } from '../engine/hacker/bridge/arch';
import { ramps, surface, underside } from '../engine/hacker/bridge/deck';
import { piers } from '../engine/hacker/bridge/piers';
import { lamps, railing } from '../engine/hacker/bridge/railing';
import { lower, SADDLE, SEAT, tieEnds, upper } from '../engine/hacker/bridge/shape';
import { Net } from '../engine/hacker/field/net';
import { CONTACT, overhead } from '../engine/hacker/field/overhead';
import { along, crossings, lay, linesOf, spot } from '../engine/hacker/field/tracks';
import { pointsOf } from '../engine/hacker/field/points';
import { Soil } from '../engine/hacker/field/weeds';
import { Form } from '../engine/hacker/kit/form';
import { everybody, sittingNow } from '../engine/hacker/life/crowd';
import {
	ARCH,
	at,
	CROWN,
	DEEP,
	EDGE,
	FOOT,
	frame,
	level,
	LONG,
	onStreet,
	RAMPS,
	ROAD,
	SPAN,
	SPANS,
	street,
	TIE
} from '../engine/hacker/plan';
import { Platform } from '../engine/hacker/platform/build';
import { edges, ENDS, HIGH, PLATFORM, STAIRS } from '../engine/hacker/platform/plan';
import { bareOfHacker, hackerLand, hackerSolids, RAILED, underneath } from '../engine/hacker/seam';
import { runAt, services, share } from '../engine/hacker/trains/timetable';
import { underOf } from '../engine/hacker/trains/under';
import { readLines } from '../engine/lines';
import { sbahn } from '../engine/rail/west';
import { COAT, shell, sides } from '../engine/hacker/station/shell';
import { within } from '../city/outlines';
import { asset, ground, outlines } from './read';

const land = ground();
const lines = linesOf(asset('streets'));
const tracks = lay(lines, land);
const city = hackerLand(land);
const triangles = (make: (f: Form) => void) => {
	const f = new Form();
	make(f);
	return f.triangles;
};

describe('the bridge', () => {
	test('has the measures the city gives: six spans of 29 m, 174 m, about 15 m wide', () => {
		expect(SPANS).toBe(6);
		expect(SPAN).toBeGreaterThan(28.3);
		expect(SPAN).toBeLessThan(29.6);
		expect(LONG).toBeCloseTo(174, 0);
		expect(2 * EDGE).toBeGreaterThan(14);
		expect(2 * EDGE).toBeLessThan(16);
		expect(2 * ROAD).toBeCloseTo(7, 0);
		// The arches are about eight metres high, the tie runs at head height.
		expect(CROWN - FOOT).toBeCloseTo(8, 0);
		expect(TIE).toBeGreaterThan(1.9);
		expect(TIE).toBeLessThan(2.4);
	});

	test('has arches that rise from their bearings and keep their chords apart', () => {
		expect(upper(0)).toBeCloseTo(FOOT, 5);
		expect(upper(0.5)).toBeCloseTo(CROWN, 5);
		for (let u = 0; u <= 1; u += 0.05) expect(upper(u) - lower(u)).toBeGreaterThan(0.4);
		const [a, b] = tieEnds();
		expect(a).toBeGreaterThan(0.05);
		expect(a + b).toBeCloseTo(1, 5);
	});

	test('stands with every pier between the tracks', () => {
		for (const t of [-ARCH, ARCH])
			for (let i = 1; i < SPANS; i++)
				for (const s of crossings(lines, t)) expect(Math.abs(s - i * SPAN)).toBeGreaterThan(2.4);
	});

	test('leaves the trains and their wire room below', () => {
		const here = spot();
		for (const track of tracks)
			for (let d = 0; d < track.long; d += 3) {
				along(track, d, here);
				const [s, t] = frame(here.x, here.z);
				if (s < 5 || s > LONG || Math.abs(t) > EDGE) continue;
				expect(level(s) - DEEP - here.y).toBeGreaterThan(4.45);
			}
	});

	test('meets the streets on both sides without a step', () => {
		for (const s of [RAMPS.from, RAMPS.to]) {
			const { x, z } = street(s, 0);
			expect(Math.abs(level(s) - land(x, z))).toBeLessThan(0.25);
		}
		for (let s = RAMPS.from; s < RAMPS.to; s += 1)
			expect(Math.abs(level(s + 1) - level(s))).toBeLessThan(0.075);
	});
});

describe('for whoever walks', () => {
	test('the city knows the deck, and the ground below stays where it was', () => {
		const [x, z] = at(87, 6);
		expect(city(x, z)).toBeCloseTo(level(87), 2);
		expect(bareOfHacker(city)(x, z)).toBe(land(x, z));
		expect(city(-1500, -400)).toBe(land(-1500, -400));
		expect(onStreet(...at(87, 30))).toBeNull();
	});

	test('a walker goes over the bridge, down the stairs and along under it', () => {
		const below = underneath(city);
		const [x, z] = at(126, 0);
		expect(below.floor!(x, level(126) + 0.2, z)).toBeCloseTo(level(126) - 0.12, 2);
		const platform = land(x, z) + 0.4 + HIGH;
		expect(below.floor!(x, platform + 0.3, z)).toBeCloseTo(platform, 2);
		for (const stair of STAIRS) {
			let last = level((stair.from + stair.to) / 2);
			for (let t = EDGE; t < stair.foot; t += 0.3) {
				const s = (stair.from + stair.to) / 2;
				const y = PLATFORM.stair(s, t * stair.side, land(...at(s, t * stair.side)));
				expect(y).not.toBeNull();
				expect(last - y!).toBeLessThan(0.4);
				expect(last - y!).toBeGreaterThan(-0.05);
				last = y!;
			}
		}
	});

	test('railings stand along both edges and pillars below', () => {
		const solids = hackerSolids();
		expect(solids.length).toBeGreaterThan(80);
		for (const { low, high } of solids) expect(high).toBeGreaterThan(low + 0.9);
		// A railing wherever one could fall, none where the street has come down to the land.
		for (let s = RAMPS.from; s < RAMPS.to; s += 4)
			for (const side of [-1, 1]) {
				const { x, z } = street(s, side * EDGE);
				const high = level(s) - land(x, z);
				if (s > RAILED.from + 3 && s < RAILED.to - 3) expect(high).toBeGreaterThan(0.15);
				else expect(high).toBeLessThan(0.75);
			}
	});
});

describe('the tracks', () => {
	test('are the map’s, joined to lines a train can run on', () => {
		expect(crossings(lines).length).toBeGreaterThan(24);
		expect(tracks.filter((t) => t.long > 900).length).toBeGreaterThan(5);
		// The same rails lie there before and after: nothing got lost or was invented.
		const long = (l: readonly (readonly [number, number])[]) =>
			l.slice(1).reduce((m, p, i) => m + Math.hypot(p[0] - l[i]![0], p[1] - l[i]![1]), 0);
		const before = lines.reduce((m, l) => m + long(l), 0);
		const after = tracks.reduce((m, t) => m + t.long, 0);
		expect(after / before).toBeGreaterThan(0.99);
		expect(after / before).toBeLessThan(1.02);
	});

	test('have masts beside them, never on them', () => {
		const { masts, wires } = overhead(tracks, land);
		expect(masts.length).toBeGreaterThan(50);
		expect(wires.length).toBeLessThan(16000);
		expect(CONTACT).toBeGreaterThan(4.9);
		let tight = 0;
		for (const m of masts)
			for (const { line } of tracks)
				for (let i = 1; i < line.length; i++) {
					const [[ax, az], [bx, bz]] = [line[i - 1]!, line[i]!];
					const [vx, vz] = [bx - ax, bz - az];
					const u = ((m.x - ax) * vx + (m.z - az) * vz) / (vx * vx + vz * vz);
					if (u < 0 || u > 1) continue;
					if (Math.hypot(ax + vx * u - m.x, az + vz * u - m.z) < 2.1) tight++;
				}
		expect(tight).toBe(0);
	});
});

test('rails that cross are open for the flanges, a step long and never on a plain track', () => {
	const { cuts, checks } = pointsOf(tracks);
	const all = [...cuts.values()].flat();
	expect(all.length).toBeGreaterThan(200);
	for (const { from, to } of all) {
		expect(to - from).toBeGreaterThan(0.1);
		expect(to - from).toBeLessThan(2);
	}
	// Two rails cross each time, and each of them has a check rail opposite.
	expect(all.length % 2).toBe(0);
	expect(checks.length).toBe(all.length);
	const net = new Net(tracks);
	for (const { track, at: far } of checks) {
		const { x, z } = along(tracks[track]!, far, spot());
		expect(net.near(x, z, track)).toBeLessThan(2.2);
	}
});

test('trains stand on wheels: solid ones, on the rails, and boxes close the space below the floor', () => {
	for (const look of ['s-head', 's-middle'] as const) {
		const at = underOf(look).getAttribute('position');
		let [low, treads] = [9, 0];
		for (let i = 0; i < at.count; i++) {
			low = Math.min(low, at.getY(i));
			if (Math.abs(at.getY(i)) < 0.005) treads++;
		}
		expect(low).toBeGreaterThan(-0.005);
		expect(treads).toBeGreaterThan(7);
	}
});

describe('the trains', () => {
	const others = services(tracks);
	const plan = [...others, ...sbahn(tracks, readLines(asset('lines')), others)];

	test('run on tracks that pass under the bridge and stop at the platform', () => {
		expect(plan.length).toBeGreaterThan(5);
		const stops = plan.filter((s) => s.stop && !s.turns);
		expect(stops.length).toBeGreaterThan(600);
		expect(new Set(stops.map((s) => s.track)).size).toBe(2);
		for (const s of stops) {
			const here = along(tracks[s.track]!, s.stop!.at, spot());
			const [, t] = frame(here.x, here.z);
			const half = s.units * 33.7;
			expect(t - half).toBeGreaterThan(ENDS.from - 3);
			expect(t + half).toBeLessThan(ENDS.to + 3);
		}
	});

	test('come smoothly: no train ever jumps or overtakes itself', () => {
		plan.forEach((s, n) => {
			// Of the timetable's trains those of one hour.
			if (s.hour !== undefined && s.hour !== 12) return;
			const { long } = tracks[s.track]!;
			let before = runAt(s, n, long, 0, 12);
			for (let time = 0.1; time < Math.min(s.every * 2, 3600); time += 0.1) {
				const now = runAt(s, n, long, time, 12);
				if (before.on && now.on && Math.abs(now.at - before.at) < 200)
					expect(Math.abs(now.at - before.at)).toBeLessThan(s.fast * 0.1 + 0.01);
				before = now;
			}
		});
	});

	test('never meet: two services keep a track’s breadth apart', () => {
		const [a, b] = [spot(), spot()];
		// Trains of the timetable share a track one after the other: rail.test.ts looks at those.
		const one = plan.filter((p, i) => plan.findIndex((q) => q.track === p.track) === i);
		one.forEach((p, i) => {
			for (const q of one.slice(i + 1)) {
				const [one, two] = [tracks[p.track]!, tracks[q.track]!];
				expect(one).not.toBe(two);
				for (let d = 0; d < one.long; d += 12)
					for (let e = 0; e < two.long; e += 6) {
						along(one, d, a);
						along(two, e, b);
						// Farther out two tracks join: rail.test.ts sees to it that no two trains are there at once.
						if (Math.abs(frame(a.x, a.z)[1]) > 400) continue;
						expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(3.3);
					}
			}
		});
	});

	test('sleep at night', () => {
		expect(share(3)).toBe(0);
		expect(share(18)).toBe(1);
	});
});

describe('the people', () => {
	const { people, ways } = everybody(city, land);
	const evening = { hour: 20.4, season: 'summer', rain: 0, wet: 0, snowfall: 0 };

	test('sit on the arches by the dozen on a warm evening, fewer by day, none in rain or winter', () => {
		const seats = people.filter((p) => p.place === 'park');
		expect(seats.length).toBeGreaterThan(60);
		expect(sittingNow(evening) * seats.length).toBeGreaterThan(50);
		expect(sittingNow({ ...evening, hour: 14 })).toBeLessThan(0.35);
		expect(sittingNow({ ...evening, rain: 0.6, wet: 1 })).toBe(0);
		expect(sittingNow({ ...evening, season: 'winter' })).toBe(0);
		for (const { x, z, y } of seats) {
			const [s, t] = frame(x, z);
			// On the iron, not in the air and not in the street.
			expect(Math.abs(Math.abs(t) - ARCH)).toBeLessThan(0.3);
			const off = Math.abs(s - Math.round(s / SPAN) * SPAN);
			const iron = off < SADDLE ? SEAT : upper(off / SPAN);
			expect(Math.abs(y + 0.45 - iron)).toBeLessThan(0.12);
		}
	});

	test('sit level, each on iron of their own: no hip in the steel, no one in another’s lap', () => {
		const seats = people.filter((p) => p.place === 'park');
		const iron = (s: number) => {
			const off = Math.abs(s - Math.round(s / SPAN) * SPAN);
			return off < SADDLE ? SEAT : upper(off / SPAN);
		};
		seats.forEach(({ x, z, heading }, i) => {
			const hip = (d: number) =>
				iron(frame(x + Math.cos(heading) * d, z + Math.sin(heading) * d)[0]);
			expect(Math.abs(hip(0.2) - hip(-0.2))).toBeLessThan(0.05);
			// Shoulder to shoulder on the plate; up the arch nobody's shoes in the next one's hair.
			const [s] = frame(x, z);
			const steep = iron(s + 0.1) !== iron(s - 0.1);
			for (const o of seats.slice(0, i).concat(seats.slice(i + 1)))
				expect(Math.hypot(o.x - x, o.z - z)).toBeGreaterThan(steep ? 1.2 : 0.5);
		});
	});

	test('walk on the pavements and wait behind the white line', () => {
		for (let i = 0; i < ways.at.length; i += 4) {
			const t = Math.abs(onStreet(ways.at[i]!, ways.at[i + 2]!)![1]);
			expect(t).toBeGreaterThan(5.2);
			expect(t).toBeLessThan(EDGE - 0.4);
		}
		for (const p of people.filter((q) => q.place === 'square')) {
			const [s, t] = frame(p.x, p.z);
			const [a, b] = edges(t);
			expect(Math.min(s - a, b - s)).toBeGreaterThan(1.3);
			expect(city(p.x, p.z) + p.y).toBeCloseTo(land(p.x, p.z) + 0.4 + HIGH, 3);
		}
	});
});

test('weeds grow between the tracks, and nothing grows where a train runs', () => {
	const soil = new Soil(new Net(tracks), land);
	let count = 0;
	for (let u = -152; u < -136; u++)
		for (let v = -38; v < -28; v++) {
			const list = soil.grow(u, v);
			count += list.length / 6;
			for (let i = 0; i < list.length; i += 60)
				for (const { line } of tracks)
					for (const [px, pz] of line)
						if (Math.hypot(px - list[i]!, pz - list[i + 2]!) < 1.6)
							throw new Error(`a tuft stands on a track at ${list[i]}, ${list[i + 2]}`);
		}
	expect(count).toBeGreaterThan(3000);
});

test('the coat of the bus station goes round the house the map has there', () => {
	const inside = at(173, 110);
	const house = outlines().list.find(({ ring }) => within(ring, ...inside))!;
	expect(house).toBeDefined();
	for (const p of house.ring) {
		const [s, t] = frame(...p);
		const [a, b] = sides(t);
		expect(s - a).toBeGreaterThan(0.5);
		expect(b - s).toBeGreaterThan(0.5);
		expect(t).toBeGreaterThan(29);
		expect(t).toBeLessThan(199);
	}
	expect(COAT.roof).toBeCloseTo(house.top - house.bottom, 0);
});

describe('what it costs', () => {
	test('near and far', () => {
		const near =
			triangles((f) => arches(f, true)) +
			triangles((f) => underside(f, true)) +
			triangles((f) => surface(f, true)) +
			triangles((f) => piers(f, land, true)) +
			triangles((f) => railing(f, true)) +
			triangles((f) => lamps(f)) +
			triangles((f) => new Platform(land).build(f)) +
			triangles((f) => shell(f, land, true));
		const far =
			triangles((f) => arches(f, false)) +
			triangles((f) => underside(f, false)) +
			triangles((f) => surface(f, false)) +
			triangles((f) => ramps(f, land)) +
			triangles((f) => piers(f, land, false)) +
			triangles((f) => new Platform(land).build(f, false)) +
			triangles((f) => shell(f, land, false));
		console.log({ near, far });
		expect(near).toBeLessThan(330_000);
		expect(far).toBeLessThan(40_000);
	});

	test('the platform lies between its tracks', () => {
		for (let t = ENDS.from; t < ENDS.to; t += 8) {
			const [a, b] = edges(t);
			expect(b - a).toBeGreaterThan(6);
			for (const s of crossings(lines, t).filter((s) => s > 90))
				expect(s < a - 1.4 || s > b + 1.4).toBe(true);
		}
	});
});
