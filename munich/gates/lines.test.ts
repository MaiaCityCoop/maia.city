// Every line of the city against the official timetable. lines.truth.json is a second reading of the
// same files by another program (Python), so a slip in the bake shows here. It holds the timetable
// until 12 December 2026; what changed on the 13th is written out below as facts.
import { expect, test } from 'bun:test';
import { statSync } from 'node:fs';
import { headway, readLines, type Kind, type Way } from '../engine/lines';
import { WORLD } from '../city/geo';
import { asset } from './read';
import truth from './lines.truth.json';

type Row = {
	kind: Kind;
	line: string;
	from: string;
	to: string;
	count: number;
	inside: [string, number, number][];
	hourly: number[];
};
const NEW_NAME: Record<string, string> = { 'Tierpark (Alemannenstr.)': 'Tierpark Hellabrunn' };
const name = (n: string) => NEW_NAME[n] ?? n.replace(/^München, /, '');
const posts = truth.posts as [string, number, number][];
const rows = (truth.ways as [Kind, string, string, string, number, number[], number[]][]).map(
	([kind, line, from, to, count, inside, hourly]): Row => ({
		...{ kind, line, count, hourly, from: name(from), to: name(to) },
		inside: inside.map((i) => [name(posts[i]![0]), posts[i]![1], posts[i]![2]])
	})
);
const ways = readLines(asset('lines'));
const of = (kind: Kind, line: string) => ways.filter((w) => w.kind === kind && w.line === line);
const inside = (w: Way) => w.halts.filter((h) => h.inside);
/** On the very rim the two readings may differ by a metre about what is inside. */
const clear = (x: number, z: number) =>
	Math.min(x - WORLD.minX, WORLD.maxX - x, z - WORLD.minZ, WORLD.maxZ - z) > 8;
const total = (hourly: number[]) => hourly.reduce((a, b) => a + b, 0);
const often = (r: Row) => total(r.hourly) >= 10 || Math.max(...r.hourly) >= 2;
/** Lines the change of December touched in what the gate compares. */
const CHANGED = new Set(['tram 19', 'tram 21', 'tram 25']);

test('every line that touches the city is there, and no other', () => {
	const list = (l: { kind: string; line: string }[]) =>
		[...new Set(l.map((w) => `${w.kind} ${w.line}`))].sort();
	expect(list(ways)).toEqual(list(rows));
	expect(list(ways).length).toBe(68);
});

test('every frequent pattern has its ends, its stops, their places and its departures', () => {
	const wrong: string[] = [];
	for (const r of rows.filter(often)) {
		if (CHANGED.has(`${r.kind} ${r.line}`)) continue;
		const title = `${r.kind} ${r.line} ${r.from} - ${r.to}`;
		const twins = of(r.kind, r.line).filter((w) => w.from === r.from && w.to === r.to);
		const told = r.inside.filter(([, x, z]) => clear(x, z));
		const calls = (w: Way) => inside(w).filter((h) => clear(h.x, h.z));
		const same = (w: Way) =>
			calls(w)
				.map((h) => h.name)
				.join() === told.map((p) => p[0]).join();
		const fit = twins.filter((w) => w.halts.length === r.count && same(w));
		// Two patterns may differ outside the city only.
		const one = fit.find((w) => r.hourly.every((n, h) => w.hourly[h]! >= n)) ?? fit[0];
		if (!one) wrong.push(`${title}: missing`);
		else {
			// Different platforms of one stop lie up to a street apart.
			const off = calls(one).map((h, i) => Math.hypot(h.x - told[i]![1], h.z - told[i]![2]));
			if (Math.max(...off) > 160) wrong.push(`${title}: a stop is ${Math.max(...off)} m off`);
			if (off.filter((d) => d > 1.5).length > 2) wrong.push(`${title}: stops are off`);
			if (r.hourly.some((n, h) => one.hourly[h]! < n)) wrong.push(`${title}: departures missing`);
		}
	}
	expect(wrong).toEqual([]);
});

test('both directions run, and hardly a departure of any line is lost', () => {
	/** The two that changed branches are counted together, the 25 has a test of its own. */
	const group = (line: string) => (line === '19' || line === '21' ? '19 and 21' : line);
	for (const kind of ['tram', 'bus', 'u', 's'] as const) {
		const all = new Map<string, number>();
		for (const r of rows)
			if (r.kind === kind) all.set(group(r.line), (all.get(group(r.line)) ?? 0) + total(r.hourly));
		for (const [line, runs] of all) {
			if (line === '25') continue;
			const own = ways.filter((w) => w.kind === kind && group(w.line) === line);
			const shown = total(own.flatMap((w) => w.hourly));
			expect(shown, line).toBeLessThanOrEqual(runs);
			// Single short runs of a day are left out; the night and country lines have few runs at all.
			expect(shown, line).toBeGreaterThanOrEqual(runs - Math.max(6, runs * 0.05));
		}
	}
	for (const line of new Set(ways.map((w) => w.kind + w.line))) {
		const own = ways.filter((w) => w.kind + w.line === line);
		// The way back of a line that only just touches the city may pass outside of it.
		const told = rows.filter((r) => r.kind + r.line === line && total(r.hourly) > 1);
		if (new Set(told.map((r) => r.from)).size > 1)
			expect(new Set(own.map((w) => w.from)).size, line).toBeGreaterThan(1);
	}
});

// The operator's file has 19 trains of the U7 twice, in two calendars that both run that day.
test('no train of the U-Bahn is in the file twice', () => {
	for (const w of ways.filter((v) => v.kind === 'u'))
		expect(new Set(w.starts).size, `${w.line} ${w.from} - ${w.to}`).toBe(w.starts.length);
});

const main = (kind: Kind, line: string, from: string) =>
	of(kind, line).find((w) => w.from === from)!;

test('since 13 December the 19 and the 21 have changed their eastern branches', () => {
	const night = main('tram', 'N19', 'Pasing Bf.');
	for (const [from, to] of [
		['Pasing Bf.', 'St.-Veit-Straße'],
		['St.-Veit-Straße', 'Pasing Bf.']
	] as const) {
		const day = main('tram', '19', from);
		expect(day.to).toBe(to);
		const same = main('tram', 'N19', from);
		expect(day.halts.map((h) => h.name)).toEqual(same.halts.map((h) => h.name));
		const off = day.halts.map((h, i) => Math.hypot(h.x - same.halts[i]!.x, h.z - same.halts[i]!.z));
		expect(Math.max(...off)).toBeLessThan(160);
	}
	expect(night.line).toBe('N19');
	for (const [from, to] of [
		['Westfriedhof', 'Berg am Laim Bf.'],
		['Berg am Laim Bf.', 'Westfriedhof']
	] as const) {
		const day = main('tram', '21', from);
		expect(day.to).toBe(to);
		const names = day.halts.map((h) => h.name);
		expect(names).toContain('Grillparzerstraße');
		expect(names).toContain('Flurstraße');
		expect(names).toContain('Hauptbahnhof Nord');
		expect(names).not.toContain('Ostbahnhof');
	}
	expect(of('tram', '19').some((w) => `${w.from}${w.to}`.includes('Berg am Laim'))).toBe(false);
	expect(of('tram', '21').some((w) => `${w.from}${w.to}`.includes('Veit'))).toBe(false);
	for (const line of ['19', '21'])
		for (const w of of('tram', line)) if (total(w.hourly) > 50) expect(headway(w, 11)).toBe(600);
});

test('the 25 runs every 5 minutes only before 9 and after 13', () => {
	const inHour = (h: number) =>
		total(
			of('tram', '25')
				.filter((w) => w.from.startsWith('Max'))
				.map((w) => w.hourly[h]!)
		);
	expect([8, 10, 12, 14].map(inHour)).toEqual([12, 6, 6, 12]);
	const far = of('tram', '25').filter((w) => w.to.startsWith('Grünwald'));
	expect(headway(far[0]!, 11)).toBe(600);
});

test('ends the city used to get wrong', () => {
	const ends = (kind: Kind, line: string) =>
		[of(kind, line)[0]!.from, of(kind, line)[0]!.to].sort();
	expect(ends('tram', '17')).toEqual(['Amalienburgstraße', 'St. Emmeram']);
	expect(ends('tram', '18')).toEqual(['Gondrellplatz', 'Schwanseestraße']);
	expect(ends('tram', '27')).toEqual(['Petuelring', 'Sendlinger Tor']);
	expect(ends('u', 'U4')).toEqual(['Arabellapark', 'Theresienwiese']);
	expect(of('s', 'S7').every((w) => inside(w).length === 1)).toBe(true);
	expect(JSON.stringify(ways)).not.toContain('Alemannenstr');
});

test('a way passes its stops one after the other, inside the box without a gap', () => {
	const wrong: string[] = [];
	for (const w of ways.filter((v) => v.way.length)) {
		const title = `${w.kind} ${w.line} ${w.from} - ${w.to}`;
		let last = -1;
		for (const h of w.halts) {
			if (h.inside && h.along < 0) wrong.push(`${title}: not at ${h.name}`);
			if (h.along < 0) continue;
			if (h.along < last) wrong.push(`${title}: back to ${h.name}`);
			last = h.along;
			if (h.inside !== within(h.x, h.z)) wrong.push(`${title}: ${h.name} on the wrong side`);
		}
	}
	expect(wrong).toEqual([]);
	for (const kind of ['tram', 'u'] as const)
		expect(ways.filter((w) => w.kind === kind && !w.way.length)).toEqual([]);
});
const within = (x: number, z: number) =>
	x >= WORLD.minX && x <= WORLD.maxX && z >= WORLD.minZ && z <= WORLD.maxZ;

test('departures are minutes of the day in order, and the way takes a sensible time', () => {
	for (const w of ways) {
		const title = `${w.line} ${w.from} - ${w.to}`;
		expect(w.starts.length, title).toBe(total(w.hourly));
		expect(
			w.starts.every((m, i) => m >= (w.starts[i - 1] ?? 0) && m < 1440),
			title
		).toBe(true);
		const calls = inside(w);
		expect(calls[0]!.after, title).toBe(0);
		const [metres, seconds] = [calls.at(-1)!.along - calls[0]!.along, calls.at(-1)!.after];
		if (metres > 1500 && w.kind !== 's') expect(metres / seconds, title).toBeWithin(2, 20);
	}
});

test('the file is small', () => {
	const file = new URL('../assets/lines.bin', import.meta.url);
	// Two kilobytes for a square kilometre of city.
	const area = ((WORLD.maxX - WORLD.minX) * (WORLD.maxZ - WORLD.minZ)) / 1e6;
	expect(statSync(file).size).toBeLessThan(2.1 * 1024 * area);
});
