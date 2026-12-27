// Long vehicles with upright sides: the city bus and the sections of the tram. They use the same
// skin as the cars, with a cross section that hardly changes from end to end.
import {
	type Body,
	BELT,
	CREASE,
	CROWN,
	EDGE,
	HEAD,
	LOW,
	MIDDLE,
	PANE,
	SILL,
	Skin,
	WIDE
} from './body';
import type { P3, Shape, Stuff } from './shape';

export type Coach = {
	length: number;
	width: number;
	sill: number;
	wheel: number;
	axles: [number, number];
	/** Heights: under the windows, over them, the edge of the roof, its middle. */
	pane: [number, number];
	roof: [number, number];
	/** How much the wall leans in over the windows. */
	lean: number;
	/** Where the rounded ends begin, metres from each end; 0 is a flat end. */
	ends: [number, number];
	nose: Body['nose'];
	tail: Body['tail'];
	round: [number, number];
	/** Panels hang down over the wheels, as on a tram: no arches. */
	closed?: boolean;
	/** What the bands are made of: skirt, wall, windows, over the windows, roof. */
	bands: [Stuff, Stuff, Stuff, Stuff, Stuff];
};

export class CoachSkin extends Skin {
	constructor(readonly c: Coach) {
		super({
			length: c.length,
			width: c.width,
			wheel: c.wheel,
			axles: c.axles,
			sill: c.sill,
			nose: c.nose,
			tail: c.tail,
			round: c.round,
			lean: 0,
			top: [
				[0, c.roof[1]],
				[c.length, c.roof[1]]
			],
			belt: [
				[0, c.pane[0]],
				[c.length, c.pane[0]]
			],
			plan: [
				[0, 1],
				[c.length, 1]
			],
			screen: [-9, -9],
			back: [99, 99],
			windows: [0, 0],
			posts: []
		});
	}

	override get ends(): [number, number] {
		return [this.c.ends[0], this.c.length - this.c.ends[1]];
	}

	override section(u: number): P3[] {
		const { c } = this;
		const half = c.width / 2;
		const z = c.length / 2 - u;
		const low = Math.max(c.sill, this.arch(u));
		const line: P3[] = [];
		const [p0, p1] = c.pane;
		const [edge, top] = c.roof;
		line[SILL] = [half - 0.03, low, z];
		line[LOW] = [half, low + 0.05, z];
		line[WIDE] = [half, Math.max(p0 - 0.1, low + 0.07), z];
		line[CREASE] = [half, Math.max(p0, low + 0.09), z];
		line[BELT] = [half - c.lean * 0.4, (p0 + p1) / 2, z];
		line[PANE] = [half - c.lean, p1, z];
		line[HEAD] = [half - c.lean - 0.02, p1 + (edge - p1) * 0.75, z];
		line[EDGE] = [half - c.lean - 0.1, edge, z];
		line[CROWN] = [(half - c.lean) * 0.6, top - 0.02, z];
		line[MIDDLE] = [0, top, z];
		return line;
	}

	/** Upright walls are flat between their lines. */
	override at(u: number, j: number): P3 {
		const line = this.section(u);
		const [i, t] = [Math.floor(j), j % 1];
		const p = line[i]!;
		return t ? (p.map((v, k) => v + (line[i + 1]![k]! - v) * t) as P3) : p;
	}

	protected override flank(_: number, y: number): number {
		const [low, high] = this.c.pane;
		return this.c.width / 2 - this.c.lean * Math.max((y - low) / (high - low), 0) * 0.8;
	}

	override arch(u: number): number {
		const { wheel, axles, closed } = this.c;
		if (closed) return 0;
		const r = wheel + 0.05;
		const d = Math.min(Math.abs(u - axles[0]), Math.abs(u - axles[1]));
		return d < r ? wheel + Math.sqrt(r * r - d * d) : 0;
	}

	protected override stuffAt(j: number): Stuff {
		const [skirt, wall, pane, over, roof] = this.c.bands;
		if (j === SILL) return skirt;
		if (j < CREASE) return wall;
		if (j < PANE) return pane;
		return j < EDGE ? over : roof;
	}

	protected override endStuff(end: 0 | 1, j: number, t: number): Stuff {
		// The windscreen reaches down further and wraps around the corners.
		if (j === WIDE && !end && t < 0.9) return this.c.bands[2];
		if (j === PANE && !end) return this.c.bands[2];
		return this.stuffAt(j);
	}

	/** Cross sections: the ends, the arches and a few between, so the light plays on the walls. */
	stations(fine: 0 | 1 | 2): number[] {
		const [from, to] = this.ends;
		const out = [from, to];
		if (this.c.closed) {
			const n = [8, 4, 1][fine]!;
			for (let i = 1; i < n; i++) out.push(from + ((to - from) * i) / n);
			return out.sort((a, b) => a - b);
		}
		const n = [12, 6, 2][fine]!;
		for (const a of this.c.axles)
			for (let i = 0; i <= n; i++)
				out.push(a + (this.c.wheel + 0.05) * Math.cos((i / n) * Math.PI));
		return out.filter((u) => u >= from && u <= to).sort((a, b) => a - b);
	}
}

/** A board over the middle of the windscreen, written across its whole width. */
export function centred(
	shape: Shape,
	skin: CoachSkin,
	[a, b, c, d]: [number, number][],
	out: number
): void {
	const at = (x: number, y: number): P3 => {
		const p = skin.onEnd(0, Math.abs(x), y, out);
		return [x, p[1], p[2]];
	};
	const n = 4;
	const mix = (p: [number, number], q: [number, number], t: number) =>
		at(p[0] + (q[0] - p[0]) * t, p[1]);
	for (let i = 0; i < n; i++) {
		const [s, t] = [i / n, (i + 1) / n];
		// Facing the board, its left is the vehicle's right.
		const paper: [number, number][] = [
			[s, 0],
			[t, 0],
			[t, 1],
			[s, 1]
		];
		shape.quad(mix(a!, b!, s), mix(a!, b!, t), mix(d!, c!, t), mix(d!, c!, s), paper);
	}
}
