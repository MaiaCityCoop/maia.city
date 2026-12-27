// The ball in play: whoever has it runs with it or plays it, the others chase, press or keep their
// shape; and the ball meets feet, heads, hands, posts and lines.
import { clamp, long } from './exact';
import { AHEAD, behind, fly, foresee, frame, R } from './flight';
import { type Game, type Player, REFEREE, type Team } from './game';
import { dead } from './restart';
import { HABITS } from './habits';
import { go, room, shape } from './shape';
import { think } from './think';
import { carryOut, keeper, meet, REACH, release, tackle } from './touch';

const path = new Float64Array(AHEAD * 3);
/** Tenths of a second by which the man a pass is meant for goes before the others. */
const EAGER = 7;

/** With the ball at his feet: every touch is a decision. */
function hold(g: Game, h: Player): void {
	const { ball } = g;
	const far = long(h.x - ball.x, h.z - ball.z);
	if (far > 2.6 || ball.y > 1.1) {
		g.holder = -1;
		g.pass = null;
		return;
	}
	const speed = long(ball.vx, ball.vz);
	h.tx = ball.x + ball.vx * 0.3;
	h.tz = ball.z + ball.vz * 0.3;
	h.pace = clamp(speed + far * 2.2 - 0.5, 1, h.top * 0.95);
	h.lx = h.x + ball.vx + (ball.x - h.x) * 2;
	h.lz = h.z + ball.vz + (ball.z - h.z) * 2;
	if (far > REACH || g.now < h.busy || ball.y > 0.5) return;
	const near = room(g, h.team as Team, h.x, h.z);
	const plan = think(g, h, near);
	if (plan.do !== 'dribble') {
		carryOut(g, h, plan);
		return;
	}
	const [dx, dz] = [plan.x - h.x, plan.z - h.z];
	const size = long(dx, dz) || 1;
	const turns = (dx * h.fx + dz * h.fz) / size;
	const wish = (near > 7 ? 5.4 : near > 3.5 ? 4.4 : 3.2) * (turns < 0 ? 0.55 : 1);
	// Never pushed so far ahead that he does not get there first.
	const fast = Math.min(wish, Math.max((h.vx * dx + h.vz * dz) / size, 0) + 1.8) + 0.9;
	ball.vx = (dx / size) * fast;
	ball.vz = (dz / size) * fast;
	ball.vy = 0;
	ball.spin = 0;
	g.act(h.id, 'dribble');
	g.last = h.id;
	h.busy = g.now + (near > 5 ? 0.62 : 0.42);
}

/** The first tenth of a second in which somebody can be where the ball is by then. */
function reaches(p: Player, now: number): number {
	const late = Math.max(p.down - now, 0) + 0.12;
	for (let i = 0; i < AHEAD; i++) {
		if (path[i * 3 + 1]! > 2.3) continue;
		const [dx, dz] = [path[i * 3]! - p.x - p.vx * 0.25, path[i * 3 + 2]! - p.z - p.vz * 0.25];
		if (long(dx, dz) - 0.55 < Math.max(i * 0.1 - late + 0.2, 0) * p.top * 0.86) return i;
	}
	return AHEAD;
}

/** A free ball: the nearest of both teams go for it, and the one it was meant for. */
function chase(g: Game, on: Set<number>): void {
	foresee(g.ball, path);
	// Whoever missed it, or kicked it, may have another go once it is slow or belongs to nobody.
	if (!g.pass || long(g.ball.vx, g.ball.vz) < 4) {
		g.tried.clear();
		if (g.pass && g.now - g.pass.at < 1.4) g.tried.add(g.pass.from);
	}
	const best = [
		[AHEAD + 1, -1],
		[AHEAD + 1, -1]
	] as [number, number][];
	for (const p of g.players) {
		if (p.id >= REFEREE) continue;
		const keeps = p.line === 'keeper';
		if (keeps && Math.abs(path[AHEAD * 3 - 3]!) < 34) continue;
		if (g.pass && g.pass.from === p.id && g.now - g.pass.at < 1.4) continue;
		let t = reaches(p, g.now) + (g.pass?.to === p.id ? -EAGER : 0) + (keeps ? 5 : 0);
		if (g.pass?.off[p.id]) t += 4;
		const own = best[p.team]!;
		if (t < own[0]) [own[0], own[1]] = [t, p.id];
	}
	for (const team of [0, 1] as const) {
		const [t, id] = best[team];
		if (id < 0) continue;
		const p = g.players[id]!;
		if (t > best[1 - team]![0] + 12 && g.team !== team) continue;
		on.add(id);
		// The one it was meant for was let in seven steps early above; he runs to where it comes down.
		const at = Math.min(Math.max(t + (g.pass?.to === id ? EAGER : 0), 0), AHEAD - 1) * 3;
		p.lx = g.ball.x;
		p.lz = g.ball.z;
		p.tx = path[at]!;
		p.tz = path[at + 2]!;
		const [far, time] = [long(p.tx - p.x, p.tz - p.z), Math.max(at / 30, 0.1)];
		// No faster than it takes, unless somebody else wants it too.
		const alone = best[1 - team]![0] > t + 9;
		p.pace = alone ? clamp((far / time) * 1.15, 1.2, p.top) : p.top;
	}
}

/** The nearest opponent of whoever has it goes at him; the keeper leaves his line if he must. */
function press(g: Game, h: Player, on: Set<number>): void {
	const { ball } = g;
	const d = g.dir((1 - h.team) as Team);
	let [first, near]: [Player | null, number] = [null, 1e6];
	for (const p of g.players) {
		if (p.id >= REFEREE || p.team === h.team || p.down > g.now) continue;
		const far =
			long(p.x - ball.x, p.z - ball.z) * (p.x * d > ball.x * d ? 1.35 : 1) +
			(p.line === 'keeper' ? 7 : 0);
		if (far < near) [first, near] = [p, far];
	}
	if (!first) return;
	const p = first;
	const deep = ball.x * d;
	const far = long(p.x - ball.x, p.z - ball.z);
	// Far up the pitch the last line is let play, unless it dawdles.
	if (deep > 24 && far > 9) return;
	on.add(p.id);
	const [gx, gz] = [-52.5 * d - ball.x, -ball.z];
	const size = long(gx, gz) || 1;
	const off = far > 2.4 ? 1.1 : 0.55;
	p.tx = ball.x + ball.vx * 0.35 + (gx / size) * off;
	p.tz = ball.z + ball.vz * 0.35 + (gz / size) * off;
	p.lx = ball.x;
	p.lz = ball.z;
	p.pace =
		far > 9 ? p.top * 0.82 : far > 3 ? p.top * 0.95 : clamp(long(h.vx, h.vz) + 1.6, 2, p.top);
	if (far > 1.35 || g.now < p.calm || p.busy > g.now || g.hands >= 0) return;
	// Before the own goal nobody is let past.
	const danger = clamp((-deep - 16) / 20, 0, 1);
	if (!g.dice.chance(HABITS.tackle.tries * (1 + HABITS.tackle.danger * danger))) return;
	const told = g.told.length;
	tackle(g, p, h);
	if (g.told.length > told) foul(g, h);
}

function foul(g: Game, h: Player): void {
	const d = g.dir(h.team as Team);
	const [u, v] = [h.x * d, h.z];
	const inBox = u > 36 && Math.abs(v) < 20.16;
	if (inBox && g.dice.chance(0.22)) dead(g, 'penalty', h.team as Team, 41.5 * d, 0);
	else if (inBox) dead(g, 'freekick', h.team as Team, 35 * d, v > 0 ? 21 : -21);
	else dead(g, 'freekick', h.team as Team, h.x, clamp(h.z, -33, 33));
	if (g.dice.chance(0.17)) g.tell('card', h.team as Team);
}

export function live(g: Game): void {
	const on = new Set<number>();
	const h = g.holder >= 0 ? g.players[g.holder]! : null;
	if (h) on.add(h.id);
	if (h && g.hands === h.id) {
		const d = g.dir(h.team as Team);
		go(h, -39 * d, h.z * 0.7, 2.2);
		h.lx = h.x + d * 20;
		h.lz = h.z;
		if (g.now > h.busy && h.down < g.now) release(g, h);
	} else if (h) {
		hold(g, h);
		if (g.holder >= 0) press(g, h, on);
	}
	if (g.restart) return;
	if (g.holder < 0) chase(g, on);
	shape(g, on);
	for (const k of [g.players[0]!, g.players[11]!]) comes(g, k, on);
}

/** A keeper leaves his line for a ball only he can get. */
function comes(g: Game, k: Player, on: Set<number>): void {
	const { ball } = g;
	const d = g.dir(k.team as Team);
	if (g.holder < 0 || g.team === k.team || on.has(k.id)) return;
	const [u, v] = [ball.x * d, ball.z];
	const far = long(k.x - ball.x, k.z - ball.z);
	if (u > -34 || Math.abs(v) > 16) return;
	const h = g.players[g.holder]!;
	if (room(g, h.team as Team, ball.x - d * 1.5, ball.z) < 3.5 || far > 15) return;
	k.tx = ball.x;
	k.tz = ball.z;
	k.pace = k.top * 0.9;
}

/** Shortest way from a body to the piece of the ball's way flown in this step. */
function passed(p: Player, ax: number, az: number, bx: number, bz: number): [number, number] {
	const [dx, dz] = [bx - ax, bz - az];
	const size = dx * dx + dz * dz;
	const t = size > 1e-6 ? clamp(((p.x - ax) * dx + (p.z - az) * dz) / size, 0, 1) : 1;
	return [long(ax + dx * t - p.x, az + dz * t - p.z), t];
}

/** Whether somebody plays the ball in this step; offside is blown here. */
function contact(g: Game, ax: number, ay: number, az: number): void {
	const { ball } = g;
	let [who, near, at]: [Player | null, number, number] = [null, REACH, 1];
	for (const p of g.players) {
		if (p.id >= REFEREE || g.tried.has(p.id) || p.busy > g.now || p.down > g.now) continue;
		const [far, t] = passed(p, ax, az, ball.x, ball.z);
		const y = ay + (ball.y - ay) * t;
		const reach = y > 1.25 ? 0.6 : REACH;
		if (y > 2.45 || far > reach || far - (g.pass?.to === p.id ? 0.2 : 0) > near) continue;
		[who, near, at] = [p, far, t];
	}
	if (!who) return;
	g.tried.add(who.id);
	const kept = { x: ball.x, y: ball.y, z: ball.z };
	ball.x = ax + (ball.x - ax) * at;
	ball.y = ay + (ball.y - ay) * at;
	ball.z = az + (ball.z - az) * at;
	const off = g.pass?.off[who.id];
	if (!meet(g, who)) Object.assign(ball, kept);
	else if (off) {
		g.tell('offside', (1 - who.team) as Team, who.x, who.z);
		dead(g, 'freekick', (1 - who.team) as Team, who.x, clamp(who.z, -33, 33));
	}
}

function lines(g: Game): void {
	const { ball } = g;
	const by = g.players[g.last]!.team as Team;
	if (Math.abs(ball.z) > 34 + R) {
		const z = ball.z > 0 ? 34 : -34;
		g.tell('throwin', (1 - by) as Team, ball.x, z);
		dead(g, 'throwin', (1 - by) as Team, clamp(ball.x, -51, 51), z);
		return;
	}
	if (Math.abs(ball.x) <= 52.5 + R) return;
	const east = ball.x > 0;
	const team: Team = g.dir(0) > 0 === east ? 0 : 1;
	if (Math.abs(ball.z) < 3.66 && ball.y < 2.44) {
		g.inNet = true;
		g.tell('goal', team);
		const own = g.pass ? g.players[g.pass.from]! : g.players[g.last]!;
		const who = own.team === team ? own.id : g.players[team * 11 + 9]!.id;
		g.joy = { who, until: g.now + 27 };
		g.act(who, 'joy');
		g.pass = null;
		g.holder = -1;
		return;
	}
	const side = ball.z > 0 ? 1 : -1;
	if (g.pass?.shot && by === team && Math.abs(ball.z) < 8) g.tell('chance', team);
	if (by === team) {
		g.tell('goalkick', (1 - team) as Team);
		dead(g, 'goalkick', (1 - team) as Team, (east ? 1 : -1) * 47.2, side * 6);
	} else {
		g.tell('corner', team);
		dead(g, 'corner', team, (east ? 1 : -1) * 52.1, side * 33.6);
	}
}

/** The ball for a tenth of a second, in two steps; `seen` writes each of them down. */
export function roll(g: Game, playing: boolean, seen: () => void): void {
	for (let i = 0; i < 2; i++) {
		const { ball } = g;
		if (g.hands >= 0) {
			const p = g.players[g.hands]!;
			Object.assign(ball, { x: p.x + p.fx * 0.36, y: 1.12, z: p.z + p.fz * 0.36 });
			Object.assign(ball, { vx: p.vx, vy: 0, vz: p.vz, spin: 0 });
			g.tick();
			seen();
			continue;
		}
		const from = { x: ball.x, y: ball.y, z: ball.z };
		fly(ball);
		if (frame(ball, from) && playing) {
			g.tell('post', g.team);
			g.tried.clear();
		}
		if (playing && !g.restart && !g.joy) {
			const live_ = () => !g.restart && !g.joy && g.hands < 0;
			if (g.holder < 0 || g.players[g.holder]!.line !== 'keeper')
				for (const k of [g.players[0]!, g.players[11]!])
					if (live_() && k.down < g.now && g.holder !== k.id && keeper(g, k)) break;
			if (live_() && g.holder < 0) contact(g, from.x, from.y, from.z);
			if (live_()) lines(g);
		}
		if (Math.abs(ball.x) > 52.6 || Math.abs(ball.z) > 34.2) behind(ball, g.inNet);
		g.tick();
		seen();
	}
}
