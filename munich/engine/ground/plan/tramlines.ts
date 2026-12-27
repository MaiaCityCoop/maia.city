// Where trams share a street, a solid white line on either side keeps cars out of their bed. The
// first metres of such a stretch are hatched, so nobody turns into it by mistake.
import { inBox, type Box, type Pt } from '../../../city/geo';
import type { Paths } from '../../../bake/clip';
import { inCore, type Way } from '../../../bake/streets';
import { drives, inside, type Joints, nearestOn } from './joints';
import { along, bar, lengthOf, pad } from './shapes';

/** Metres from the track's middle to its line, and the line's width. */
const SIDE = 1.5;
const LINE = 0.12;
const PIECE = 2;
/** Hatching: its length, the width of a bar and the way from one to the next. */
const HATCHED = 10;
const BAR = 0.3;
const STEP = 1.25;
/** Shorter stretches between two junctions carry no line. */
const LEAST = 24;

type Road = { way: Way; box: Box; clear: [number, number][] };

function roadsOf(ways: readonly Way[], joints: Joints): Road[] {
	return ways
		.filter((w) => drives(w) && inCore(w.line))
		.map((way) => {
			const [xs, zs] = [way.line.map((p) => p[0]), way.line.map((p) => p[1])];
			const box = {
				minX: Math.min(...xs),
				minZ: Math.min(...zs),
				maxX: Math.max(...xs),
				maxZ: Math.max(...zs)
			};
			return { way, box: pad(box, way.width / 2), clear: joints.within(way) };
		});
}

/** Whether a tram runs along a street here, and not across one or through a junction. */
function shares(at: Pt, dir: Pt, roads: readonly Road[]): boolean {
	let shared = false;
	for (const { way, box, clear } of roads) {
		if (!inBox(at[0], at[1], box)) continue;
		const { d, off, dir: other } = nearestOn(way.line, at);
		if (off > way.width / 2 - 0.4) continue;
		if (inside(d, clear) || d < 1 || d > lengthOf(way.line) - 1) return false;
		if (Math.abs(dir[0] * other[0] + dir[1] * other[1]) < 0.96) return false;
		shared = true;
	}
	return shared;
}

export function tramLines(ways: readonly Way[], joints: Joints): Paths[] {
	const roads = roadsOf(ways, joints);
	const trams = ways.filter((w) => w.paved === 'trambed' && inCore(w.line));
	const out: Paths[] = [];
	for (const tram of trams) {
		// A line that would lie in the neighbouring track's bed is left out.
		const beside = trams.filter((t) => t !== tram);
		const open = (p: Pt) => beside.every((t) => nearestOn(t.line, p).off > SIDE + 0.25);
		let run: { at: Pt; dir: Pt }[] = [];
		const paint = () => {
			if (run.length * PIECE >= LEAST) out.push(stretch(run, open));
			run = [];
		};
		for (const { at, dir } of along(tram.line, PIECE, PIECE / 2))
			if (shares(at, dir, roads)) run.push({ at, dir });
			else paint();
		paint();
	}
	return out;
}

function stretch(run: readonly { at: Pt; dir: Pt }[], open: (p: Pt) => boolean): Paths {
	const out: Paths = [];
	for (const { at, dir } of run)
		for (const side of [-SIDE, SIDE]) {
			const p: Pt = [at[0] - dir[1] * side, at[1] + dir[0] * side];
			if (open(p)) out.push(bar(p, dir, PIECE + 0.1, LINE));
		}
	const { at, dir } = run[0]!;
	const slant: Pt = [(dir[0] - dir[1]) * Math.SQRT1_2, (dir[1] + dir[0]) * Math.SQRT1_2];
	for (let s = 0.6; s < HATCHED; s += STEP)
		out.push(
			bar([at[0] + dir[0] * s, at[1] + dir[1] * s], slant, SIDE * 2 * Math.SQRT2 - 0.5, BAR)
		);
	return out;
}
