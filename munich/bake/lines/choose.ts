// From every pattern in the timetable to the lines the city shows, with the changes of December.
import type { Pt } from '../../city/geo';
import type { Changes } from './december';
import type { Pattern } from './feed';

const same = (a: string, b: string) => a === b || a.startsWith(`${b} (`);
const most = (list: Pattern[]) =>
	list.reduce((a, b) => (b.starts.length > a.starts.length ? b : a));

/** How far along the way its nearest point to the stop lies, as a piece and a share of it. */
function cutAt(path: Pt[], x: number, z: number): { i: number; p: Pt } {
	let best = { d: Infinity, i: 0, p: path[0]! };
	for (let i = 1; i < path.length; i++) {
		const [a, b] = [path[i - 1]!, path[i]!];
		const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
		const long = dx * dx + dz * dz || 1;
		const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / long));
		const p: Pt = [a[0] + t * dx, a[1] + t * dz];
		const d = Math.hypot(p[0] - x, p[1] - z);
		if (d < best.d) best = { d, i, p };
	}
	return best;
}

/** One line up to the stop `at`, the other from there on; both leave `at` when `keep` did. */
function joined(first: Pattern, second: Pattern, at: string, keep: Pattern): Pattern {
	const [i, j] = [first, second].map((p) => p.calls.findIndex((c) => c.name === at));
	const { x, z } = first.calls[i!]!;
	const [a, b] = [cutAt(first.path, x, z), cutAt(second.path, x, z)];
	const calls = [...first.calls.slice(0, i), ...second.calls.slice(j)];
	const after = [
		...first.after.slice(0, i),
		...second.after.slice(j).map((s) => s - second.after[j!]! + first.after[i!]!)
	];
	const zero = after[calls.findIndex((c) => c.inside)]!;
	const own = keep.after[keep.calls.findIndex((c) => c.name === at)]!;
	const shift = Math.round((own - (first.after[i!]! - zero)) / 60);
	return {
		...keep,
		calls,
		sign: second.sign,
		path: [...first.path.slice(0, a.i), a.p, ...second.path.slice(b.i)],
		after: after.map((s) => s - zero),
		starts: keep.starts.map((m) => (m + shift + 1440) % 1440).sort((p, q) => p - q)
	};
}

function swap(all: Pattern[], { kind, lines, at, branches }: Changes['swapped'][number]) {
	const own = (k: number) => all.filter((p) => p.kind === kind && p.line === lines[k]);
	const ends = (p: Pattern) => [p.calls[0]!.name, p.calls.at(-1)!.name] as const;
	return all.map((p): Pattern => {
		const k = p.kind === kind ? lines.indexOf(p.line) : -1;
		if (k < 0) return p;
		const branch = ends(p).indexOf(branches[k]!);
		if (branch < 0) return p;
		if (!p.calls.some((c) => c.name === at)) return { ...p, line: lines[1 - k]! };
		const other = most(own(1 - k).filter((o) => ends(o)[branch] === branches[1 - k]));
		return branch ? joined(p, other, at, p) : joined(other, p, at, p);
	});
}

export function changed(all: Pattern[], { swapped, thinned, renamed }: Changes): Pattern[] {
	let out = all;
	for (const s of swapped) out = swap(out, s);
	for (const { kind, line, ends, hours } of thinned)
		out = out.map((p) => {
			const [from, to] = [p.calls[0]!.name, p.calls.at(-1)!.name];
			const it =
				(same(from, ends[0]) && same(to, ends[1])) || (same(from, ends[1]) && same(to, ends[0]));
			if (p.kind !== kind || p.line !== line || !it) return p;
			return { ...p, starts: p.starts.filter((m) => !hours.includes(Math.floor(m / 60))) };
		});
	const names = new Map(renamed);
	const name = (n: string) => names.get(n) ?? n;
	return out.map((p) => ({
		...p,
		sign: name(p.sign),
		calls: p.calls.map((c) => ({ ...c, name: name(c.name) }))
	}));
}

/** Files without a direction: one way is from west to east inside the box, the other back. */
function side(p: Pattern): string {
	if (p.direction) return p.direction;
	const inside = p.calls.filter((c) => c.inside);
	const list = inside.length > 1 ? inside : p.calls;
	return list.at(-1)!.x > list[0]!.x ? 'east' : 'west';
}

export const hourly = (starts: number[]): number[] => {
	const out = new Array<number>(24).fill(0);
	for (const m of starts) out[Math.floor(m / 60)]!++;
	return out;
};
const often = (p: Pattern) => p.starts.length >= 10 || Math.max(...hourly(p.starts)) >= 2;
const inside = (p: Pattern) =>
	p.calls
		.filter((c) => c.inside)
		.map((c) => c.name)
		.join('|');

/**
 * The commonest pattern of every line and direction, and those that run twice in an hour or ten
 * times a day. Rare ones that make the same calls inside the box count as the commonest of these,
 * so every departure in the city is there; single runs that begin or end on the way are left out.
 */
export function chosen(all: Pattern[]): { kept: Pattern[]; left: Pattern[] } {
	const groups = new Map<string, Pattern[]>();
	for (const p of all) {
		if (!p.starts.length) continue;
		const key = `${p.kind}|${p.line}|${side(p)}`;
		groups.set(key, [...(groups.get(key) ?? []), p]);
	}
	const kept: Pattern[] = [];
	const left: Pattern[] = [];
	for (const group of groups.values()) {
		const list = [...group].sort((a, b) => b.starts.length - a.starts.length);
		const main = list.filter((p, i) => !i || often(p)).map((p) => ({ ...p }));
		for (const p of list.filter((q, i) => i && !often(q))) {
			const twin = main.find((m) => inside(m) === inside(p));
			if (twin) twin.starts = [...twin.starts, ...p.starts].sort((a, b) => a - b);
			else left.push(p);
		}
		kept.push(...main);
	}
	return { kept, left };
}
