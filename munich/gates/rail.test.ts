// The U-Bahn and S-Bahn against the official timetable: which line runs where, how often, how far,
// and what the signs say. The files themselves are the judge where they lie in the cache; what the
// city shows is read from the baked file alone.
import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import type { Arrays } from '../city/pack';
import { inBox, WORLD } from '../city/geo';
import { along, lay, linesOf, spot, type Track } from '../engine/hacker/field/tracks';
import { leaves, runAt, type Service, services } from '../engine/hacker/trains/timetable';
import { readLines } from '../engine/lines';
import { callsAt } from '../engine/rail/above';
import { Mouths } from '../engine/under/mouths';
import { pitOf } from '../engine/under/pit';
import { APART, spread } from '../engine/rail/spread';
import { sbahn } from '../engine/rail/west';
import { readWays, type UnderMeta } from '../engine/under/data';
import { stationAt } from '../engine/under/lines';
import { departures, Trains } from '../engine/under/trains';
import { ROWS } from '../engine/under/trains/sheet';
import { asset, ground } from './read';

const ways = readWays(asset('under') as unknown as { meta: UnderMeta; arrays: Arrays });
const trains = new Trains(ways);
const { stations, goals } = ways.times;
const FILES = new URL('../.cache/lines/rv.zip', import.meta.url).pathname;

/** Trains of a line that leave a track's anchor in an hour, and where they go. */
const told = (track: string, hour: number, line?: string) => {
	const i = ways.tracks.findIndex((t) => t.name === track);
	return ways.timetables[i]!.hours[hour]!.filter((s) => !line || s.line === line);
};
const ends = (track: string, hour: number, line: string) =>
	[...new Set(told(track, hour, line).map((s) => s.to))].sort();

describe('the lines', () => {
	test('are those of the timetable, and the S7 is not in the tunnel', () => {
		const lines = (name: string) => ways.tracks.find((t) => t.name === name)!.lines;
		for (const way of ['south', 'north']) {
			expect(lines(`u36-${way}`)).toBe('U3 U6');
			expect(lines(`u28-${way}`)).toBe('U2');
			expect(lines(`u17-${way}`)).toBe('U1 U7');
		}
		for (const way of ['east', 'west']) {
			expect(lines(`u45-${way}`)).toBe('U4 U5');
			expect(lines(`s-${way}`)).toBe('S1 S2 S3 S4 S5 S6 S8');
		}
	});

	test('end where they end', () => {
		expect(ends('u45-west', 12, 'U4')).toEqual(['Theresienwiese']);
		expect(ends('u45-west', 5, 'U4')).toContain('Westendstraße');
		expect(ends('u45-east', 12, 'U4')).toEqual(['Arabellapark']);
		expect(ends('u45-west', 12, 'U5')).toEqual(['Laimer Platz']);
		expect(ends('u45-east', 12, 'U5')).toEqual(['Neuperlach Süd']);
		expect(ends('u17-south', 12, 'U1')).toEqual(['Mangfallplatz']);
		expect(ends('u17-north', 12, 'U1')).toEqual(['Olympia-Einkaufszentrum']);
		expect(ends('u28-south', 12, 'U2')).toEqual(['Messestadt Ost']);
		expect(ends('u28-north', 12, 'U2')).toEqual(['Feldmoching']);
		expect(ends('u36-north', 12, 'U3')).toEqual(['Moosach']);
		expect(ends('u36-south', 12, 'U3')).toEqual(['Fürstenried West']);
		expect(ends('u36-north', 12, 'U6')).toEqual([
			'Garching-Forschungszentrum',
			'Münchner Freiheit'
		]);
		expect(ends('u36-south', 12, 'U6')).toEqual(['Brudermühlstraße', 'Klinikum Großhadern']);
		// One train with two ends: it is divided at Neufahrn.
		expect(ends('s-west', 12, 'S1')).toEqual(['Flughafen München / Freising']);
		expect(ends('s-east', 12, 'S1')).toEqual(['Leuchtenbergring']);
		expect(ends('s-east', 12, 'S8')).toEqual(['Flughafen München']);
		expect(ends('s-west', 12, 'S8')).toEqual(['Herrsching']);
	});

	test('run as often as by the timetable, at every hour', () => {
		const n = (track: string, hour: number, line: string) => told(track, hour, line).length;
		expect([8, 12, 20].map((h) => n('u28-south', h, 'U2'))).toEqual([12, 12, 6]);
		expect([8, 12, 20].map((h) => n('u36-north', h, 'U3'))).toEqual([12, 6, 6]);
		expect([8, 12, 20].map((h) => n('s-west', h, 'S8'))).toEqual([3, 3, 3]);
		// The U7 helps the U1 between the Olympia-Einkaufszentrum and Sendlinger Tor in the rush only.
		expect([8, 16].map((h) => n('u17-south', h, 'U7'))).toEqual([6, 6]);
		expect([5, 10, 11, 21].map((h) => n('u17-south', h, 'U7'))).toEqual([0, 0, 0, 0]);
		// At night there is no U-Bahn, but the S8 goes to the airport.
		for (const t of ways.tracks) if (t.system === 'u') expect(told(t.name, 2)).toEqual([]);
		expect([...told('s-east', 2), ...told('s-west', 2)].map((s) => s.line)).toContain('S8');
	});

	test('turn at Sendlinger Tor and at Theresienwiese, and stop nowhere beyond', () => {
		const at = (track: string, k: number) =>
			ways.tracks.find((t) => t.name === track)!.stops[k]!.station;
		for (const s of told('u17-south', 8, 'U7'))
			expect(at('u17-south', s.last)).toBe('sendlinger-tor-u12');
		for (const s of told('u17-north', 8, 'U7'))
			expect(at('u17-north', s.first)).toBe('sendlinger-tor-u12');
		for (const s of told('u45-west', 12, 'U4'))
			expect(at('u45-west', s.last)).toBe('theresienwiese');
		for (const s of told('u45-east', 12, 'U4'))
			expect(at('u45-east', s.first)).toBe('theresienwiese');
		const at8 = (place: string) =>
			departures(trains, 'u17-south', place, 0, 8, 40).map((d) => d.line);
		expect(at8('fraunhoferstrasse')).not.toContain('U7');
		expect(at8('sendlinger-tor-u12')).not.toContain('U7');
		expect(at8('stiglmaierplatz')).toContain('U7');
	});
});

test.skipIf(!existsSync(FILES))('every train of the day in the file runs in the city', async () => {
	const { railTrips } = await import('../bake/under/feed');
	const { spelt } = await import('../bake/under/timetable');
	const trips = railTrips();
	for (const { name, stops, system } of ways.tracks) {
		const i = ways.tracks.findIndex((t) => t.name === name);
		const { anchor, hours } = ways.timetables[i]!;
		const { x, z } = ways.tracks[i]!.line.read(stops.find((s) => s.station === anchor)!.at, {
			x: 0,
			y: 0,
			z: 0,
			dx: 0,
			dy: 0,
			dz: 0,
			lean: 0
		});
		const next = ways.tracks[i]!.line.read(
			stops[stops.findIndex((s) => s.station === anchor) - 1]!.at,
			{ x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, lean: 0 }
		);
		const lines = ways.times.lines[i]!;
		const real = Array.from({ length: 24 }, () => new Set<string>());
		for (const t of trips) {
			if (t.system !== system || !lines.includes(t.line)) continue;
			const near = (c: { x: number; z: number }, p: { x: number; z: number }) =>
				Math.hypot(c.x - p.x, c.z - p.z) < 90;
			const k = t.calls.findIndex((c) => near(c, { x, z }));
			// It has to have come from the station before, or to begin here: that tells the direction.
			if (k < 0 || (k ? !near(t.calls[k - 1]!, next) : false)) continue;
			if (!k && !spelt(t.calls.at(-1)!.name)) continue;
			const { second } = t.calls[k]!;
			if (k) real[Math.floor(second / 3600) % 24]!.add(`${t.line} ${Math.round(second / 30)}`);
		}
		hours.forEach((list, h) => {
			// Trains that begin at the anchor are counted by the other test.
			const first = stops.findIndex((s) => s.station === anchor);
			const mine = list.filter((s) => s.first < first).length;
			expect(mine, `${name} at ${h}`).toBe(real[h]!.size);
		});
	}
});

describe('trains on one track', () => {
	test('leave as the timetable spaces them, and never too close to stop', () => {
		for (const way of ['south', 'north', 'east', 'west'])
			for (const anchor of new Set(ways.times.anchors))
				for (let h = 0; h < 24; h++) {
					const own = ways.tracks.flatMap((t, i) =>
						t.name.endsWith(way) && ways.times.anchors[i] === anchor
							? ways.timetables[i]!.hours[h]!.map((s) => ({ at: s.at, system: t.system }))
							: []
					);
					own.sort((a, b) => a.at - b.at);
					own.forEach(({ at, system }, i) => {
						const next = own[i + 1]?.at ?? own[0]!.at + 3600;
						if (own.length > 1) expect(next - at).toBeGreaterThan(APART[system] - 0.3);
					});
				}
	});

	test('are pushed apart no further than they must', () => {
		expect(spread([0, 300, 600], 100)).toEqual([0, 300, 600]);
		const [a, b] = spread([600, 620], 100) as [number, number];
		expect([Math.round(a), Math.round(b)]).toEqual([560, 660]);
	});

	test('of two lines that share the rails never touch, at any hour', () => {
		for (const hour of [0, 6, 8, 12, 16, 23])
			for (let t = 0; t < 3600; t += 11) {
				trains.to(t, hour);
				const now = trains.list.slice(0, trains.count);
				for (const one of now)
					for (const other of now)
						if (one !== other && one.track === other.track)
							expect(Math.abs(one.at - other.at)).toBeGreaterThan((one.long + other.long) / 2 + 40);
			}
	});
});

/** The lines as the stops and the open tracks know them. */
const sheets = readLines(asset('lines'));

describe('above the ground', () => {
	const { east, west } = callsAt(sheets, 'Hackerbrücke');
	const lines = (list: typeof east, hour: number) => [
		...new Set(list.filter((c) => c.hour === hour).map((c) => c.line))
	];

	test('the seven lines of the tunnel pass Hackerbrücke, and the S7 does not', () => {
		const all = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S8'];
		expect(lines(east, 12).sort()).toEqual(all);
		expect(lines(west, 12).sort()).toEqual(all);
		expect(lines([...east, ...west], 2)).toEqual(['S8']);
		expect(west.filter((c) => c.line === 'S8').map((c) => c.to)).toContain('Herrsching');
	});

	test('as many trains go in and out as run through the tunnel', () => {
		for (const [list, track] of [
			[east, 's-east'],
			[west, 's-west']
		] as const)
			for (const hour of [8, 12, 20]) {
				const above = list.filter((c) => c.hour === hour).length;
				expect(Math.abs(above - told(track, hour).length)).toBeLessThan(3);
			}
	});

	test('no two on one track come closer than a train and its way to brake', () => {
		const tracks = lay(linesOf(asset('streets')), ground());
		const plan = sbahn(tracks, sheets, services(tracks));
		expect(new Set(plan.map((s) => s.track)).size).toBe(3);
		for (const hour of [8, 12])
			for (let t = 0; t < 3600; t += 7) {
				const on = plan.flatMap((s, n) => {
					const run = runAt(s, n, tracks[s.track]!.long, t, hour);
					return run.on ? [{ ...run, track: s.track, half: s.units * 33.7 }] : [];
				});
				for (const a of on)
					for (const b of on)
						if (a !== b && a.track === b.track)
							expect(Math.abs(a.at - b.at)).toBeGreaterThan(a.half + b.half + 60);
			}
	});
});

/** Where a train is at a second: points every eight metres of it. */
function body(track: Track, s: Service, time: number, hour: number): [number, number][] {
	const run = runAt(s, 0, track.long, time, hour);
	const half = s.units * 33.7;
	const out: [number, number][] = [];
	for (let d = run.at - half; run.on && d <= run.at + half; d += 8) {
		if (d < 0 || d > track.long) continue;
		const { x, z } = along(track, d, spot());
		out.push([x, z]);
	}
	return out;
}

describe('stations where trains turn', () => {
	test('a train that leaves the main station waits at the switch until the other has passed', () => {
		const tracks = lay(linesOf(asset('streets')), ground());
		const plan = sbahn(tracks, sheets, services(tracks));
		for (const hour of [5, 9, 14, 22]) {
			const now = plan.filter((s) => s.hour === hour);
			const [own, others] = [now.filter((s) => s.turns), now.filter((s) => !s.turns)];
			for (let t = 0; t < 3600; t += 5) {
				const mine = own.flatMap((s) => body(tracks[s.track]!, s, t, hour));
				if (!mine.length) continue;
				const them = others.flatMap((s) => body(tracks[s.track]!, s, t, hour));
				for (const [x, z] of mine)
					for (const [u, v] of them)
						if (Math.hypot(x - u, z - v) < 3.3) throw new Error(`${hour} h ${t} s`);
			}
		}
	});

	test('the S7 ends at the main station, waits there and goes back, three times an hour', () => {
		const tracks = lay(linesOf(asset('streets')), ground());
		const plan = sbahn(tracks, sheets, services(tracks));
		const own = plan.filter((s) => s.turns);
		expect(new Set(own.map((s) => s.line))).toEqual(new Set(['S7']));
		expect(own.filter((s) => s.hour === 12).map((s) => s.to)).toEqual(
			Array(3).fill('Wolfratshausen')
		);
		for (const s of own) {
			// It stands beside platforms 27 to 36, and is there when it has to leave.
			const { long } = tracks[s.track]!;
			const { x } = along(tracks[s.track]!, s.stop!.at, spot());
			expect(x).toBeGreaterThan(-1560);
			const run = runAt(s, 0, long, s.from + leaves(s, long) - 5, s.hour!);
			expect([run.on, run.speed, Math.round(run.at - s.stop!.at)]).toEqual([true, 0, 0]);
			const gone = runAt(s, 0, long, s.from + leaves(s, long) + 30, s.hour!);
			expect(along(tracks[s.track]!, gone.at, spot()).x).toBeLessThan(x - 100);
		}
	});
});

describe('the ways in', () => {
	const { mouths, plans } = ways;
	const title = (i: number) => stations[i]!.title;

	test('every station below the ground has stairs from the street', () => {
		const built = plans.map((p) => stationAt(ways.times, ...p.centre).title);
		const above = ['Hackerbrücke', 'St.-Martin-Straße'];
		const seen = new Set([...built, ...above, ...mouths.map((m) => title(m.station))]);
		expect(stations.map((s) => s.title).filter((s) => !seen.has(s))).toEqual([]);
	});

	test('stand on the pavement, and nobody can walk down into nothing', () => {
		const all = new Mouths(ways, ground());
		for (const { top, down, run, y } of mouths) {
			expect(run).toBeGreaterThan(5);
			const at = (d: number) => [top[0] + down[0] * d, top[1] + down[1] * d] as const;
			expect(all.free(at(run / 2)[0], y, at(run / 2)[1])).toBe(false);
			expect(all.free(at(-1.5)[0], y, at(-1.5)[1]) ?? true).toBe(true);
		}
	});

	test('show the front of their steps to whoever looks down', () => {
		const pit = pitOf({ station: 0, top: [0, 0], down: [0, -1], run: 8, wide: 3, y: 0 });
		const mesh = new Mesh(pit, new MeshBasicMaterial());
		const look = new Raycaster(new Vector3(0, 1.6, 1), new Vector3(0, -0.6, -1).normalize());
		const [hit] = look.intersectObject(mesh);
		expect(hit!.point.y).toBeLessThan(-0.1);
		const down = new Raycaster(new Vector3(0.4, 5, -3.1), new Vector3(0, -1, 0));
		expect(down.intersectObject(mesh)[0]!.point.y).toBeCloseTo(-1.6, 1);
	});
});

describe('the signs', () => {
	test('there is a row for every line and end of the day', () => {
		expect(goals.length).toBeLessThanOrEqual(ROWS);
		expect(new Set(goals.map((g) => `${g.line} ${g.to}`)).size).toBe(goals.length);
		for (const { to } of goals) expect(to).not.toMatch(/\(Ob|^München |,|Hbf|Garch\./);
	});

	test('every station in the box has its name and its lines', () => {
		const lines = (title: string) => {
			const s = stations.find((o) => o.title === title);
			return s ? [...s.u, ...s.s].join(' ') : 'missing';
		};
		const tunnel = 'S1 S2 S3 S4 S5 S6 S8';
		expect(lines('Marienplatz')).toBe(`U3 U6 ${tunnel}`);
		expect(lines('Karlsplatz (Stachus)')).toBe(`U4 U5 ${tunnel}`);
		expect(lines('Hauptbahnhof')).toBe('U1 U2 U4 U5 U7 S1 S2 S3 S4 S5 S6 S7 S8');
		expect(lines('Sendlinger Tor')).toBe('U1 U2 U3 U6 U7');
		expect(lines('Odeonsplatz')).toBe('U3 U4 U5 U6');
		expect(lines('Isartor')).toBe(tunnel);
		expect(lines('Rosenheimer Platz')).toBe(tunnel);
		expect(lines('Ostbahnhof')).toBe(`U5 ${tunnel}`);
		expect(lines('Hackerbrücke')).toBe(tunnel);
		expect(lines('Kolumbusplatz')).toBe('U1 U2');
		expect(lines('Fraunhoferstraße')).toBe('U1 U2');
		expect(lines('Maillingerstraße')).toBe('U1 U7');
		expect(lines('St.-Martin-Straße')).toBe('S3 S5');
		expect(lines('Harras')).toBe('U6');
		expect(lines('Max-Weber-Platz')).toBe('U4 U5');
		expect(lines('Prinzregentenplatz')).toBe('U4');
		for (const s of stations) expect(inBox(s.x, s.z, WORLD), s.title).toBe(true);
	});

	test('the plan over a carriage’s doors has the stops of its line, in order, with every change', () => {
		const { plans } = ways.times;
		expect(plans.map((p) => p.line)).toEqual([...new Set(goals.map((g) => g.line))].sort());
		const stops = (line: string) => plans.find((p) => p.line === line)!.stops;
		const order = (line: string, names: string[]) => {
			const at = names.map((n) => stops(line).findIndex((s) => s.name === n));
			expect(at, line).not.toContain(-1);
			const up = at.every((v, i) => !i || v > at[i - 1]!);
			const down = at.every((v, i) => !i || v < at[i - 1]!);
			expect(up || down, line).toBe(true);
		};
		order('U6', ['Universität', 'Odeonsplatz', 'Marienplatz', 'Sendlinger Tor', 'Goetheplatz']);
		order('U2', ['Theresienstraße', 'Königsplatz', 'Hauptbahnhof', 'Sendlinger Tor']);
		order('S8', ['Hackerbrücke', 'Hauptbahnhof', 'Karlsplatz', 'Marienplatz', 'Isartor']);
		const change = (line: string, name: string) =>
			stops(line)
				.find((s) => s.name === name)!
				.change.join(' ');
		expect(change('U3', 'Marienplatz')).toBe('S1 S2 S3 S4 S5 S6 S8 U6');
		expect(change('U5', 'Odeonsplatz')).toBe('U3 U4 U6');
		expect(change('U1', 'Sendlinger Tor')).toBe('U2 U3 U6 U7');
	});

	test('a platform is called what the timetable calls it', () => {
		const at = { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 0, lean: 0 };
		for (const hall of ways.halls) {
			const [rail] = hall.rails;
			const { x, z } = ways.tracks.find((t) => t.name === rail!.track)!.line.read(rail!.at, at);
			expect(hall.title).toBe(stationAt(ways.times, x, z).title);
		}
	});

	test('a board tells the next trains of both pairs of lines at the edge they share', () => {
		const list = departures(trains, ['u17-south', 'u28-south'], 'fraunhoferstrasse', 0, 12, 6);
		expect(new Set(list.map((d) => d.line))).toEqual(new Set(['U1', 'U2']));
		for (let i = 1; i < list.length; i++)
			expect(list[i]!.seconds).toBeGreaterThanOrEqual(list[i - 1]!.seconds);
	});
});
