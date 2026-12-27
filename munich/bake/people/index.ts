// Bakes the measured body into assets/people.bin: heads, hands, arms, legs and feet as skin, the
// rest of the body only as a hull for cutting cloth. The same bytes every time.
//
//   bun munich/bake/people/index.ts
//
// The source is fetched once into munich/.cache/people (wheel.ts); README.md, Data, says whose it is.
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { type Arrays, pack } from '../../city/pack';
import {
	BODY_MODES,
	FACE_MODES,
	FIELDS,
	GRADES,
	type Grade,
	KINDS,
	type Kind,
	type SkinName,
	SKINS
} from '../../engine/people/measured/contract';
import type { Meta } from '../../engine/people/measured/file';
import { bareAt, headFields, HEM_CHILD, limbFields, quadsOf, rim } from './cut';
import { FOLD_GRID, foldBytes } from './folds';
import { hull, type HullName, HULLS } from './forms';
import { BODIES, FACES, macro, type Mix, WHO } from './recipes';
import { normals, openness, triangles } from './shade';
import { ballOf, openSource, PARTS, POINTS, type Source } from './source';
import { EYE } from '../../engine/people/models/grow/face';
import { DEEP, type Frame, stand } from './stand';
import { thinned } from './thin';
import { WHEEL } from './wheel';
import { yoke, YOKE } from './yoke';

const OUT = new URL('../../assets/people.bin', import.meta.url).pathname;
/** Points lie on a grid of a sixteenth of a millimetre. */
const UNIT = 16000;
/** Triangles of half a head, of an arm with its hand, of a leg with its foot, at every grade. */
export const COUNTS: Record<SkinName, readonly number[]> = {
	head: [1560, 370, 92],
	arm: [860, 180, 34],
	leg: [900, 200, 36]
};

const mixed = (s: Source, from: Float64Array, mix: Mix): Float64Array => {
	const out = from.slice();
	for (const [path, much] of mix) {
		const d = s.target(path);
		for (let k = 0; k < out.length; k++) out[k]! += d[k]! * much;
	}
	return out;
};
type Stood = { raw: Float64Array; out: Float64Array; frame: Frame };

function everybody(s: Source): Record<Kind, Stood> {
	return Object.fromEntries(
		KINDS.map((kind) => {
			const raw = mixed(s, s.points, macro(kind));
			return [kind, { raw, ...stand(s, raw, WHO[kind].sex) }];
		})
	) as Record<Kind, Stood>;
}

/** The way every point goes in a mode of the body, the mean of man and woman. */
function bodyWay(s: Source, all: Record<Kind, Stood>, mode: (typeof BODY_MODES)[number]) {
	const { turn, mix } = BODIES[mode];
	const way = new Float64Array(POINTS * 3);
	for (const kind of ['man', 'woman'] as const) {
		const { raw, out, frame } = all[kind];
		const shaped = (much: number) => {
			if (!turn)
				return stand(s, mixed(s, raw, mix!), mode === 'shoulders' ? WHO[kind].sex : frame).out;
			return stand(s, mixed(s, s.points, macro(kind, turn(much))), WHO[kind].sex).out;
		};
		const more = shaped(1);
		const less = turn && !mode.startsWith('origin') ? shaped(-1) : null;
		for (let k = 0; k < way.length; k++)
			way[k]! += less ? (more[k]! - less[k]!) / 4 : (more[k]! - out[k]!) / 2;
	}
	return way;
}

function faceWay(s: Source, all: Record<Kind, Stood>, mix: Mix): Float64Array {
	const way = new Float64Array(POINTS * 3);
	for (const kind of ['man', 'woman'] as const) {
		const { raw, out, frame } = all[kind];
		const moved = stand(s, mixed(s, raw, mix), frame).out;
		for (let k = 0; k < way.length; k++) way[k]! += (moved[k]! - out[k]!) / 2;
	}
	return way;
}

/** The two bones that hold a point most, and the share of the second. */
function holdOf(s: Source, i: number, up: number): [number, number, number] {
	const own = PARTS.slice(0, 15).map((_, k) => s.held[i * PARTS.length + k]!);
	const neck = s.held[i * PARTS.length + 15]!;
	own[1]! += neck * (1 - up);
	own[2]! += neck * up;
	const [a, b] = own.map((v, k) => [v, k] as const).sort((x, y) => y[0] - x[0] || x[1] - y[1]);
	return [a![1], b![1], b![0] / (a![0] + b![0] || 1)];
}

/** Metres a mode moves a point the most: its bytes count in 127ths of that. */
const reachOf = (way: Float64Array, ids: readonly number[]) =>
	Math.max(1e-6, ...ids.flatMap((i) => [0, 1, 2].map((k) => Math.abs(way[i * 3 + k]!))));

function skin(
	s: Source,
	name: SkinName,
	all: Record<Kind, Stood>,
	ways: Map<string, Float64Array>
) {
	const mean = all.man.out;
	const near = triangles(s.quads);
	const ask = [...new Set(quadsOf(s, mean, name).flat())];
	const shade = openness(mean, near, ask);
	// What sees no light is the inside of the mouth or the hole behind an eye.
	const quads = quadsOf(s, mean, name).filter(
		(q) => name !== 'head' || q.some((i) => shade.get(i)! > 0.045)
	);
	const tris = triangles(quads);
	const about = {
		points: mean,
		normals: normals(mean, triangles(s.quads)),
		triangles: tris,
		shade
	};
	const fields = name === 'head' ? headFields(s, about) : limbFields(s, name, about);
	const eye = ballOf(s, mean).at;
	const edge = rim(tris);
	const shapes = (['man', 'woman', 'man-old', 'boy-6'] as const).map((kind) => all[kind].out);
	const [closest, fine, coarse] = COUNTS[name];
	const nets = thinned(
		{
			...{ shapes, triangles: tris },
			loop: (i) =>
				name !== 'head' ? 0 : fields.lash(i) ? 2 : s.mirror[i] === i ? 1 : edge.has(i) ? 3 : 0,
			matters(i) {
				// Finger tips stay round; the forearm needs few.
				if (name === 'arm') return fields.tip(i) > 0 ? 9 : mean[i * 3 + 1]! < 0.87 ? 4 : 1;
				if (name !== 'head') return 1;
				const eyes = Math.hypot(...eye.map((c, k) => mean[i * 3 + k]! - c)) < 0.024 ? 9 : 1;
				return eyes * (1 + 5 * fields.lip(i)) * (fields.scalp(i) > 0.62 ? 0.12 : 1);
			}
		},
		[closest!, fine!]
	);
	// From ten metres on eyes and lips are only paint, and what counts is the outline of a head.
	nets.push(
		...thinned(
			{
				...{ shapes, triangles: nets[1]! },
				loop: (i) => (name === 'head' && s.mirror[i] === i ? 1 : 0),
				matters: (i) => (name === 'head' && fields.scalp(i) > 0.7 ? 0.3 : 1)
			},
			[coarse!]
		)
	);
	// The coarse net first, so that each grade reads only the points it needs.
	const ids = [...nets].reverse().reduce<number[]>((list, net) => {
		const known = new Set(list);
		const fresh = [...new Set(net.flat())].filter((i) => !known.has(i));
		return list.concat(fresh.sort((a, b) => a - b));
	}, []);
	return { ids, nets, fields, ways };
}

/** Children's clothes reach lower, so what they cover is drawn together to a flat lid under them. */
function kept(kind: Kind, name: SkinName, p: Float64Array, i: number): [number, number, number] {
	const [x, y, z] = [p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!];
	if (name !== 'leg' || !/boy|girl/.test(kind) || y <= HEM_CHILD) return [x, y, z];
	const k = Math.max(1 - (y - HEM_CHILD) * 6, 0.1);
	return [0.09 + (x - 0.09) * k, HEM_CHILD, z * k];
}

function skinArrays(
	s: Source,
	name: SkinName,
	all: Record<Kind, Stood>,
	ways: Map<string, Float64Array>
) {
	const { ids, nets, fields } = skin(s, name, all, ways);
	const n = ids.length;
	const at = new Map(ids.map((i, k) => [i, k]));
	const grid = (kind: Kind) => {
		const own = ids.map((i) => kept(kind, name, all[kind].out, i));
		return own.map(([x, y, z], k) =>
			[s.mirror[ids[k]!] === ids[k] ? 0 : x, y, z].map((v) => Math.round(v * UNIT))
		);
	};
	const mean = grid('man');
	const kinds = new Int16Array(KINDS.length * n * 3);
	for (const [g, kind] of KINDS.entries())
		for (const [k, p] of grid(kind).entries())
			for (let c = 0; c < 3; c++) kinds[(g * 3 + c) * n + k] = p[c]! - (g ? mean[k]![c]! : 0);
	const names = [...BODY_MODES, ...(name === 'head' ? FACE_MODES : [])];
	const modes = new Uint8Array(names.length * n * 3);
	const reach = names.map((mode, m) => {
		const way = ways.get(mode)!;
		const most = reachOf(way, ids);
		for (const [k, i] of ids.entries())
			for (let c = 0; c < 3; c++)
				modes[(m * 3 + c) * n + k] = 128 + Math.round((way[i * 3 + c]! / most) * 127);
		return Number(most.toFixed(6));
	});
	const known = new Uint8Array(FIELDS.length * n);
	for (const [f, field] of FIELDS.entries())
		for (const [k, i] of ids.entries()) known[f * n + k] = Math.round(fields[field](i) * 255);
	const [low, high] = all.man.frame.neck;
	const holds = new Uint8Array(3 * n);
	for (const [k, i] of ids.entries()) {
		const up = Math.min(
			Math.max((all.man.raw[i * 3 + 1]! - all.man.frame.low) * all.man.frame.scale, low),
			high
		);
		const [a, b, t] = holdOf(s, i, (up - low) / (high - low));
		holds.set([a, b, Math.round(t * 255)], k * 3);
	}
	const arrays: Arrays = { [`${name}-kinds`]: kinds, [`${name}-modes`]: modes };
	arrays[`${name}-fields`] = known;
	arrays[`${name}-holds`] = holds;
	for (const [g, grade] of GRADES.entries())
		arrays[`${name}-${grade}`] = Uint16Array.from(nets[g]!.flat(), (i) => at.get(i)!);
	const points = Object.fromEntries(
		GRADES.map((grade, g) => [grade, new Set(nets[g]!.flat()).size])
	) as Record<Grade, number>;
	return { arrays, meta: { points, modes: names, reach } };
}

function hulls(s: Source, all: Record<Kind, Stood>, ways: Map<string, Float64Array>) {
	const arrays: Arrays = {};
	for (const name of Object.keys(HULLS) as HullName[]) {
		const size = HULLS[name].rows * HULLS[name].round;
		const own = KINDS.map((kind) => hull(s, all[kind].out, name));
		arrays[`hull-${name}`] = Uint16Array.from(
			own.flatMap((h) => [...h]),
			(v) => Math.round(v * 1e4)
		);
		const modes = BODY_MODES.flatMap((mode) => {
			const way = ways.get(mode)!;
			const two = (['man', 'woman'] as const).map((kind) => {
				const base = own[KINDS.indexOf(kind)]!;
				const more = hull(
					s,
					all[kind].out.map((v, k) => v + way[k]!),
					name
				);
				return more.map((v, k) => v - base[k]!);
			});
			return Array.from({ length: size }, (_, k) => (two[0]![k]! + two[1]![k]!) / 2);
		});
		arrays[`hull-${name}-modes`] = Int16Array.from(modes, (v) => Math.round(v * 1e4));
	}
	return arrays;
}

export async function bake(): Promise<Uint8Array> {
	const s = await openSource();
	const all = everybody(s);
	const ways = new Map<string, Float64Array>([
		...BODY_MODES.map((mode) => [mode, bodyWay(s, all, mode)] as const),
		...FACE_MODES.map((mode) => [mode, faceWay(s, all, FACES[mode])] as const)
	]);
	const skins = SKINS.map((name) => skinArrays(s, name, all, ways));
	const eyes = Object.fromEntries(
		KINDS.map((kind) => {
			const { k, high } = all[kind].frame.head;
			// Never larger than the head's depth leaves it, or it would stand out of its lids.
			const r = ballOf(s, all[kind].out).r * Math.min(1, (high * DEEP) / k);
			return [kind, [...EYE, r].map((v) => Number(v.toFixed(5)))];
		})
	);
	const meta: Meta = {
		source: WHEEL.sha256,
		unit: UNIT,
		eyes: eyes as Meta['eyes'],
		skins: Object.fromEntries(
			SKINS.map((name, k) => [name, skins[k]!.meta])
		) as unknown as Meta['skins'],
		hulls: HULLS,
		yoke: YOKE,
		folds: FOLD_GRID
	};
	const yokes = Uint16Array.from(
		KINDS.flatMap((kind) => [...yoke(s, all[kind].out)]),
		(v) => Math.round(v * 1e4)
	);
	const arrays = Object.assign({}, ...skins.map((one) => one.arrays), hulls(s, all, ways), {
		yokes,
		folds: foldBytes()
	});
	return gzipSync(pack(arrays, meta), { level: 9 });
}
export { bareAt };

if (import.meta.main) {
	const file = await bake();
	writeFileSync(OUT, file);
	console.log(`people.bin ${(file.length / 1024).toFixed(0)} KB`);
}
