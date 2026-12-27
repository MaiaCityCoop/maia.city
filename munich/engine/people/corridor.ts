// The room a walk has: its middle line in one-metre steps, and how far it is open to either side
// until a wall, a kerb or somebody else's way.
import type { Pt } from '../../city/geo';
import type { Chain, Place } from './chains';
import type { Floor } from './floor';
import type { Signal } from './signals';

/** `left` and `right` are metres of room at each step; `gates` are crossings that obey a light. */
export type Gate = { from: number; to: number; signal: Signal };
export type Corridor = {
	place: Place;
	name: string;
	x: number[];
	z: number[];
	nx: number[];
	nz: number[];
	left: number[];
	right: number[];
	gates: Gate[];
	/** How many times the usual number of people walk here. */
	busy: number;
};

/** People keep this far from a wall or a kerb. */
const MARGIN = 0.5;
const REACH: Record<Place, number> = { shop: 11, old: 6, walk: 2.6, park: 2, yard: 1.4 };
/** A road narrower than this is crossed without a light. */
const NARROW = 9.5;
const WIDEST = 30;

/** Evenly spaced points on a line whose corners are rounded off. */
export function resample(line: readonly Pt[], step: number, round = 2): Pt[] {
	let soft = line as Pt[];
	for (let pass = 0; pass < round; pass++) {
		const next: Pt[] = [soft[0]!];
		for (let i = 1; i < soft.length; i++) {
			const [a, b] = [soft[i - 1]!, soft[i]!];
			next.push(
				[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25],
				[a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]
			);
		}
		next.push(soft[soft.length - 1]!);
		soft = next;
	}
	const out: Pt[] = [soft[0]!];
	let left = step;
	for (let i = 1; i < soft.length; i++) {
		const [a, b] = [soft[i - 1]!, soft[i]!];
		const size = Math.hypot(b[0] - a[0], b[1] - a[1]);
		let d = left;
		for (; d <= size; d += step)
			out.push([a[0] + ((b[0] - a[0]) * d) / size, a[1] + ((b[1] - a[1]) * d) / size]);
		left = d - size;
	}
	return out;
}

const blur = (list: number[], reach: number) =>
	list.map((_, i) => {
		let [sum, n] = [0, 0];
		for (let k = Math.max(i - reach, 0); k <= Math.min(i + reach, list.length - 1); k++) {
			sum += list[k]!;
			n++;
		}
		return sum / n;
	});
const least = (list: number[], reach: number) =>
	list.map((_, i) => Math.min(...list.slice(Math.max(i - reach, 0), i + reach + 1)));

function normals(line: Pt[]): { nx: number[]; nz: number[] } {
	const nx: number[] = [];
	const nz: number[] = [];
	line.forEach((_, i) => {
		const a = line[Math.max(i - 2, 0)]!;
		const b = line[Math.min(i + 2, line.length - 1)]!;
		const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
		nx.push(-(b[1] - a[1]) / size);
		nz.push((b[0] - a[0]) / size);
	});
	return { nx, nz };
}

function lightFor(signals: Signal[], x: number, z: number, dx: number, dz: number): Signal | null {
	let best: Signal | null = null;
	let near = 32;
	for (const s of signals) {
		const far = Math.hypot(s.x - x, s.z - z);
		if (far < near && Math.abs(s.dx * dx + s.dz * dz) < 0.6) [best, near] = [s, far];
	}
	return best;
}

type Run = { from: number; to: number; gates: Gate[] };

/** Cuts a line where nobody can walk and keeps the crossings that are allowed. */
function runsOf(line: Pt[], floor: Floor, signals: Signal[]): Run[] {
	const open = line.map(([x, z]) => floor.walkable(x, z) && !floor.walked(x, z));
	const road = line.map(([x, z]) => floor.driven(x, z) && !floor.walked(x, z));
	const runs: Run[] = [];
	let run: Run | null = null;
	const close = (to: number) => {
		if (run && to - run.from >= 14) runs.push({ ...run, to });
		run = null;
	};
	for (let i = 0; i < line.length; i++) {
		if (open[i]) {
			run ??= { from: i, to: i, gates: [] };
			continue;
		}
		if (!run) continue;
		let end = i;
		while (end < line.length && road[end]) end++;
		const wide = end - i;
		if (!wide || end >= line.length || !open[end] || wide > WIDEST) {
			close(i - 1);
			continue;
		}
		if (wide > NARROW) {
			const [a, b] = [line[i]!, line[end]!];
			const size = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
			const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
			const signal = lightFor(signals, ...mid, (b[0] - a[0]) / size, (b[1] - a[1]) / size);
			if (!signal) {
				close(i - 1);
				continue;
			}
			(run as Run).gates.push({ from: i - 1, to: end + 1, signal });
		}
		i = end - 1;
	}
	close(line.length - 1);
	return runs;
}

export function corridors(chain: Chain, floor: Floor, signals: Signal[]): Corridor[] {
	const line = resample(chain.line, 1);
	const reach = REACH[chain.place];
	const test = (x: number, z: number) => floor.walkable(x, z) && !floor.walked(x, z);
	const open = (x: number, z: number) => !floor.wall(x, z) && !floor.walked(x, z);
	return runsOf(line, floor, signals).map((run): Corridor => {
		const part = line.slice(run.from, run.to + 1);
		const { nx, nz } = normals(part);
		const side = (sign: 1 | -1) => {
			const raw = part.map(([x, z], i) => {
				// Over a road the walk stays as wide as its street, but on a big crossing it is narrow.
				const road = floor.driven(x, z);
				const most = road && chain.place === 'walk' ? 1.2 : reach + MARGIN;
				const d = floor.march(x, z, nx[i]! * sign, nz[i]! * sign, most, road ? open : test);
				return Math.max(d - MARGIN, 0);
			});
			const tight = least(raw, 2);
			return blur(tight, 3).map((v, i) => Math.min(v, raw[i]!));
		};
		return {
			place: chain.place,
			name: chain.name,
			busy: chain.busy ?? 1,
			x: part.map((p) => p[0]),
			z: part.map((p) => p[1]),
			nx,
			nz,
			left: side(-1),
			right: side(1),
			gates: run.gates.map((g) => ({ ...g, from: g.from - run.from, to: g.to - run.from }))
		};
	});
}
