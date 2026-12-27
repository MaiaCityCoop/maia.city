// Traffic lights as a pure function of time: whoever asks at the same second gets the same colour.
// Streets that cross take turns; both directions of one street share a turn.
import type { Pt } from '../../../city/geo';
import { lengthOf, pointAt } from './line';
import type { Net } from './lanes';
import { groupAt, lampAt } from './lamps';
import type { Signal } from '../../people/signals';
import { chance } from '../sim/kinds';

export const GREEN = 0;
export const YELLOW = 1;
export const RED = 2;
export type Colour = typeof GREEN | typeof YELLOW | typeof RED;

/** Seconds: a whole round, the main street's green, the side street's green, and between them. */
export const CYCLE = 80;
const MAIN = 40;
const SIDE = 27;
const AMBER = 3;
const CLEAR = 3.5;

/** A light as somebody who draws it needs it: where it stands and who it speaks to. */
export type Light = { x: number; z: number; dx: number; dz: number; junction: number; turn: 0 | 1 };

/** Numbers signalled junctions so that those less than a queue apart have the same number. */
function together({ graph, lanes }: Net): number[] {
	const group = graph.junctions.map((j) => j.id);
	const root = (i: number): number => (group[i] === i ? i : root(group[i]!));
	for (const l of lanes)
		if (graph.junctions[l.from]!.signalled && graph.junctions[l.to]!.signalled)
			if (lengthOf(l.line) < 75) group[root(l.from)] = root(l.to);
	return group.map((_, i) => root(i));
}

export class Signals {
	/** Turn 0 or 1 of each lane that ends at a light, or -1. */
	readonly turnOf: Int8Array;
	private offset: Float32Array;
	/** 1 where only one street has a light, so its other turn belongs to people on foot. */
	private alone: Uint8Array;
	/** The lamps that drivers look at, by lane: a wide junction may have several groups of them. */
	private readonly own = new Map<number, Signal>();
	readonly lights: Light[] = [];

	/** `lamps` are those the city shows; where a map has none a junction gets a round of its own. */
	constructor(
		private net: Net,
		lamps: readonly Signal[] = []
	) {
		const { graph, lanes } = net;
		this.turnOf = new Int8Array(lanes.length).fill(-1);
		this.offset = new Float32Array(graph.junctions.length);
		this.alone = new Uint8Array(graph.junctions.length);
		const group = together(net);
		for (const j of graph.junctions) {
			// Junctions close together switch as one, or the short lane between them never empties.
			this.offset[j.id] = chance(group[j.id]!, 3) * CYCLE;
			if (!j.signalled) continue;
			const coming = lanes.filter((l) => l.to === j.id);
			if (!coming.length) continue;
			const dirs = coming.map((l) => pointAt(l.line, lengthOf(l.line) - 1).dir);
			const shown = groupAt(
				coming.map((l, i) => ({ p: l.line.at(-1)! as Pt, dir: dirs[i]! })),
				lamps
			);
			if (shown) this.offset[j.id] = shown.shift;
			const main =
				shown?.main ?? dirs[coming.reduce((b, l, i) => (l.rank > coming[b]!.rank ? i : b), 0)]!;
			const turns = dirs.map((d, i) => {
				const own = lampAt(lamps, coming[i]!.line.at(-1)!, d);
				if (own) this.own.set(coming[i]!.id, own);
				return own?.turn ?? (Math.abs(d[0] * main[0] + d[1] * main[1]) > 0.7 ? 0 : 1);
			});
			// Where the lamps leave time for a side street, nobody has green for longer than they show.
			this.alone[j.id] = turns.every((t) => t === 0) && shown?.alone !== false ? 1 : 0;
			coming.forEach((l, i) => {
				const turn = turns[i] as 0 | 1;
				this.turnOf[l.id] = turn;
				const at = l.line.at(-1)! as Pt;
				const [dx, dz] = dirs[i]!;
				this.lights.push({ x: at[0], z: at[1], dx, dz, junction: j.id, turn });
			});
		}
	}

	colour(junction: number, turn: number, time: number): Colour {
		return this.shows(this.offset[junction]!, this.alone[junction] === 1, turn, time);
	}

	private shows(offset: number, alone: boolean, turn: number, time: number): Colour {
		const at = (((time + offset) % CYCLE) + CYCLE) % CYCLE;
		if (turn === 0) {
			const green = alone ? MAIN + 12 : MAIN;
			return at < green ? GREEN : at < green + AMBER ? YELLOW : RED;
		}
		const start = MAIN + AMBER + CLEAR;
		if (at < start || at >= start + SIDE + AMBER) return RED;
		return at < start + SIDE ? GREEN : YELLOW;
	}

	/** The colour a lane's driver sees; a lane without a light is always free. */
	ofLane(lane: number, time: number): Colour {
		const turn = this.turnOf[lane]!;
		if (turn < 0) return GREEN;
		const own = this.own.get(lane);
		if (own) return this.shows(own.shift, own.alone, turn, time);
		return this.colour(this.net.lanes[lane]!.to, turn, time);
	}

	/** The turn a tram takes at a junction: that of the street it runs along. */
	turnFor(junction: number, dx: number, dz: number): number {
		let best = -1;
		let most = 0;
		for (const l of this.lights) {
			if (l.junction !== junction) continue;
			const along = Math.abs(l.dx * dx + l.dz * dz);
			if (along > most) [best, most] = [l.turn, along];
		}
		return best;
	}
}
