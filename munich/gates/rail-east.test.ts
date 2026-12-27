// The S-Bahn above the ground in the east: every train of the timetable comes out of the tunnel,
// stops at Ostbahnhof and goes on where it belongs, the S3 and S5 by way of St.-Martin-Straße.
import { describe, expect, test } from 'bun:test';
import { along, spot } from '../engine/hacker/field/tracks';
import { runAt } from '../engine/hacker/trains/timetable';
import { readLines } from '../engine/lines';
import { eastbound, eastern } from '../engine/rail/east';
import { legAt, until } from '../engine/rail/legs';
import { visitsAt } from '../engine/rail/visits';
import { asset, ground } from './read';

const sheets = readLines(asset('lines'));

const yard = eastern(asset('streets'), ground());
const plan = eastbound(yard, sheets);
/** Trains of the timetable that call at a station in an hour, one that is divided counted once. */
const real = (station: string, hour: number, line?: string) =>
	visitsAt(sheets, station).filter(
		(v) => Math.floor(v.second / 3600) === hour && (!line || v.line === line)
	);

describe('the yard at Ostbahnhof', () => {
	test('every line of the tunnel stops at Ostbahnhof as often as by the timetable', () => {
		expect(yard.length).toBe(6);
		for (const hour of [0, 3, 8, 13, 18, 23])
			for (const line of ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S8']) {
				// A train from the airport that ends here goes back to the west as the same train.
				const own = real('München Ost', hour, line).filter(
					(v) => v.goes || v.comes!.x < v.here.x + 100
				);
				const seen = plan.filter((s) => s.hour === hour && s.line === line);
				expect(seen.length, `${line} at ${hour}`).toBe(own.length);
			}
		const day = (line: string) => plan.filter((s) => s.line === line).length;
		expect(day('S3')).toBeGreaterThan(140);
		expect(day('S5')).toBeGreaterThan(110);
		expect(plan.some((s) => s.line === 'S7')).toBe(false);
		// Those that end here come out of the tunnel too, and their sign says so.
		expect(plan.filter((s) => s.line === 'S2' && s.to?.includes('Ost')).length).toBe(29);
	});

	test('the S3 and S5 change their direction there and stop at St.-Martin-Straße', () => {
		const halt = visitsAt(sheets, 'St.Martin')[0]!.here;
		for (const hour of [3, 8, 13, 18, 23]) {
			const south = plan.filter((s) => s.hour === hour && s.legs!.length === 3);
			// The hour is that of Ostbahnhof, two minutes away.
			expect(Math.abs(south.length - real('St.Martin', hour).length)).toBeLessThan(3);
			for (const s of south) {
				const stands = new Set<string>();
				for (let t = 0; t < 3600; t += 5) {
					const run = runAt(s, 0, 0, t, hour);
					if (!run.on || run.open < 1) continue;
					const p = along(yard[run.track!]!, run.at, spot());
					if (Math.hypot(p.x - halt.x, p.z - halt.z) < 12) stands.add('south');
					if (Math.hypot(p.x - 2214, p.z - 1082) < 12) stands.add('Ostbahnhof');
				}
				expect([...stands].sort(), `${s.line} ${s.to}`).toEqual(['Ostbahnhof', 'south']);
			}
		}
	});
});

describe('trains in the yard', () => {
	test('trains run without a jump, and leave when the timetable says', () => {
		for (const s of plan.filter((q) => q.hour === 8)) {
			let last: { x: number; z: number } | undefined;
			for (let t = 0; t < 600; t += 0.5) {
				const run = legAt(s.legs!, s.fast, t);
				if (!run.on) break;
				const p = along(yard[run.track!]!, run.at, spot());
				if (last) expect(Math.hypot(p.x - last.x, p.z - last.z)).toBeLessThan(s.fast * 0.5 + 0.9);
				last = { x: p.x, z: p.z };
			}
		}
		// The file counts in whole minutes: no train is moved by more than it takes to let one pass.
		const moved = [8, 13, 18].flatMap((hour) => {
			const own = real('München Ost', hour).filter((v) => v.goes || v.comes!.x < v.here.x + 100);
			return plan
				.filter((s) => s.hour === hour)
				.map((s, i) => {
					const main = s.legs!.findIndex((l) => l.to === s.stop!.at && l.track === s.track);
					return Math.abs(s.from + until(s.legs!, s.fast, main) - (own[i]!.second % 3600));
				});
		});
		expect(Math.max(...moved)).toBeLessThan(150);
	});

	test('none of them touches another, at any hour', () => {
		for (let hour = 0; hour < 24; hour++)
			for (let t = 0; t < 3600; t += 15) {
				const on = plan.flatMap((s) => {
					if (s.hour !== hour) return [];
					const run = runAt(s, 0, 0, t, hour);
					if (!run.on) return [];
					const track = yard[run.track!]!;
					const body: [number, number][] = [];
					for (let d = -s.units * 33.7; d <= s.units * 33.7; d += 8) {
						const at = run.at + d;
						if (at < 0 || at > track.long) continue;
						const { x, z } = along(track, at, spot());
						body.push([x, z]);
					}
					return [body];
				});
				on.forEach((a, i) => {
					for (const b of on.slice(i + 1))
						for (const p of a)
							for (const q of b) expect(Math.hypot(p[0] - q[0], p[1] - q[1])).toBeGreaterThan(3.6);
				});
			}
	});
});
