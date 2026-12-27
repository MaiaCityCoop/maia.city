// Where streets meet. Lane lines stop there, and the kerb goes round the corner in a curve.
import type { Pt } from '../../../city/geo';
import { boxPath, combine, widen, type Paths } from '../../../bake/clip';
import { inCore, slice, type Way } from '../../../bake/streets';
import { close, lengthOf } from './shapes';

/** The radius of a kerb round a corner. */
const CORNER = 3.6;
type Arm = { way: Way; d: number };

export const drives = (way: Way): boolean => way.paved === 'road' || way.paved === 'lane';

export class Joints {
	private arms = new Map<string, Arm[]>();

	constructor(ways: readonly Way[]) {
		for (const way of ways) {
			if (!drives(way)) continue;
			for (const { id, d } of way.joints) {
				const arm = { way, d };
				const list = this.arms.get(id);
				if (list) list.push(arm);
				else this.arms.set(id, [arm]);
			}
		}
		for (const [id, list] of this.arms) {
			const ends = list.reduce((n, { way, d }) => {
				const long = lengthOf(way.line);
				return n + (d < 0.5 || d > long - 0.5 ? 1 : 2);
			}, 0);
			if (ends < 3) this.arms.delete(id);
		}
	}

	/** The stretches of a street that lie inside a junction, in metres from its start. */
	within(way: Way): [number, number][] {
		return way.joints.flatMap(({ id, d }) => {
			const others = this.arms.get(id)?.filter((a) => a.way !== way) ?? [];
			const wide = Math.max(0, ...others.map((a) => a.way.width));
			return others.length ? [[d - wide / 2 - 2.5, d + wide / 2 + 2.5] as [number, number]] : [];
		});
	}

	/** Every corner in the centre, filled in to the curve of its kerb. */
	corners(): Paths[] {
		const out: Paths[] = [];
		for (const list of this.arms.values()) {
			const [first] = list as [Arm];
			const at = slice(first.way.line, 0, first.d / lengthOf(first.way.line)).at(-1)!;
			if (!inCore([at], 0)) continue;
			const reach = Math.max(...list.map((a) => a.way.width)) / 2 + 10;
			const frame = boxPath({
				minX: at[0] - reach,
				minZ: at[1] - reach,
				maxX: at[0] + reach,
				maxZ: at[1] + reach
			});
			const arms = list.flatMap((a) => widen(a.way.line, a.way.width, 0.08));
			out.push(close(combine('and', arms, [frame]), CORNER));
		}
		return out;
	}
}

export const inside = (d: number, spans: readonly [number, number][]): boolean =>
	spans.some(([a, b]) => d > a && d < b);

/** Metres along a line to the point of it nearest to `p`, and how far off that is. */
export function nearestOn(line: readonly Pt[], p: Pt): { d: number; off: number; dir: Pt } {
	let best = { d: 0, off: Infinity, dir: [1, 0] as Pt };
	let done = 0;
	for (let i = 1; i < line.length; i++) {
		const [a, b] = [line[i - 1]!, line[i]!];
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		if (!long) continue;
		const dir: Pt = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
		const s = Math.min(Math.max((p[0] - a[0]) * dir[0] + (p[1] - a[1]) * dir[1], 0), long);
		const off = Math.hypot(a[0] + dir[0] * s - p[0], a[1] + dir[1] * s - p[1]);
		if (off < best.off) best = { d: done + s, off, dir };
		done += long;
	}
	return best;
}
