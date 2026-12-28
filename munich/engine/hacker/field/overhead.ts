// Where the overhead line hangs: rows of lattice masts every sixty metres across the whole field,
// cables from mast to mast, and over every track that is driven a wire with a cable above it.
import type { V3 } from '../kit/form';
import { made } from '../../render/queue';
import { at, frame } from '../plan';
import { RAIL, type Track } from './tracks';
import type { HeightAt } from '../../../city/height';

/** Metres between two rows; the bridge passes in the middle between two of them. */
export const APART = 62;
/** Heights over the rails of the wire the trains touch and of the cable that carries it. */
export const CONTACT = 5.15;
const CARRIER = 6.75;
export const MAST = 11.5;
/** Rows west and east of the bridge. */
const ROWS = { from: -10, to: 9 } as const;

export type Mast = { x: number; y: number; z: number; s: number; t: number };
/** A wire: its two ends and half its thickness in millimetres. */
export type Wire = readonly [a: V3, b: V3, thick: number];
export type Overhead = { masts: Mast[]; wires: Wire[]; rows: { t: number; s: number[] }[] };

const middle = (row: number) => (row + 0.5) * APART;

/** Every track as points of the bridge's frame, those in the yard without a wire left out. */
function wired(tracks: readonly Track[]) {
	return tracks
		.filter((t) => t.long > 130)
		.map((track) => ({ track, own: track.line.map((p) => frame(...p)) }));
}

/** Gaps between tracks wide enough for a mast, one about every thirty metres. */
export function mastsIn(crossing: readonly number[]): number[] {
	const sorted = [...crossing].sort((a, b) => a - b);
	if (!sorted.length) return [];
	const out = [sorted[0]! - 3.6];
	let since = out[0]!;
	for (let i = 1; i < sorted.length; i++) {
		const [a, b] = [sorted[i - 1]!, sorted[i]!];
		if (b - a < 5.2 || (a + b) / 2 - since < 21) continue;
		since = (a + b) / 2;
		out.push(since);
	}
	const last = sorted[sorted.length - 1]! + 3.6;
	if (last - since > 9) out.push(last);
	else out[out.length - 1] = last;
	return out;
}

export const overhead = (tracks: readonly Track[], land: HeightAt): Overhead =>
	made(hanging(tracks, land));

/** The same row by row, for whoever builds beside a running picture. */
export function* hanging(tracks: readonly Track[], land: HeightAt): Generator<void, Overhead> {
	const lines = wired(tracks);
	const all = tracks.map((t) => t.line.map((p) => frame(...p)));
	const [masts, wires, rows]: [Mast[], Wire[], Overhead['rows']] = [[], [], []];
	const cross = (own: readonly (readonly [number, number])[], t: number): number[] => {
		const out: number[] = [];
		for (let i = 1; i < own.length; i++) {
			const [p, q] = [own[i - 1]!, own[i]!];
			if ((p[1] - t) * (q[1] - t) > 0 || p[1] === q[1]) continue;
			out.push(p[0] + ((q[0] - p[0]) * (t - p[1])) / (q[1] - p[1]));
		}
		return out;
	};
	for (let row = ROWS.from; row <= ROWS.to; row++) {
		if (row % 4 === 0) yield;
		const t = middle(row);
		const s = all.flatMap((own) => cross(own, t));
		const stand = mastsIn(s);
		const feet = stand.map((m): Mast => {
			const [x, z] = at(m, t);
			return { x, y: land(x, z), z, s: m, t };
		});
		masts.push(...feet);
		rows.push({ t, s: stand });
		for (let i = 1; i < feet.length; i++)
			span(
				wires,
				feet[i - 1]!,
				feet[i]!,
				lines.flatMap(({ own }) => cross(own, t))
			);
	}
	yield;
	for (const [n, { track, own }] of lines.entries()) {
		if (n % 12 === 11) yield;
		run(wires, track, own);
	}
	return { masts, wires, rows };
}

/** Three cables between two masts: one that sags and carries, two that are straight. */
function span(wires: Wire[], a: Mast, b: Mast, tracks: readonly number[]): void {
	const p = (u: number, up: number): V3 => {
		const [x, z] = at(a.s + (b.s - a.s) * u, a.t);
		return [x, a.y + (b.y - a.y) * u + up, z];
	};
	const long = b.s - a.s;
	const sag = Math.min(long * 0.085, 3);
	const n = 8;
	const carry = (u: number) => MAST - 0.4 - sag * 4 * u * (1 - u);
	for (let i = 0; i < n; i++)
		wires.push([p(i / n, carry(i / n)), p((i + 1) / n, carry((i + 1) / n)), 9]);
	for (const up of [RAIL + CARRIER + 0.35, RAIL + CONTACT + 0.4])
		wires.push([p(0, up), p(1, up), 6]);
	for (const s of tracks) {
		const u = (s - a.s) / long;
		if (u < 0 || u > 1) continue;
		// Short hangers with a white insulator hold the line of each track.
		wires.push([p(u, carry(u)), p(u, RAIL + CONTACT + 0.4), 5]);
		wires.push([p(u, RAIL + CARRIER + 0.32), p(u, RAIL + CARRIER - 0.02), 42]);
		wires.push([p(u + 1.1 / long, RAIL + CONTACT + 0.4), p(u, RAIL + CONTACT), 14]);
	}
}

/** The wire over one track with its cable, which hangs lowest between two rows. */
function run(wires: Wire[], track: Track, own: readonly (readonly [number, number])[]): void {
	const reach = (ROWS.to + 0.5) * APART;
	let [last, over]: [V3 | null, V3 | null] = [null, null];
	const step = 2;
	for (let i = 0; i < track.line.length; i += step) {
		const t = own[i]![1];
		if (t < -reach - APART || t > reach) {
			last = over = null;
			continue;
		}
		const [x, z] = track.line[i]!;
		const y = track.high[i]!;
		const u = (((t / APART + 0.5) % 1) + 1) % 1;
		const carrier = CARRIER - 1.12 * 4 * u * (1 - u);
		const [a, b]: [V3, V3] = [
			[x, y + CONTACT, z],
			[x, y + carrier, z]
		];
		if (last && over) wires.push([last, a, 7], [over, b, 7]);
		wires.push([a, b, 3]);
		[last, over] = [a, b];
	}
}
