// Many people with their thumb out, each at a kerb of their own, all in the same hour of the same
// city: whether somebody stops, whether the lift ever touches anybody or jumps, and where it lets
// them out. For the gates.
import type { Walls } from '../../city/outlines';
import type { Air } from '../part';
import { newPose, type Pose } from '../move/ride';
import type { Space } from '../move/space';
import type { Place } from '../traffic/parked';
import { chance, SIZE, TRAM } from '../traffic/sim/kinds';
import { carPose, tramPose } from '../traffic/sim/pose';
import { TRAMS, VEHICLES } from '../traffic/sim/state';
import type { World } from '../traffic/sim/world';
import { TAKERS } from './kinds/road';
import { Lifts } from './lifts';
import { hitting, type Slab, slab } from './slab';
import { Trial } from './trial';

export type City = {
	world: World;
	parked: readonly Place[];
	space: Space;
	walls: Walls;
	air: Air;
};

/** Metres a body may move in a step beyond what its speed says. */
const JUMP = 0.35;
/** Seconds one waits at a kerb, and for the place to get out. */
const WAITS = 150;

const [mine, other] = [slab(), slab()];
const [pose, near] = [newPose(), newPose()];
const spot = { x: 0, y: 0, z: 0, dx: 0, dz: 0 };

const lay = (s: Slab, p: Pose, length: number, width: number): Slab => {
	const k = 1 / Math.hypot(p.fx, p.fz);
	return Object.assign(s, {
		...{ x: p.x, z: p.z, fx: p.fx * k, fz: p.fz * k, half: length / 2, wide: width / 2 }
	});
};

/** A place on the pavement beside a kerb where one of a kind could stop. */
export function kerbFor({ world, space }: City, lifts: Lifts, seed: number, wants: string | null) {
	const { net, paths } = world.plan;
	const taker = TAKERS.find((t) => t.kind === wants) ?? TAKERS[0]!;
	const make = taker.from[0]!;
	const { use } = taker.body(make);
	for (let k = 0; k < 600; k++) {
		const lane = net.lanes[Math.floor(chance(seed, k, 1) * net.lanes.length)]!;
		if (!(lane.use & use) || lane.slot > 0 || paths.length[lane.id]! < 30) continue;
		const s = 12 + chance(seed, k, 2) * (paths.length[lane.id]! - 22);
		paths.at(lane.id, s, spot);
		const off = lifts.kerb.room(lane.id, s) + 0.55;
		const [x, z] = [spot.x - spot.dz * off, spot.z + spot.dx * off];
		const y = space.height(x, z);
		if (off > 6 || space.driven(x, z) || !space.free(x, y, z, 0.3, 1.8)) continue;
		if (lifts.places.halts(taker, make, { x, y, z }).length)
			return { x, y, z, yaw: Math.atan2(spot.dx, -spot.dz) - 1.2 };
	}
	throw new Error(`no kerb for ${seed}`);
}

type Phase = 'waits' | 'rides' | 'asks' | 'watches' | 'done';

export class Hitcher {
	readonly lifts: Lifts;
	readonly go: Trial;
	phase: Phase = 'waits';
	/** The kind that took them, and whether it all went well to the end. */
	kind = '';
	home = false;
	/** Saw it from over the roofs on the way. */
	above = false;
	readonly wrong: string[] = [];
	private since: number;
	private readonly long: number;
	private last: { id: string; act: string; x: number; z: number } | null = null;

	constructor(
		private readonly city: City,
		readonly seed: number,
		wants: string | null,
		time: number,
		dt: number,
		known?: Lifts
	) {
		const { world, parked, space, walls, air } = city;
		this.lifts = new Lifts(world, parked, { space }, walls, known);
		this.lifts.wants = wants;
		this.lifts.kind = true;
		const at = kerbFor(city, this.lifts, seed, wants);
		const { lifts } = this;
		this.go = new Trial(
			{ space, air, walls, offers: [lifts], yards: [], hail: lifts, fields: [lifts] },
			...([time, at, dt] as const)
		);
		this.since = time;
		this.long = 12 + chance(seed, 9) * 24;
	}

	private turns(to: Phase): void {
		this.phase = to;
		this.since = this.go.time;
	}

	step(): void {
		const { go, lifts } = this;
		const { say } = go.t;
		const gone = go.time - this.since;
		let act = false;
		if (this.phase === 'waits') {
			act = say.does === 'board' || (say.does === 'hail' && gone > 0.3);
			if (go.t.on) {
				this.kind = go.t.on.ride.kind;
				this.turns('rides');
			} else if (gone > WAITS) this.phase = 'done';
		} else if (this.phase === 'rides') {
			if (this.seed % 3 === 0 && go.peeks(gone)) this.above = true;
			act = gone > this.long && (say.does === 'stop' || say.does === 'leave');
			if (act) this.turns('asks');
			else if (!go.t.on) this.fail('lost');
		} else if (this.phase === 'asks') {
			act = say.does === 'leave';
			if (!go.t.on) this.out();
			else if (gone > WAITS * 2) this.fail('never let out');
		} else if (this.phase === 'watches' && (!lifts.all.length || gone > 40)) this.phase = 'done';
		go.step({ act });
		this.watch();
	}

	private fail(what: string): void {
		this.wrong.push(`${this.seed} ${this.kind}: ${what}`);
		this.phase = 'done';
	}

	private out(): void {
		const foot = this.go.seen.feet[0];
		const { space } = this.city;
		if (!foot) {
			this.fail('gone from under them');
			return;
		}
		if (space.driven(foot.x, foot.z)) this.wrong.push(`${this.seed} ${this.kind}: out on the road`);
		if (Math.abs(space.floor(foot.x, foot.y, foot.z) - foot.y) > 0.05) this.fail('out in the air');
		this.home = this.wrong.length === 0;
		this.turns('watches');
	}

	/** Whether the lift touches anybody, or is somewhere else all at once. */
	private watch(): void {
		const { go, lifts, last } = this;
		for (const w of go.seen.wrong.splice(0)) this.fail(w);
		const lift = lifts.all[0];
		if (!lift?.pose(go.time, 0, pose)) return;
		const act = lift.acts.findLast((a) => go.time >= a.from)!.does;
		const known = last?.id === lift.id;
		// Before somebody gets in it goes where the traffic goes, over the rim of the world as well.
		const own = lift.guest !== 'none' || (act !== 'slot' && last?.act !== 'slot');
		const jump = known ? Math.hypot(pose.x - last.x, pose.z - last.z) : 0;
		if (jump - lift.speed(go.time) * go.dt > JUMP && own)
			this.fail(`a jump of ${jump.toFixed(1)} m in ${act}`);
		this.last = { id: lift.id, act, x: pose.x, z: pose.z };
		const hit = this.touches(lift.body.length, lift.body.width);
		if (hit) this.fail(`through ${hit} in ${act}${lift.done ? ', empty' : ''}`);
	}

	private touches(length: number, width: number): string {
		const { world, parked } = this.city;
		lay(mine, pose, length, width);
		const far = (p: { x: number; z: number }) =>
			Math.abs(p.x - mine.x) > 12 || Math.abs(p.z - mine.z) > 12;
		for (let i = 0; i < VEHICLES; i++) {
			if (world.now.path[i] === -1 || this.lifts.away(i)) continue;
			const size = SIZE[world.kinds[i]!];
			carPose(world, i, world.kinds[i]!, near);
			if (!far(near) && hitting(mine, lay(other, near, size.length, size.width)))
				return `${world.kinds[i]} ${i}`;
		}
		for (let t = 0; t < TRAMS; t++) {
			if (world.now.tramRoute[t] === -1) continue;
			for (let b = 0; b < world.trams.sections[t]!; b++) {
				tramPose(world, t, b, TRAM.section, near);
				if (!far(near) && hitting(mine, lay(other, near, TRAM.section, TRAM.width)))
					return `tram ${t}`;
			}
		}
		for (const p of parked) {
			if (far(p)) continue;
			const { length: long, width: wide } = SIZE[p.kind];
			Object.assign(near, p);
			if (hitting(mine, lay(other, near, long, wide))) return `a parked ${p.kind}`;
		}
		return '';
	}
}
