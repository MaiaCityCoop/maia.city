// Evens out a quantity over the water's cells: heights between a stream's middle and its banks,
// and the pressure that drives the flow. Both are the same question, what lies between known
// values, answered from coarse cells down to fine ones, so that five kilometres of river settle.
import type { Cells } from './cells';

/** Links between cells: from, to, and how easily things pass. */
type Net = { count: number; a: Int32Array; b: Int32Array; pass: Float32Array };

export type Asked = {
	/** How easily the quantity passes from a cell to its neighbour east (0) or south (1). */
	pass: (i: number, j: number, way: 0 | 1) => number;
	/** 1 where the value is known. */
	known: Uint8Array;
	value: Float32Array;
};

function netOf(cells: Cells, pass: Asked['pass']): Net {
	const [a, b, w]: [number[], number[], number[]] = [[], [], []];
	const [east, , south] = cells.next;
	for (let i = 0; i < cells.count; i++)
		for (const [way, next] of [east!, south!].entries()) {
			const j = next[i]!;
			if (j < 0) continue;
			const p = pass(i, j, way as 0 | 1);
			if (p <= 0) continue;
			a.push(i);
			b.push(j);
			w.push(p);
		}
	return {
		count: cells.count,
		a: Int32Array.from(a),
		b: Int32Array.from(b),
		pass: Float32Array.from(w)
	};
}

/** Gauss-Seidel with a push: each cell moves past the mean of its neighbours. */
function settle(net: Net, known: Uint8Array, value: Float32Array, rounds: number, push: number) {
	const { count, a, b, pass } = net;
	const from = new Int32Array(count + 1);
	for (let k = 0; k < a.length; k++) {
		from[a[k]! + 1]!++;
		from[b[k]! + 1]!++;
	}
	for (let i = 0; i < count; i++) from[i + 1]! += from[i]!;
	const at = from.slice();
	const to = new Int32Array(a.length * 2);
	const by = new Float32Array(a.length * 2);
	const sum = new Float32Array(count);
	const link = (i: number, j: number, p: number) => {
		const k = at[i]!++;
		to[k] = j;
		by[k] = p;
		sum[i]! += p;
	};
	for (let k = 0; k < a.length; k++) {
		link(a[k]!, b[k]!, pass[k]!);
		link(b[k]!, a[k]!, pass[k]!);
	}
	for (let round = 0; round < rounds; round++)
		for (let i = 0; i < count; i++) {
			if (known[i] || !sum[i]) continue;
			let mean = 0;
			for (let k = from[i]!; k < from[i + 1]!; k++) mean += by[k]! * value[to[k]!]!;
			value[i]! += push * (mean / sum[i]! - value[i]!);
		}
}

type Grid = { col: ArrayLike<number>; row: ArrayLike<number> };

/** The same net seen from twice as far: up to four cells become one, but never two that nothing
 * passes between, or a weir would leak. */
function coarser(cells: Grid, net: Net) {
	const block = (i: number) => (cells.row[i]! >> 1) * 65536 + (cells.col[i]! >> 1);
	const head = Int32Array.from({ length: net.count }, (_, i) => i);
	const find = (i: number) => {
		while (head[i] !== i) i = head[i] = head[head[i]!]!;
		return i;
	};
	for (let k = 0; k < net.a.length; k++)
		if (block(net.a[k]!) === block(net.b[k]!)) head[find(net.a[k]!)] = find(net.b[k]!);
	const names = new Int32Array(net.count).fill(-1);
	const [col, row]: [number[], number[]] = [[], []];
	const group = Int32Array.from({ length: net.count }, (_, i) => {
		const top = find(i);
		if (names[top]! < 0) {
			names[top] = col.length;
			col.push(cells.col[i]! >> 1);
			row.push(cells.row[i]! >> 1);
		}
		return names[top]!;
	});
	const links = new Map<number, number>();
	const count = col.length;
	for (let k = 0; k < net.a.length; k++) {
		const [p, q] = [group[net.a[k]!]!, group[net.b[k]!]!];
		if (p === q) continue;
		const key = Math.min(p, q) * count + Math.max(p, q);
		// Twice the way halves what gets through.
		links.set(key, (links.get(key) ?? 0) + net.pass[k]! / 2);
	}
	const keys = [...links.keys()];
	return {
		group,
		cells: { col, row },
		net: {
			count,
			a: Int32Array.from(keys, (k) => Math.floor(k / count)),
			b: Int32Array.from(keys, (k) => k % count),
			pass: Float32Array.from(links.values())
		}
	};
}

const LEVELS = 5;

export function solve(cells: Cells, { pass, known, value }: Asked, rounds = 160): void {
	const steps = [{ net: netOf(cells, pass), known, value, group: new Int32Array(0) }];
	let grid: Grid = cells;
	for (let l = 1; l < LEVELS; l++) {
		const fine = steps[l - 1]!;
		const { group, cells: wider, net } = coarser(grid, fine.net);
		grid = wider;
		const sums = new Float32Array(net.count);
		const votes = new Uint16Array(net.count);
		const all = new Float32Array(net.count);
		const size = new Uint16Array(net.count);
		group.forEach((g, i) => {
			all[g]! += fine.value[i]!;
			size[g]!++;
			if (!fine.known[i]) return;
			sums[g]! += fine.value[i]!;
			votes[g]!++;
		});
		steps.push({
			net,
			group,
			known: Uint8Array.from(votes, (v) => (v ? 1 : 0)),
			value: Float32Array.from(sums, (s, g) => (votes[g] ? s / votes[g]! : all[g]! / size[g]!))
		});
	}
	for (let l = LEVELS - 1; l >= 0; l--) {
		const here = steps[l]!;
		settle(here.net, here.known, here.value, l ? rounds * 3 : rounds, 1.9);
		if (!l) break;
		const fine = steps[l - 1]!;
		here.group.forEach((g, i) => {
			if (!fine.known[i]) fine.value[i] = here.value[g]!;
		});
	}
}
