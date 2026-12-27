// Every way the ball is touched: passes, shots, headers, first touches, tackles, the keeper's
// hands. Nothing else ever moves it.
import { clamp, long, mix } from './exact';
import { foresee, lob, paceFor, R } from './flight';
import { type Game, type Player, REFEREE, type Team, type Touch } from './game';
import { HABITS } from './habits';
import { room } from './shape';
import { type Plan, shotAt } from './think';

/** Metres from the middle of a body to a ball its foot can play. */
export const REACH = 0.72;
const HEAD = 2.45;

/** The ball leaves somebody: from now on it belongs to nobody. */
export function sent(g: Game, p: Player, what: Touch, to = -1, shot = false): void {
	const d = g.dir(p.team as Team);
	const line = g.offside(p.team as Team);
	const free = g.restart && g.restart.kind !== 'freekick';
	const off = g.players.map(
		(o) => !free && o.team === p.team && o.id < REFEREE && o !== p && o.x * d > line + 0.25
	);
	g.act(p.id, what);
	g.pass = { from: p.id, to, at: g.now, off, shot };
	g.tried.clear();
	g.tried.add(p.id);
	g.holder = -1;
	g.hands = -1;
	g.last = p.id;
	g.team = p.team;
	p.busy = g.now + 0.55;
}

/** Turns a flat velocity a little: how a kick goes astray. */
function astray(g: Game, p: Player, much: number): void {
	const a = g.dice.about() * much * (1.35 - p.skill);
	const { vx, vz } = g.ball;
	g.ball.vx = vx - vz * a;
	g.ball.vz = vz + vx * a;
}

export function carryOut(g: Game, p: Player, plan: Plan): void {
	const { ball, dice } = g;
	const d = g.dir(p.team as Team);
	if (plan.do === 'shot') {
		shotAt(g, p);
		sent(g, p, 'shot', -1, true);
		return;
	}
	if (plan.do === 'clear') {
		const x = p.x + d * dice.within(24, 42);
		const z = clamp(p.z + dice.within(-14, 14), -31, 31);
		Object.assign(ball, lob(ball, x, z, R, dice.within(1.9, 2.7)));
		sent(g, p, 'long');
		return;
	}
	if (plan.do === 'dribble') return;
	const far = long(plan.x - ball.x, plan.z - ball.z);
	if (plan.do === 'pass') {
		const v = paceFor(far, dice.within(4.6, 6.4));
		ball.vx = ((plan.x - ball.x) / far) * v;
		ball.vz = ((plan.z - ball.z) / far) * v;
		ball.vy = dice.chance(0.2) ? dice.within(0.6, 1.8) : 0;
		astray(g, p, 0.022);
	} else {
		const cross = plan.do === 'cross';
		const time = cross ? 0.75 + far * 0.026 : plan.time;
		const y = cross ? dice.within(1.5, 2.2) : R;
		Object.assign(ball, lob(ball, plan.x, plan.z, y, time, dice.about() * 0.05));
		astray(g, p, 0.03);
	}
	sent(g, p, plan.do, plan.to.id);
}

/** Offside is blown when somebody who stood there plays the ball. */
function flagged(g: Game, p: Player): boolean {
	return !!g.pass?.off[p.id];
}

/** Takes the ball: the first touch goes where there is room. */
function control(g: Game, p: Player, what: Touch): void {
	const { ball } = g;
	const d = g.dir(p.team as Team);
	const near = room(g, p.team as Team, p.x, p.z);
	let [x, z] = [d, 0];
	if (near < 4) {
		// Away from whoever comes.
		for (const o of g.players) {
			if (o.team === p.team || o.id >= REFEREE) continue;
			const [a, b] = [p.x - o.x, p.z - o.z];
			const far = long(a, b);
			if (far < 5) {
				x += (a / (far + 0.1)) * (1.6 - far * 0.3);
				z += (b / (far + 0.1)) * (1.6 - far * 0.3);
			}
		}
	}
	x += p.fx * 0.7;
	z += p.fz * 0.7;
	const size = long(x, z) || 1;
	// Only as far ahead as he is going that way himself, or it runs off his foot.
	const fast = clamp(((p.vx * x + p.vz * z) / size) * 0.85 + 0.6, 0.6, 4.5);
	ball.vx = (x / size) * fast;
	ball.vz = (z / size) * fast;
	ball.vy = ball.y > 0.5 ? 0.4 : 0;
	ball.spin = 0;
	g.act(p.id, what);
	g.holder = p.id;
	g.last = p.id;
	g.team = p.team;
	g.pass = null;
	p.busy = g.now + 0.42;
	p.dash = 0;
}

function headed(g: Game, p: Player): void {
	const { ball, dice } = g;
	const d = g.dir(p.team as Team);
	const [u, v] = [p.x * d, p.z * d];
	if (u > 39 && Math.abs(v) < 13) {
		shotAt(g, p, 0.58);
		sent(g, p, 'header', -1, true);
		return;
	}
	// To the best placed man near by, or simply far away from the own goal.
	let [to, best]: [Player | null, number] = [null, u < -25 ? 7 : 3.5];
	for (const m of g.players) {
		if (m.team !== p.team || m === p || m.id >= REFEREE) continue;
		const far = long(m.x - p.x, m.z - p.z);
		if (far < 4 || far > 17) continue;
		const free = room(g, p.team as Team, m.x, m.z) + (m.x - p.x) * d * 0.12;
		if (free > best) [to, best] = [m, free];
	}
	const x = to ? to.x + to.vx * 0.6 : p.x + d * dice.within(11, 18);
	const z = to ? to.z + to.vz * 0.6 : clamp(p.z + dice.within(-9, 9) + (p.z > 0 ? 3 : -3), -36, 36);
	Object.assign(ball, lob(ball, x, z, to ? 0.3 : R, to ? 0.75 : 1.25));
	sent(g, p, 'header', to?.id ?? -1);
}

/** The ball comes to somebody who can reach it. True when he played it. */
export function meet(g: Game, p: Player): boolean {
	const { ball, dice, pass } = g;
	const speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy + ball.vz * ball.vz);
	const mine = pass?.to === p.id;
	const own = g.team === p.team;
	if (flagged(g, p)) {
		g.act(p.id, 'trap');
		return true;
	}
	if (ball.y > 1.25) {
		if (ball.y > HEAD) return false;
		headed(g, p);
		return true;
	}
	// A hard ball is not simply stopped: an opponent gets a leg in the way or misses it.
	const { cuts } = HABITS;
	const sure = mine
		? 1.12 - speed * 0.012
		: own
			? 0.95 - speed * 0.02
			: cuts.sure - speed * cuts.speed;
	if (!dice.chance(clamp(sure, 0.08, 1))) {
		if (dice.chance(own ? 0.15 : cuts.shin)) {
			// Off the shin: slower, somewhere else.
			const k = dice.within(0.2, 0.5);
			const a = dice.about();
			const { vx, vz } = ball;
			ball.vx = (vx * 0.4 - vz * a) * k;
			ball.vz = (vz * 0.4 + vx * a) * k;
			ball.vy = dice.within(0.4, 3.4);
			const shot = pass?.shot;
			g.act(p.id, 'block');
			g.last = p.id;
			g.tried.add(p.id);
			if (shot) g.tell('chance', (1 - p.team) as Team);
			g.pass = null;
			p.busy = g.now + 0.5;
			return true;
		}
		return false;
	}
	control(g, p, ball.y > 0.75 ? 'chest' : 'trap');
	return true;
}

/** Somebody goes for the ball at another's feet. */
export function tackle(g: Game, p: Player, h: Player): void {
	const { ball, dice } = g;
	p.calm = g.now + dice.within(1.1, 2.1);
	const slide = long(p.vx, p.vz) > 4.6 && dice.chance(0.55);
	const far = long(p.x - ball.x, p.z - ball.z);
	const exposed = clamp(long(h.x - ball.x, h.z - ball.z) - 0.3, 0, 0.8);
	const wins = HABITS.tackle.wins + 0.4 * exposed + 0.15 * (p.skill - h.skill) - 0.12 * far;
	const roll = dice.next();
	if (roll < wins) {
		const d = g.dir(p.team as Team);
		const [x, z] = [ball.x - p.x + d * 0.4, ball.z - p.z + dice.about() * 0.5];
		const size = long(x, z) || 1;
		const v = slide ? dice.within(5, 10) : dice.within(1.8, 4.2);
		Object.assign(ball, { vx: (x / size) * v, vz: (z / size) * v, vy: slide ? 0.8 : 0 });
		g.act(p.id, slide ? 'slide' : 'tackle');
		g.last = p.id;
		g.team = p.team;
		g.pass = null;
		g.holder = slide ? -1 : p.id;
		h.busy = g.now + 0.7;
		h.calm = g.now + 0.9;
		p.busy = g.now + (slide ? 1.1 : 0.4);
		if (slide) p.down = g.now + 1.15;
		if (slide && dice.chance(0.5)) falls(g, h);
		return;
	}
	if (roll > 1 - HABITS.tackle.foul) {
		if (slide) {
			g.act(p.id, 'slide');
			p.down = g.now + 1.15;
		} else g.act(p.id, 'tackle');
		falls(g, h);
		g.tell('foul', h.team as Team, h.x, h.z);
		return;
	}
	if (slide) {
		g.act(p.id, 'slide');
		p.down = g.now + 1.15;
	}
}
function falls(g: Game, p: Player): void {
	const long_ = g.dice.within(1.7, 3);
	p.down = g.now + long_;
	g.act(p.id, 'fall');
	// Of a fall one wants to know how long somebody lies there, not where the ball goes.
	g.acts[g.acts.length - 1]!.vx = long_;
}

const path = new Float64Array(42 * 3);
/** Where and when a shot crosses the keeper's plane, if it goes at the goal. */
function coming(g: Game, k: Player): { time: number; y: number; z: number } | null {
	const { ball } = g;
	const d = g.dir(k.team as Team);
	if (ball.vx * d > -6) return null;
	foresee(ball, path);
	for (let i = 1; i < 26; i++) {
		if (path[i * 3]! * d > k.x * d - 0.15) continue;
		const [y, z] = [path[i * 3 + 1]!, path[i * 3 + 2]!];
		return Math.abs(z) < 5.2 && y < 3.2 ? { time: i * 0.1, y, z } : null;
	}
	return null;
}

/** The keeper sees it coming, steps across and dives. Whether he gets there is known only then. */
export function keeper(g: Game, k: Player): boolean {
	const { ball, dice, pass } = g;
	const far = long(k.x - ball.x, k.z - ball.z);
	const shot = coming(g, k);
	if (shot && g.team !== k.team) {
		k.pace = 5.2;
		k.tx = k.x;
		const off = shot.z - k.z;
		k.tz = k.z + Math.sign(off) * Math.max(Math.abs(off) - 1.05, 0);
	}
	const reach = shot ? 2.25 : 1.05;
	const passes = Math.abs(ball.x - k.x) < 0.75;
	if (!passes || far > reach || ball.y > 2.65 || g.tried.has(k.id) || k.busy > g.now) return false;
	g.tried.add(k.id);
	const speed = long(ball.vx, ball.vz);
	const time = pass ? g.now - pass.at : 1;
	const sure =
		HABITS.save -
		0.12 * Math.max(far - 0.9, 0) -
		0.011 * Math.max(speed - 17, 0) -
		0.14 / (1 + time * 3);
	if (g.team === k.team && speed < 9 && ball.y < 1) {
		control(g, k, 'trap');
		return true;
	}
	if (!dice.chance(clamp(sure, 0.1, 0.97))) {
		if (shot) g.act(k.id, 'save');
		return false;
	}
	if (shot && pass?.shot) g.tell('save', g.team);
	if (speed < 19 && far < 1.5 && dice.chance(0.8)) {
		g.act(k.id, 'catch');
		g.hands = g.holder = g.last = k.id;
		g.team = k.team;
		g.pass = null;
		k.busy = g.now + dice.within(3, 6.5);
		if (far > 0.8) k.down = g.now + 1.4;
		return true;
	}
	// Past the post, or over the bar.
	const d = g.dir(k.team as Team);
	const side = ball.z > k.z ? 1 : -1;
	const wide = dice.chance(HABITS.turned);
	Object.assign(ball, {
		vx: d * (wide ? -dice.within(2, 5) : dice.within(1.5, 5)),
		vz: side * dice.within(5, 9.5),
		vy: dice.within(0.5, 4),
		spin: 0
	});
	if (Math.abs(ball.x) > 52.2) ball.x = 52.1 * Math.sign(ball.x);
	g.act(k.id, 'save');
	g.last = k.id;
	g.pass = null;
	k.down = g.now + 1.5;
	k.busy = g.now + 1.5;
	return true;
}

/** Out of his hands: rolled or thrown to somebody free, or kicked far up the pitch. */
export function release(g: Game, k: Player): void {
	const { ball, dice } = g;
	const d = g.dir(k.team as Team);
	let [to, best]: [Player | null, number] = [null, 8.5];
	for (const m of g.players) {
		if (m.team !== k.team || m.id >= REFEREE || m === k) continue;
		const far = long(m.x - k.x, m.z - k.z);
		const free = room(g, k.team as Team, m.x, m.z);
		if (far > 11 && far < 34 && free > best) [to, best] = [m, free];
	}
	if (to && dice.chance(0.66)) {
		const far = long(to.x - ball.x, to.z - ball.z);
		ball.y = 1.75;
		Object.assign(ball, lob(ball, to.x + to.vx * 0.5, to.z + to.vz * 0.5, 0.2, 0.5 + far * 0.035));
		sent(g, k, 'throw', to.id);
		return;
	}
	ball.y = 0.55;
	ball.x = k.x + k.fx * 0.55;
	ball.z = k.z + k.fz * 0.55;
	const z = clamp(mix(k.z, dice.within(-22, 22), 0.9), -26, 26);
	Object.assign(ball, lob(ball, k.x + d * dice.within(46, 60), z, R, dice.within(2.6, 3.3)));
	sent(g, k, 'punt');
}
