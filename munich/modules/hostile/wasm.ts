// Writes small .wasm files byte by byte, so that the gates can send modules through the door that no
// honest compiler would make.
const leb = (v: number): number[] => {
	const out: number[] = [];
	let left = v;
	do {
		out.push((left % 128) + (left >= 128 ? 128 : 0));
		left = Math.floor(left / 128);
	} while (left);
	return out;
};
const text = (s: string) => [...leb(s.length), ...new TextEncoder().encode(s)];
const list = (items: number[][]) => [...leb(items.length), ...items.flat()];
const section = (id: number, body: number[]) => [id, ...leb(body.length), ...body];

/** A signed number in code. */
export const int = (v: number): number[] => {
	const out: number[] = [0x41];
	let left = v | 0;
	while (true) {
		const low = left & 127;
		left >>= 7;
		if ((left === 0 && !(low & 64)) || (left === -1 && low & 64)) return [...out, low];
		out.push(low | 128);
	}
};
export const f64 = (v: number): number[] => [0x44, ...new Uint8Array(Float64Array.of(v).buffer)];

export const OUT = 65536;
/** Leaves these numbers as an answer and says how many. */
export const answer = (numbers: readonly number[]): number[] => [
	...numbers.flatMap((v, i) => [...int(OUT + i * 8), ...f64(v), 0x39, 3, 0]),
	...int(numbers.length)
];
/** loop br 0 end */
export const FOREVER = [0x03, 0x40, 0x0c, 0, 0x0b];
/** Takes a hundred pages again and again. */
export const HUNGRY = [0x03, 0x40, ...int(100), 0x40, 0, 0x1a, 0x0c, 0, 0x0b];

/** Counts down from `n` in its own memory: work that nothing inside a .wasm can cut short. */
export const burn = (n: number): number[] => [
	...[...int(0), ...int(n), 0x36, 2, 0, 0x03, 0x40, ...int(0)],
	...[...int(0), 0x28, 2, 0, ...int(1), 0x6b, 0x36, 2, 0],
	...[...int(0), 0x28, 2, 0, 0x0d, 0, 0x0b]
];

export type Hostile = {
	imports?: [from: string, name: string][];
	pages?: [least: number, most?: number];
	flags?: number;
	start?: number[];
	step?: number[];
	abi?: number;
	/** Where it says its messages lie. */
	out?: number;
	/** Raw entries of the parts that hold something besides its memory. */
	types?: number[][];
	tables?: number[][];
	tags?: number[][];
	leaves?: string;
};

const I32 = 0x7f;
/** So many places for functions, all of them there from the start; `most` as its own limit. */
export const places = (least: number, most?: number): number[] => [
	...[0x70, most === undefined ? 0 : 1, ...leb(least)],
	...(most === undefined ? [] : leb(most))
];
/** A module with all it needs to give, and whatever `start` and `step` do. */
export function wasm(h: Hostile): Uint8Array<ArrayBuffer> {
	const { imports = [], pages = [4, 64], start = int(0), step = int(0), abi = 1 } = h;
	const { types = [], tables = [], tags = [] } = h;
	const gives: [string, number[], number][] = [
		['city_abi', int(abi), 0],
		['city_in', int(8), 1],
		['city_out', int(h.out ?? OUT), 0],
		['city_start', start, 1],
		['city_step', step, 1]
	];
	const kept = gives.filter(([name]) => name !== h.leaves);
	const [least, most] = pages;
	const flags = h.flags ?? (most === undefined ? 0 : 1);
	const body = (code: number[]) => {
		const whole = [0, ...code, 0x0b];
		return [...leb(whole.length), ...whole];
	};
	return Uint8Array.from([
		...[0, 0x61, 0x73, 0x6d, 1, 0, 0, 0],
		...section(1, list([[0x60, 0, 1, I32], [0x60, 1, I32, 1, I32], ...types])),
		...(imports.length
			? section(2, list(imports.map(([m, n]) => [...text(m), ...text(n), 0, 0])))
			: []),
		...section(3, list(kept.map(([, , type]) => [type]))),
		...(tables.length ? section(4, list(tables)) : []),
		...section(5, [1, flags, ...leb(least), ...(most === undefined ? [] : leb(most))]),
		...(tags.length ? section(13, list(tags)) : []),
		...section(
			7,
			list([
				[...text('memory'), 2, 0],
				...kept.map(([name], i) => [...text(name), 0, ...leb(imports.length + i)])
			])
		),
		...section(10, list(kept.map(([, code]) => body(code))))
	]);
}
