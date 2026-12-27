// Puts the map's pieces of a stream end to end and tells for every metre of it how high the water
// stands. It never rises on the way down, and never comes over the ground beside it.
import type { Pt } from '../../city/geo';
import type { HeightAt } from '../../city/height';
import { type Course, COURSES, type Mark, PLAIN } from './profile';
import type { Stream } from './shapes';
import { natural } from './fall';

/** Metres the water stays below the ground whatever the profile says. */
const FREE = 0.45;
const STEP = 1;
/** Metres from its portal in which the Eisbach keeps the heights its wave is built on. */
const WAVE_REACH = 60;

export type Run = {
	name: string;
	line: Pt[];
	/** Metres along the line to each of its points. */
	far: number[];
	/** Height for every metre along it. */
	level: Float32Array;
	/** Where along it a weir stands, and how much the water falls there. */
	falls: { at: number; drop: number }[];
	depth: number;
	carries: number;
};

const near = (a: Pt, b: Pt, reach: number) => Math.hypot(a[0] - b[0], a[1] - b[1]) < reach;
const lengths = (line: readonly Pt[]): number[] => {
	let sum = 0;
	return line.map((p, i) => {
		const before = line[i - 1];
		if (before) sum += Math.hypot(p[0] - before[0], p[1] - before[1]);
		return sum;
	});
};

/** The pieces of one stream in the order the water takes them; a pipe between two is bridged. */
export function joined(pieces: Pt[][], gap = 90): Pt[][] {
	const rest = [...pieces];
	const out: Pt[][] = [];
	while (rest.length) {
		// A piece no other one runs into is where the stream begins.
		const from = rest.findIndex((a) => !rest.some((b) => b !== a && near(b.at(-1)!, a[0]!, gap)));
		const line = [...rest.splice(Math.max(from, 0), 1)[0]!];
		for (;;) {
			const end = line.at(-1)!;
			let next = -1;
			let best = gap;
			rest.forEach((b, i) => {
				const off = Math.hypot(b[0]![0] - end[0], b[0]![1] - end[1]);
				if (off < best) [best, next] = [off, i];
			});
			if (next < 0) break;
			line.push(...rest.splice(next, 1)[0]!.slice(best < 0.5 ? 1 : 0));
		}
		out.push(line);
	}
	return out;
}

/** The point `s` metres along a line. */
export function pointAt(line: readonly Pt[], far: readonly number[], s: number): Pt {
	let i = 1;
	while (i < far.length - 1 && far[i]! < s) i++;
	const [a, b] = [line[i - 1]!, line[i]!];
	const t = Math.min(Math.max((s - far[i - 1]!) / (far[i]! - far[i - 1]! || 1), 0), 1);
	return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

/** Metres along the line to the point of it nearest to p, and how far off that is. */
export function project(line: readonly Pt[], far: readonly number[], p: Pt): [number, number] {
	let best: [number, number] = [0, Infinity];
	for (let i = 1; i < line.length; i++) {
		const [a, b] = [line[i - 1]!, line[i]!];
		const long = far[i]! - far[i - 1]! || 1e-6;
		const t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / long ** 2;
		const u = Math.min(Math.max(t, 0), 1);
		const off = Math.hypot(a[0] + (b[0] - a[0]) * u - p[0], a[1] + (b[1] - a[1]) * u - p[1]);
		if (off < best[1]) best = [far[i - 1]! + long * u, off];
	}
	return best;
}

/** Metres along the line where it crosses one of the weirs, nearest to where a mark says so. */
function crossing(line: readonly Pt[], far: readonly number[], weirs: readonly Pt[][], s: number) {
	let best = Infinity;
	for (const weir of weirs)
		for (let k = 1; k < weir.length; k++)
			for (let i = 1; i < line.length; i++) {
				const t = meets(line[i - 1]!, line[i]!, weir[k - 1]!, weir[k]!);
				if (t === null) continue;
				const at = far[i - 1]! + t * (far[i]! - far[i - 1]!);
				if (Math.abs(at - s) < Math.abs(best - s)) best = at;
			}
	return Math.abs(best - s) < 30 ? best : s;
}

/** How far along a-b it meets c-d, 0..1, or null. */
export function meets(a: Pt, b: Pt, c: Pt, d: Pt): number | null {
	const [rx, rz, sx, sz] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
	const cross = rx * sz - rz * sx;
	if (Math.abs(cross) < 1e-9) return null;
	const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / cross;
	const u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / cross;
	return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

/** The profile's height at every metre: straight between its marks, a step at each weir. */
function wished(marks: readonly Mark[], line: Pt[], far: number[], weirs: readonly Pt[][]) {
	const falls: Run['falls'] = [];
	const known = marks
		.map(([x, z, up, down]) => {
			const [s, off] = project(line, far, [x, z]);
			const at = down === undefined ? s : crossing(line, far, weirs, s);
			if (down !== undefined && off < 60) falls.push({ at, drop: up - down });
			return { at, off, up, down: down ?? up };
		})
		.filter((m) => m.off < 60)
		.sort((a, b) => a.at - b.at);
	const level = Float32Array.from({ length: Math.ceil(far.at(-1)!) + 1 }, (_, i) => {
		const s = i * STEP;
		const k = known.findIndex((m) => m.at > s);
		if (k === 0) return known[0]!.up;
		const a = known[(k < 0 ? known.length : k) - 1];
		if (!a) return 0;
		const b = k < 0 ? undefined : known[k];
		if (!b) return a.down - (s - a.at) * 0.002;
		return a.down + ((b.up - a.down) * (s - a.at)) / (b.at - a.at || 1);
	});
	return { level, falls };
}

export function runsOf(
	streams: readonly Stream[],
	weirs: readonly Pt[][],
	height: HeightAt,
	/** Leaves the land out of it: the heights the brooks would like to have (see valley.ts). */
	wishes = false
): Run[] {
	const names = [...new Set(streams.map((s) => s.name).filter(Boolean))];
	const runs = names.flatMap((name) => {
		const course: Course | undefined = COURSES[name];
		const pieces = streams.filter((s) => s.name === name).map((s) => s.line);
		return joined(pieces).map((line): Run => {
			const far = lengths(line);
			const wish = course
				? wished(course.marks, line, far, weirs)
				: { level: new Float32Array(Math.ceil(far.at(-1)!) + 1), falls: [] };
			const ground = wish.level.map((_, i) => height(...pointAt(line, far, i * STEP)));
			// Brooks in the park lie as evenly as their land lets them; the Isar follows its marks.
			const free = name.includes('Isar') ? null : natural(ground, wish.falls);
			let lowest = Infinity;
			wish.level.forEach((v, i) => {
				const [x, z] = pointAt(line, far, i * STEP);
				const own = WAVE_REACH > i && name === 'Eisbach' ? v : (free?.[i] ?? v);
				lowest = Math.min(lowest, own, wishes ? Infinity : height(x, z) - FREE);
				wish.level[i] = lowest;
			});
			const { depth, carries } = course ?? PLAIN;
			return { name, line, far, level: wish.level, falls: wish.falls, depth, carries };
		});
	});
	for (let round = 0; round < 3; round++) for (const run of runs) meet(run, runs);
	return runs;
}

/** Metres within which a stream's end belongs to the stream beside it. */
const JOINS = 20;

/** A brook leaves its river no higher than the river stands, and does not end below the next. */
function meet(run: Run, runs: readonly Run[]): void {
	const beside = (p: Pt): number | null => {
		let best: number | null = null;
		let reach = JOINS;
		for (const other of runs) {
			if (other === run) continue;
			const [s, off] = project(other.line, other.far, p);
			if (off >= reach) continue;
			reach = off;
			best = other.level[Math.min(Math.round(s), other.level.length - 1)]!;
		}
		return best;
	};
	const from = beside(run.line[0]!);
	const to = beside(run.line.at(-1)!);
	const { level } = run;
	// Its end counts for more: what it meets there is the larger water nearly everywhere.
	for (let i = 0; i < level.length; i++) {
		if (from !== null) level[i] = Math.min(level[i]!, from);
		if (to !== null) level[i] = Math.max(level[i]!, to);
	}
}
