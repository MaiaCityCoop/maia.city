// One table with its ball and the people who play there: Rundlauf, or a duel of two.
import {
	DT,
	G,
	HIGH,
	PI,
	R,
	WAIT,
	abs,
	clamp,
	cos,
	floorAt,
	fly,
	hypot,
	luck,
	max,
	min,
	send,
	serves,
	sin,
	topAt
} from './ball';
import { acts, at, beside, way } from './people';
import type { SoundName } from '../../../modules/door/contract';
import { city, type Thing } from '../../../modules/door/script';
import type { Ball, Later, Mate, Met, Plan, Spot, Three, Two } from './types';
import { counts, guest, idles, leaves, me, rests, say, tells } from './visitor';

const SOUND: Record<Met['on'], SoundName> = {
	net: 'net',
	cord: 'net',
	ground: 'thud',
	bush: 'swish',
	table: 'tick'
};

export class Game {
	readonly top: number;
	readonly thing: Thing;
	ball: Ball;
	/** Who plays, the two lines behind the ends 1 and -1, and the points of a duel to `to`. */
	all: Mate[] = [];
	lines: Record<number, Mate[]> = {};
	points: [number, number] = [0, 0];
	to = 0;
	won: Mate | null = null;
	/** Who serves, who is next, who struck last and from which end. */
	server!: Mate;
	next!: Mate;
	last!: Mate;
	from = 0;
	/** Who has the ball in the hand, and who is on the way to pick it up. */
	holder: Mate | null = null;
	busy: Mate | null = null;
	/** The ball is in play, on its first bounce of a serve, has touched the right half. */
	live = false;
	serving = false;
	landed = false;
	/** The visitor may serve. */
	ready = false;
	rally = 0;
	plan: Plan | null = null;
	soon: Later[] = [];
	wind = 0;
	/** Points the visitor has lost in a row, and how much more often the other errs for it. */
	row = 0;
	kind = 0;

	constructor(
		readonly tz: number,
		readonly crew: Mate[]
	) {
		this.top = topAt(tz);
		this.thing = city.thing('ball', { y: this.top + 1, z: tz });
		this.ball = { x: 0, y: this.top + 1, z: tz, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0 };
	}
	/** Something that happens later, or as soon as `ready` says so. */
	later(seconds: number, act: () => void, ready?: () => boolean) {
		this.soon.push([city.time + seconds, act, ready]);
	}
	/** Everybody lines up at both ends; two alone play a duel to so many points. */
	begin(all: Mate[], to = 0) {
		Object.assign(this, { all, to, live: false, soon: [], points: [0, 0], busy: null, won: null });
		[this.row, this.kind] = [0, 0];
		this.lines = { 1: all.filter((_, i) => i % 2), '-1': all.filter((_, i) => i % 2 === 0) };
		for (const m of all) m.lives = 2;
		this.server = this.first();
		this.stands(true);
		this.holds(this.server);
		this.later(2.6, () => this.serves());
	}
	/** Who has the ball next: the longer line keeps both ends even. */
	first() {
		const [e, w] = [this.lines[1], this.lines[-1]];
		const turn = (this.points[0] + this.points[1]) % 4 < 2;
		return (this.to ? !turn : e.length > w.length) ? e[0] : w[0];
	}
	stands(far = false) {
		for (const s of [1, -1])
			this.lines[s].forEach((m, i) => {
				const k = min(i, 4) * 2;
				Object.assign(m, { side: s, face: (-s * PI) / 2, rest: i ? 'stand' : 'ready' });
				if (m === this.busy || (m === this.next && this.plan)) return;
				const to = this.to ? [2.4, 0] : [WAIT[k], WAIT[k + 1]];
				m.goal = { x: s * to[0], z: this.tz + s * to[1] };
				if (!far) return;
				[m.pace, m.out] = [2.6, false];
				way(m, m.goal);
			});
	}
	holds(m: Mate) {
		this.holder = m;
		this.thing.hold(m.p ?? guest, { hand: 'left', y: -0.03, z: m.p ? -0.02 : 0 });
	}
	/** Lets go of the ball: it flies from here to there in so many seconds. */
	tosses(from: Three, to: Three, t: number) {
		const [vx, vy, vz] = [0, 1, 2].map((i) => (to[i] - from[i]) / t + (i === 1 ? (G * t) / 2 : 0));
		Object.assign(this.ball, {
			x: from[0],
			y: from[1],
			z: from[2],
			vx,
			vy,
			vz,
			wx: 0,
			wy: 0,
			wz: 0
		});
		this.holder = null;
	}
	serves() {
		const m = this.server;
		m.goal = { x: m.side * 2.05, z: this.tz + m.side * 0.3 };
		this.ready = !m.p;
		if (!m.p) return;
		const deep = 0.7 + 0.4 * city.chance();
		const go = () => {
			acts(m, 'serve', 0.95);
			this.later(0.28, () => this.throws(m, 0.44, () => [deep, luck() * 0.09]));
		};
		this.later(4, go, () => at(m, m.goal, 0.12) && m.v < 0.2);
	}
	/** The ball goes up from the open hand and is struck as it comes down. */
	throws(m: Mate, t: number, aim: () => Two) {
		const [x, y, z] = [m.side * 1.6, this.top + HIGH, m.z - m.side * 0.12];
		this.tosses([m.side * 1.72, y - 0.05, z], [x, y, z], t);
		this.later(t, () => {
			const [deep, turn] = aim();
			const off = ([, , d]: Three) => abs(d - deep);
			const [fast, down] = serves.reduce((a, b) => (off(b) < off(a) ? b : a));
			const [vx, vz] = [-m.side * fast * cos(turn), -m.side * fast * sin(turn)];
			Object.assign(this.ball, { x, y, z, vx, vy: -down, vz, wx: 0, wy: 0, wz: 0 });
			this.struck(m, true);
		});
	}
	/** `m` strikes the ball to a spot; `wild` is how far off it may go. */
	hits(m: Mate, x: number, z: number, long: number, spin: Two, wild: number) {
		const v = send(this.ball, { x, y: this.top + R, z }, long, spin);
		const off = () => 1 + luck() * wild;
		Object.assign(this.ball, v, {
			vx: v.vx * off(),
			vy: v.vy * off(),
			vz: v.vz + luck() * wild * 5
		});
		this.wind = 0.4 * sin(city.time * 0.31) + 0.3 * sin(city.time * 0.83 + 1);
		this.struck(m, false);
	}
	struck(m: Mate, serving: boolean) {
		const [s, { x, y, z }] = [m.side, this.ball];
		Object.assign(this, { live: true, serving, landed: false, from: s, last: m, ready: false });
		this.rally = serving ? 0 : this.rally + 1;
		city.sound('tock', { x, y, z, loud: 1, pitch: 0.94 + city.chance() * 0.12 });
		if (!this.to) {
			this.lines[s].shift();
			this.runs(m, s);
		}
		this.next = this.lines[-s][0];
		this.plan = this.foresees(-s);
		this.stands();
		if (this.plan) this.goes(this.next, this.plan);
	}
	/** Off to the other end, always to one's own right round the table. */
	runs(m: Mate, s: number) {
		this.lines[-s].push(m);
		m.way = [s, -s].map((e) => ({ x: e * 1.72, z: this.tz - s * 1.5 }));
		m.pace = 3.9;
	}
	/** Where and when the ball can best be struck at an end, or null if it will not come there. */
	foresees(s: number) {
		const c = { ...this.ball };
		let [landed, first] = [false, this.serving];
		for (let i = 1; i < 130; i++) {
			for (const { on, tz, side } of fly(c, this.wind)) {
				if (on === 'cord') continue;
				if (on !== 'table' || tz !== this.tz || landed || (side === s) === first) return null;
				landed = !first;
				first = false;
			}
			const out = c.x * s;
			if (landed && (out > 1.95 || (out > 1.2 && c.vy < 0.5) || (out > 0.8 && c.vy < -1.1)))
				return { at: city.time + i * DT, x: c.x, y: c.y, z: c.z };
		}
		return null;
	}
	/** The next one goes to where the ball will be, and swings in time. */
	goes(m: Mate, { x, z, at: when }: Plan) {
		const { side: s, p } = m;
		const spot = (back: number, right: number): Spot => ({
			x: s * max(abs(x) + back, 1.85),
			z: z + s * right
		});
		const [fore, back] = p ? [spot(0.46, 0.52), spot(0.52, 0.14)] : [spot(0.75, 0.25), null];
		const far = (to: Spot) => hypot(m.x - to.x, m.z - to.z);
		const clip = back && far(back) + 0.35 < far(fore) ? 'backhand' : 'strike';
		Object.assign(m, { goal: clip === 'strike' ? fore : back, way: [], pace: p ? 4.6 : m.pace });
		if (!p) return;
		const left = when - city.time;
		this.later(left - city.when[clip], () => acts(m, clip, city.when[clip] + 0.16));
		this.later(left, () => {
			if (!at(m, m.goal, 0.5)) return;
			const keen = this.to ? 0.12 : 0.02 * (6 - this.all.length);
			const to = -s * (0.6 + 0.5 * city.chance());
			const side = this.tz + (city.chance() - 0.5) * 1.05;
			// The longer it goes on, the faster it gets and the more often somebody errs.
			const hot = min(this.rally / 24, 1);
			const wild = 1 + 0.9 * hot + 0.25 * clamp(abs(this.ball.vx) - 3.5, 0, 4);
			const long = 0.62 - keen - 0.08 * hot + 0.12 * city.chance();
			const sure = this.to ? 0.7 + this.kind : 1;
			this.hits(m, to, side, long, [0, s * 60], m.skill * wild * sure);
		});
	}
	hears(m: Met) {
		const { x, y, z } = this.ball;
		const loud = clamp(m.hard * (m.on === 'table' ? 0.3 : 0.12), 0.05, 1);
		city.sound(SOUND[m.on], { x, y: max(y, 0), z, loud, pitch: m.on === 'ground' ? 2 : 1 });
		if (!this.live || m.on === 'cord' || m.on === 'net') return;
		const own = m.on === 'table' && m.tz === this.tz;
		const first = this.serving;
		this.serving = false;
		if (own && first && m.side === this.from) return;
		if (own && !first && !this.landed && m.side !== this.from) this.landed = true;
		else this.fault(this.landed ? this.next : this.last);
	}
	fault(who: Mate) {
		const duel = this.to;
		Object.assign(this, { live: false, soon: [], plan: null, ready: false });
		if (this.to) {
			const [mine, other] = this.all;
			this.points[who === mine ? 1 : 0] += 1;
			// Among friends one plays softer to somebody who has just lost two points in a row.
			this.row = who === me ? this.row + 1 : 0;
			this.kind = min(max(this.row - 1, 0) * 0.35, 1.05);
			counts(this);
			if (max(...this.points) >= this.to) {
				this.ends(who === mine ? other : mine);
				return;
			}
		} else this.loses(who);
		tells(this, who, duel);
		this.server = this.first();
		const near = (m: Mate) => (m.p ? hypot(m.x - this.ball.x, m.z - this.ball.z) : 99);
		this.busy =
			who.p && this.all.includes(who) ? who : [...this.all].sort((a, b) => near(a) - near(b))[0];
		this.stands();
		this.later(1, () => this.busy && this.fetches(this.busy));
	}
	/** A mistake: one more and they are out. Both lines stay even. */
	loses(who: Mate) {
		who.lives -= 1;
		if (who === this.next) {
			this.lines[who.side].shift();
			this.runs(who, who.side);
		}
		if (!who.lives) {
			this.all = this.all.filter((m) => m !== who);
			for (const s of [1, -1]) this.lines[s] = this.lines[s].filter((m) => m !== who);
			rests(who, 6 - this.all.length);
		}
		if (this.all.length > 2) {
			const [e, w] = [this.lines[1], this.lines[-1]];
			if (abs(e.length - w.length) > 1)
				(e.length > w.length ? w : e).push((e.length > w.length ? e : w).pop()!);
			return;
		}
		if (this.all[1] === me) this.all.reverse();
		Object.assign(this, {
			to: 3,
			points: [0, 0],
			lines: { 1: [this.all[1]], '-1': [this.all[0]] }
		});
		this.stands(true);
	}
	/** Somebody picks the ball up, out of the bushes too, and throws it to whoever serves. */
	fetches(m: Mate) {
		const { x, z } = this.ball;
		way(m, beside(this.ball));
		Object.assign(m, { pace: 3.4, rest: 'stand', face: Math.atan2(x - m.goal.x, m.goal.z - z) });
		const there = () => at(m, m.goal, 0.15);
		// It has rolled off into the grass: somebody calls after it.
		if (abs(x) > 4.5) city.sound('shout', { x: m.x, y: 1.6, z: m.z, loud: 0.35, pitch: 1.1 });
		this.later(
			6,
			() => {
				acts(m, 'pick', 1.1);
				this.later(0.5, () => this.holds(m));
				this.later(1.1, () => this.passes(m, this.server));
			},
			there
		);
	}
	passes(m: Mate, to: Mate) {
		this.busy = null;
		this.stands();
		if (m === to) {
			way(m, m.goal);
			this.later(
				6,
				() => this.serves(),
				() => !m.way.length
			);
			return;
		}
		const [dx, dz] = [to.x - m.x, to.z - m.z];
		const [far, goal] = [hypot(dx, dz), m.goal];
		Object.assign(m, { goal: { x: m.x, z: m.z }, yaw: Math.atan2(dx, -dz) });
		acts(m, 'throw', 0.8);
		const t = 0.55 + far * 0.06;
		this.later(0.5, () => {
			const from: Three = [
				m.x + (dx / far) * 0.45,
				floorAt(m.x, m.z) + 1.75,
				m.z + (dz / far) * 0.45
			];
			this.tosses(from, [to.x - to.side * 0.35, floorAt(to.x, to.z) + 1.2, to.z], t);
		});
		this.later(0.8, () => way(m, goal));
		this.later(0.3 + t, () => acts(to, 'catch', 0.7));
		this.later(0.5 + t, () => this.holds(to));
		this.later(1.5 + t, () => this.serves());
	}
	ends(who: Mate) {
		this.won = who;
		city.sound('cheer', { x: who.x, y: 1.6, z: who.z, loud: 0.8 });
		say(who === me ? 'You have won' : `${who.name} wins`, 6, this);
		for (const m of this.crew) acts(m, m === who || m.out ? 'cheer' : 'shake', 1.7);
		if (this.all.includes(me)) leaves(who);
		this.later(6, () => idles(this));
	}
	step() {
		const due = this.soon.filter(([t, , ready]) => city.time >= t || ready?.());
		this.soon = this.soon.filter((s) => !due.includes(s));
		for (const [, act] of due) act();
		if (this.holder) return;
		for (const m of fly(this.ball, this.wind)) this.hears(m);
		const { x, y, z } = this.ball;
		this.thing.move({ x, y, z });
	}
}
