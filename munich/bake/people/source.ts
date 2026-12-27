// The body as it lies in the source: points in decimetres, face to +z, arms spread halfway, with
// the bones that hold each point folded down to those of the city.
import { BONES, type Bone } from '../../engine/people/motion/bones';
import { openWheel } from './wheel';

/** Points of the skin; those behind them are helpers: eyes, lashes, hair, joints. */
export const BODY = 13380;
export const POINTS = 19158;

export type Part = Bone | 'neck';
/** Per point the share of every part of the body, in the order of PARTS_OF. */
export const PARTS: readonly Part[] = [...BONES.slice(0, 15), 'neck'];

export type Source = {
	points: Float64Array;
	quads: number[][];
	/** Groups of helpers and joints: first and last point. */
	group: (name: string) => [number, number];
	/** Per point the one it is in a mirror; itself on the middle line. */
	mirror: Uint16Array;
	/** Points times PARTS. */
	held: Float32Array;
	/** The bones of the source itself, for single fingers. */
	bone: (name: string) => Map<number, number>;
	/** A shape file as the way every point goes. */
	target: (path: string) => Float64Array;
};

/** Left in the source is left in the city too: it looks the other way there, and both turn. */
function partOf(name: string): Part {
	const side = name.endsWith('.L') ? 'L' : 'R';
	const on = (list: string) => new RegExp(`^(${list})`).test(name);
	if (on('upperarm')) return `upper${side}`;
	if (on('lowerarm')) return `fore${side}`;
	if (on('wrist|metacarpal|finger')) return `hand${side}`;
	if (on('upperleg')) return `thigh${side}`;
	if (on('lowerleg')) return `shin${side}`;
	if (on('foot|toe')) return `foot${side}`;
	if (on('root|pelvis|spine05|spine04')) return 'hips';
	if (on('spine|clavicle|shoulder|breast')) return 'chest';
	return on('neck') ? 'neck' : 'head';
}

function mesh(text: string): Pick<Source, 'points' | 'quads'> {
	const points = new Float64Array(POINTS * 3);
	const quads: number[][] = [];
	let [at, group] = [0, ''];
	for (const line of text.split('\n')) {
		const words = line.trim().split(/\s+/);
		if (words[0] === 'v') for (let k = 1; k < 4; k++) points[at++] = Number(words[k]);
		else if (words[0] === 'g') group = words[1]!;
		else if (words[0] === 'f' && (group === 'body' || /^helper-[lr]-eye$/.test(group)))
			quads.push(words.slice(1).map((w) => Number.parseInt(w, 10) - 1));
	}
	if (at !== points.length) throw new Error(`the body has ${at / 3} points`);
	return { points, quads };
}

function parsed(text: string): Float64Array {
	const out = new Float64Array(POINTS * 3);
	for (const line of text.split('\n')) {
		if (!line || line[0] === '#') continue;
		const [i, x, y, z] = line.trim().split(/\s+/).map(Number);
		if (i! >= POINTS) continue;
		out[i! * 3] = x!;
		out[i! * 3 + 1] = y!;
		out[i! * 3 + 2] = z!;
	}
	return out;
}

function mirrored(text: string): Uint16Array {
	const out = new Uint16Array(POINTS).map((_, i) => i);
	for (const line of text.split('\n')) {
		const [a, b] = line.trim().split(/\s+/).map(Number);
		if (Number.isInteger(a) && Number.isInteger(b)) out[a!] = b!;
	}
	return out;
}

export async function openSource(): Promise<Source> {
	const read = await openWheel();
	const groups = JSON.parse(read('mpfb2/mesh_metadata/basemesh_vertex_groups.json')) as Record<
		string,
		[number, number][]
	>;
	const { weights } = JSON.parse(read('mpfb2/rigs/standard/weights.default.json')) as {
		weights: Record<string, [number, number][]>;
	};
	const held = new Float32Array(POINTS * PARTS.length);
	for (const [name, list] of Object.entries(weights)) {
		const part = PARTS.indexOf(partOf(name));
		for (const [i, share] of list) if (i < POINTS) held[i * PARTS.length + part]! += share;
	}
	for (let i = 0; i < POINTS; i++) {
		const own = held.subarray(i * PARTS.length, (i + 1) * PARTS.length);
		const sum = own.reduce((a, b) => a + b, 0);
		if (sum > 0) for (let k = 0; k < own.length; k++) own[k]! /= sum;
		else own[PARTS.indexOf('head')] = 1;
	}
	const kept = new Map<string, Float64Array>();
	return {
		...mesh(read('mpfb2/3dobjs/base.obj')),
		held,
		mirror: mirrored(read('mpfb2/mesh_metadata/hm08.mirror')),
		group: (name) => groups[name]![0]!,
		bone: (name) => new Map(weights[name]),
		target(path) {
			if (!kept.has(path)) kept.set(path, parsed(read(path)));
			return kept.get(path)!;
		}
	};
}

/** The middle of a joint, for points in any place. */
export function joint(s: Source, points: Float64Array, name: string): [number, number, number] {
	const [from, to] = s.group(`joint-${name}`);
	const sum = [0, 0, 0];
	for (let i = from; i <= to; i++) for (let k = 0; k < 3; k++) sum[k]! += points[i * 3 + k]!;
	return sum.map((v) => v / (to - from + 1)) as [number, number, number];
}

/** The ball of the right eye: its middle and its radius. */
export function ballOf(
	s: Source,
	points: Float64Array
): { at: [number, number, number]; r: number } {
	const [from, to] = s.group('helper-r-eye');
	const span = [0, 1, 2].map((k) => {
		const own = Array.from({ length: to - from + 1 }, (_, i) => points[(from + i) * 3 + k]!);
		return [Math.min(...own), Math.max(...own)] as const;
	});
	const r = (span[0]![1] - span[0]![0]) / 2;
	// The front of it bulges, so its depth is counted from behind.
	return {
		at: [(span[0]![0] + span[0]![1]) / 2, (span[1]![0] + span[1]![1]) / 2, span[2]![1] - r],
		r
	};
}
