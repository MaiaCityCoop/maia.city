// Streets that meet the water. Where the map says bridge, the water runs on below; where it does
// not, the water runs through a pipe and the street keeps its dry ground.
import type { Pt } from '../../city/geo';
import { linesOfRow, rows, type Row } from '../source';
import { cellAt, type Cells, nearLines } from './cells';

type Flag = { values?: string[]; between?: [number, number] | null };
type Level = { value: number; between?: [number, number] | null };
export type Span = [Pt, Pt];

const PACE = 1;
/** A balcony or a ramp this near a bridge hangs on it, whatever the map says. */
const HANGS = 14;
/** Metres of dry ground on either side of a path's middle, and its height over the water. */
const HALF = 1.8;
const DRY = 0.35;

/** 'bridge', 'below' ground, or 'plain' at a share of a segment's length. */
export function kindAt(row: Row, share: number): 'bridge' | 'below' | 'plain' {
	const here = (between?: [number, number] | null) =>
		!between || (share >= between[0] - 1e-3 && share <= between[1] + 1e-3);
	const flags = [...((row.road_flags as Flag[]) ?? []), ...((row.rail_flags as Flag[]) ?? [])];
	const has = (name: string) => flags.some((f) => f.values?.includes(name) && here(f.between));
	const levels = ((row.level_rules as Level[]) ?? []).filter((l) => here(l.between));
	if (has('is_tunnel') || levels.some((l) => l.value < 0)) return 'below';
	return has('is_bridge') || levels.some((l) => l.value > 0) ? 'bridge' : 'plain';
}

/** Every metre of every street, sorted by how it passes. */
export function waysOf(): { over: Span[]; plain: Span[] } {
	const [over, plain]: [Span[], Span[]] = [[], []];
	for (const row of rows('segment'))
		for (const line of linesOfRow(row.geometry)) {
			const far = [0];
			for (let i = 1; i < line.length; i++)
				far.push(
					far[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1])
				);
			const total = far.at(-1)! || 1;
			for (let i = 1; i < line.length; i++) {
				const [a, b] = [line[i - 1]!, line[i]!];
				const long = far[i]! - far[i - 1]!;
				const steps = Math.max(Math.ceil(long / PACE), 1);
				const at = (k: number): Pt => [
					a[0] + ((b[0] - a[0]) * k) / steps,
					a[1] + ((b[1] - a[1]) * k) / steps
				];
				for (let k = 0; k < steps; k++) {
					const kind = kindAt(row, (far[i - 1]! + (long * (k + 0.5)) / steps) / total);
					if (kind !== 'below') (kind === 'bridge' ? over : plain).push([at(k), at(k + 1)]);
				}
			}
		}
	return { over, plain };
}

/**
 * Lifts the bed out of the water under every street that has no bridge, and tells the places
 * where a street does cross the water, for whoever asks why it may.
 */
export function dryWays(cells: Cells, edge: Float32Array, bed: Float32Array): Span[] {
	const { over, plain } = waysOf();
	const toBridge = nearLines(cells, over, HANGS);
	const toStreet = nearLines(cells, plain, HALF + 0.6);
	for (let i = 0; i < cells.count; i++) {
		if (edge[i]! <= 0 || toBridge[i]! < HANGS || toStreet[i]! > HALF + 0.5) continue;
		bed[i] = Math.max(bed[i]!, DRY);
	}
	const crossing: Span[] = [];
	const at = (p: Pt) => cellAt(cells, p);
	for (const span of over) if (at(span[0]) >= 0 || at(span[1]) >= 0) crossing.push(span);
	for (const span of plain) {
		const i = at(span[0]);
		if (i >= 0 && toBridge[i]! < HANGS) crossing.push(span);
	}
	return crossing;
}
