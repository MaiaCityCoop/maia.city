// The one who walks among the people. Whoever comes towards them on foot steps aside in time and
// goes back to their lane behind them; whoever stands is stood before. Everybody else keeps to the
// plan: this is the only thing about people that is no plain function of time, and it is nothing
// unless an eye is down in the street.
import { type Body, post } from '../../body';
import { type Stands, standing } from '../../mould';
import type { Frame } from '../../part';
import type { HeightAt } from '../../../city/height';
import { type Person, SCENES } from '../crowd';
import type { Floor } from '../floor';
import type { People } from '../table';
import type { Bodies } from './bodies';

/** Metres between the middles of two who pass each other, and the most anybody steps aside. */
const [PASS, MOST] = [0.72, 1] as const;
/** Metres ahead at which one is seen, and behind which they are past. */
const [AHEAD, PAST] = [3.6, 0.7] as const;
/** Metres a second to the side, about as fast as one ahead who has to hurry. */
const STEP = 0.95;
/** Eyes higher than this belong to nobody who walks. */
const HIGH = 2.6;

type Room = { floor: Floor; bodies: Bodies };
type Aside = { planned: number; off: number };

export class Courtesy {
	private readonly out = new Map<number, Aside>();
	private readonly at = { x: 0, y: 0, z: 0, heading: 0 };
	/** The table as this left it; whoever else changed it sends all of it to the card. */
	private version = -1;

	constructor(
		private readonly people: People,
		private readonly room: Room
	) {}

	update({ camera, above, time, dt }: Pick<Frame, 'camera' | 'above' | 'time' | 'dt'>): void {
		const { people, out } = this;
		const { texture, blocks } = people;
		const whole = texture.version !== this.version;
		const { x, z } = camera.position;
		if (above < HIGH)
			for (let b = 0; b < blocks.length; b++) {
				const { from, to, minX, maxX, minZ, maxZ } = blocks[b]!;
				if (x < minX - 4 || x > maxX + 4 || z < minZ - 4 || z > maxZ + 4) continue;
				for (let i = from; i < to; i++)
					if (!out.has(i) && people.walks(i)) this.meet(i, x, z, time);
			}
		if (!out.size) return;
		for (const [i, own] of out) this.step(i, own, above < HIGH, x, z, time, dt);
		if (whole || texture.updateRanges.length > 400) texture.clearUpdateRanges();
		texture.needsUpdate = true;
		this.version = texture.version;
	}

	/** Remembers somebody who is about to walk into the one in the street. */
	private meet(i: number, x: number, z: number, time: number): void {
		const p = this.people.whereIs(i, time, this.at);
		if (Math.abs(p.x - x) > AHEAD || Math.abs(p.z - z) > AHEAD) return;
		if (this.wish(0, x, z) !== 0) this.out.set(i, { planned: this.people.side(i), off: 0 });
	}

	private step(
		i: number,
		own: Aside,
		there: boolean,
		x: number,
		z: number,
		time: number,
		dt: number
	): void {
		const { people } = this;
		people.whereIs(i, time, this.at);
		const to = there ? this.wish(own.off, x, z) : 0;
		const most = dt > 0 ? STEP * dt : MOST * 2;
		own.off += Math.min(Math.max(to - own.off, -most), most);
		people.shift(i, own.planned + own.off);
		if (to === 0 && own.off === 0) this.out.delete(i);
	}

	/** How far beside their lane somebody at `this.at` wants to walk, who is `off` beside it now. */
	private wish(off: number, x: number, z: number): number {
		const { at } = this;
		const [right, down] = [Math.cos(at.heading), Math.sin(at.heading)];
		const [dx, dz] = [x - at.x, z - at.z];
		const ahead = dx * down - dz * right;
		if (ahead > AHEAD || ahead < -PAST) return 0;
		// Metres the one in the street is to the right of the planned way.
		const beside = dx * right + dz * down + off;
		if (Math.abs(beside) >= PASS) return 0;
		const [left, other] = [beside - PASS, beside + PASS];
		// Once somebody goes to one side they stay on it; else the shorter way counts.
		const first = off < -0.05 ? left : off > 0.05 ? other : beside > 0 ? left : other;
		for (const to of [first, first === left ? other : left]) {
			const go = to - off;
			if (Math.abs(to) <= MOST && this.free(at.x + right * go, at.z + down * go)) return to;
		}
		return off;
	}

	private free(x: number, z: number): boolean {
		const { floor, bodies } = this.room;
		return (floor.walkable(x, z) || floor.driven(x, z)) && bodies.gap(x, z) > 0.26;
	}
}

const LYING = /sit|dine|lie/;

/** Everybody who stays standing where they are, as bodies for whoever walks there. */
export class Standing implements Stands {
	private readonly who: Person[];
	private readonly gone: Uint8Array;
	private turn = 0;
	readonly indoors: ReturnType<typeof standing>;

	constructor(list: readonly Person[], height: HeightAt) {
		this.who = list.filter((p) => !p.loop && !p.seated && !LYING.test(p.doing));
		const bodies = this.who.map(
			({ x, y, z }): Body => post('somebody', x, height(x, z) + y, z, 0.2, 1.7)
		);
		this.indoors = standing(bodies);
		this.gone = this.indoors.solids().gone;
	}

	/** Who has come out by now; a look every second is enough. */
	update(crowd: Float32Array): void {
		if (this.turn++ % 60) return;
		const { gone } = this;
		this.who.forEach(({ rank, place }, i) => {
			gone[i] = rank < crowd[SCENES.indexOf(place)]! ? 0 : 1;
		});
	}
}
