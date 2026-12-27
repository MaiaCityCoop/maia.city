// What the friends do: who goes for the ball, who stays back, when somebody shoots or passes.
import {
	GOAL,
	OURS,
	R,
	RUN,
	X,
	Z,
	all,
	b,
	bodies,
	clamp,
	court,
	dice,
	ease,
	far,
	fly,
	friends,
	hear,
	round,
	score,
	street
} from './ball';
import { city } from '../../../modules/door/script';
import { type Friend, game, type Kicker, type Plan, type Spot } from './state';

export const ahead = (o: Kicker) => [Math.sin(o.yaw), -Math.cos(o.yaw)];

/** Whoever has it pushes it along in front of their feet. */
function led(own: Kicker) {
	const [fx, fz] = ahead(own);
	const pace = Math.hypot(own.vx, own.vz);
	const touch = 0.1 * pace * 0.25 * (1 + Math.sin(city.time * 8));
	// You see it only if it rolls well ahead: eyes look over a ball that lies at one's own feet.
	const reach = (own.you ? 1.65 : 0.48) + touch;
	const [tx, tz] = [own.x + fx * reach, own.z + fz * reach];
	const [dx, dz] = [clamp(tx, -X, X) - b.x, clamp(tz, -Z, Z) - b.z];
	const k = Math.min(11, 9 / Math.max(Math.hypot(dx, dz), 0.01));
	[b.vx, b.vz] = [own.vx * 0.4 + dx * k, own.vz * 0.4 + dz * k];
	if (b.y < R + 0.05) [b.wx, b.wz] = [b.vz / R, -b.vx / R];
	// Nobody runs through anybody: a ball that is led into a foot stays there.
	const foot = foes(own).find((f) => f.cool <= 0 && far(f, b) < 0.52);
	if (foot && city.chance() < 0.3) {
		own.cool = 0.6;
		[game.own, game.last, foot.held] = [foot, foot, 0];
		hear('kick', 0.35);
	} else if (Math.hypot(dx, dz) > (own.you ? 2.1 : 1.5)) game.own = null;
}

export function rolls(dt: number) {
	const [wasX, wasY, wasZ] = [b.x, b.y, b.z];
	if (game.own) led(game.own);
	fly(dt);
	if (b.out) street(dt, wasX, wasZ);
	else {
		court(dt, wasX, wasY);
		const { own } = game;
		// Nobody leads it through somebody else's legs: there it is loose for whoever is quicker.
		const met = bodies(own);
		if (own && met) [game.own, game.last, own.cool] = [null, met, 0.3];
		// Nor through their own, when they turn round with it.
		const d = own ? far(own, b) : 1;
		if (own && d < 0.3 && d > 1e-3)
			[b.x, b.z] = [0, 1].map(
				(i) => (i ? own.z : own.x) + ((i ? b.z - own.z : b.x - own.x) / d) * 0.3
			);
	}
}

/** Kicks: which way, how hard, how steep, and a little spin for the curve. */
export function kicks(o: Kicker, dx: number, dz: number, speed: number, up: number, curl = 0) {
	const long = Math.hypot(dx, dz) || 1;
	const flat = Math.sqrt(Math.max(speed * speed - up * up, 1));
	[b.vx, b.vy, b.vz] = [(dx / long) * flat, up, (dz / long) * flat];
	// Struck low it spins back, struck at the side it bends.
	const back = Math.min(up * 3, 12);
	[b.wx, b.wy, b.wz] = [(-dz / long) * back, curl, (dx / long) * back];
	[game.own, game.last, o.cool, o.plan] = [null, o, 0.45, null];
	if (o.you) fed = city.time;
	hear('kick', 0.25 + speed * 0.045, 1.1 - speed * 0.015);
}
/** A friend swings the leg first; the foot meets the ball a moment later. */
function plans(o: Friend, plan: Omit<Plan, 'at'>) {
	const pace = 1.7;
	o.plan = { ...plan, at: city.time + city.when.kick / pace };
	o.p.act('kick', pace);
}

/** A ball that is jammed between a post and feet: after some seconds somebody hooks it out. */
const jam = { x: 0, z: 0, since: 0 };
export function frees(dt: number) {
	jam.since += dt;
	if (far(jam, b) > 0.6) Object.assign(jam, { x: b.x, z: b.z, since: 0 });
	if (jam.since < 4) return;
	jam.since = 0;
	const by = nearest(friends, b);
	if (by && far(by, b) < 1.5) kicks(by, -b.x + dice(1), -b.z, 8.8, 6.4);
}

export const mates = (o: Kicker) => all.filter((m) => m !== o && m.side === o.side);
const foes = (o: { side: number }) => all.filter((m) => m.side !== o.side);
export const nearest = <T extends Spot>(list: readonly T[], at: Spot) =>
	list.reduce<T | null>((a, c) => (a && far(a, at) <= far(c, at) ? a : c), null);
/** How much room a line leaves to the nearest foe beside it. */
function lane(o: Spot & { side: number }, x: number, z: number) {
	const [dx, dz] = [x - o.x, z - o.z];
	const long = Math.hypot(dx, dz) || 1;
	let room = 9;
	for (const f of foes(o)) {
		const u = clamp(((f.x - o.x) * dx + (f.z - o.z) * dz) / long, 0, long);
		if (u > 0.3)
			room = Math.min(room, Math.hypot(f.x - o.x - (dx * u) / long, f.z - o.z - (dz * u) / long));
	}
	return room;
}
function passes(o: Friend, m: Kicker) {
	const lead = 0.35;
	const [x, z] = [m.x + m.vx * lead, m.z + m.vz * lead];
	const long = Math.hypot(x - o.x, z - o.z);
	plans(o, {
		dx: x - o.x + dice(0.25),
		dz: z - o.z + dice(0.25),
		speed: 4.4 + long * 0.7,
		up: 0.4
	});
}

/** Goals by which a side leads in a match. */
const leading = (side: number) => (game.mode === 'play' ? (score[1] - score[0]) * side : 0);

/** When you last had the ball. */
let fed = 0;

/** The one with the ball: shoot, pass or go on. */
function leads(o: Friend) {
	o.held += 1;
	const gate = o.side * GOAL.z;
	const long = Math.hypot(o.x, gate - o.z);
	const foe = nearest(foes(o), o);
	const pressed = foe && far(foe, o) < 1.25;
	const corner = (o.x > 0 ? -1 : 1) * (0.45 + city.chance() * 0.5);
	const open = lane(o, corner, gate);
	if (game.call > 0 && o.side === OURS && game.you) return passes(o, game.you);
	const eager = (open > 0.45 ? 0.3 : 0.05) * clamp((7.5 - long) / 3.5, 0, 1.4);
	// Whoever is two goals ahead takes it easier: it is a game among friends.
	const calm = leading(o.side) > 0;
	// Your own side leaves the goals to you, the more so when you only stand about: it is your match.
	// The others try harder when you are ahead.
	const tries = 2.6 + 0.4 * Math.max(-leading(o.side), 0);
	const ours = city.time - fed < 12 ? 0.45 : 0.08;
	const mood = !game.you ? 1 : o.side === OURS ? ours : tries;
	if (o.held > 2 && city.chance() < eager * mood * (calm ? 0.55 : 1)) {
		const speed = 8.5 + city.chance() * 4;
		const aim = { dx: corner - o.x + dice(0.12 * long), dz: gate - o.z };
		return plans(o, { ...aim, speed, up: 0.6 + city.chance() * 2.6, curl: dice(18) });
	}
	const best = mates(o)
		.map((m) => ({ m, good: lane(o, m.x, m.z) + (m.z - o.z) * o.side * 0.16 - far(m, o) * 0.05 }))
		.sort((a, c) => c.good - a.good)[0];
	if (best?.good > 0.5 && (pressed ? city.chance() < 0.34 : o.held > 14 && city.chance() < 0.2))
		return passes(o, best.m);
	const away = pressed ? clamp(o.x - foe.x, -1, 1) * 1.6 || 1.2 : 0;
	o.to = { x: clamp(o.x * 0.6 + away * 1.4, -3.6, 3.6), z: gate - o.side * 1.9, fast: 0.78 };
}

/** What one does without the ball: go for it, stay back, or run free. */
export function thinks(o: Friend) {
	const { own } = game;
	if (own === o) return leads(o);
	o.held = 0;
	const [home, ours] = [-o.side * GOAL.z, own?.side === o.side];
	const soon = { x: b.x + b.vx * 0.3, z: clamp(b.z + b.vz * 0.3, -6, 6) };
	const team = [o, ...mates(o)].filter((m) => m !== own);
	const first = ours ? null : nearest(team, soon);
	const rest = team.filter((m) => m !== first && !m.you);
	const back = rest.reduce<Kicker | null>(
		(a, c) => (!a || c.z * o.side < a.z * o.side ? c : a),
		null
	);
	// Near one's own goal a second one goes at it too; and unless they lead by two, a second one
	// comes at you wherever you have it. Whoever stands in the goal stays there.
	const danger = !ours && (home - b.z) * -o.side < 5.2 && far(o, soon) < 2.2;
	const press = leading(o.side) <= 1 && far(o, soon) < 4;
	const second = !!own?.you && back !== o && (danger || press);
	if (first === o || (first?.you && far(o, soon) < 1.6 && back !== o) || second) {
		o.to = { ...soon, fast: 1 };
		// You push it farther ahead than they do, and so they get at it more easily.
		const robs = own && own.side !== o.side && far(o, b) < (own.you ? 1.15 : 0.75) && o.cool <= 0;
		if (robs && city.chance() < (own.you ? 1 : 0.2)) {
			const [dx, dz] = [b.x - own.x + dice(0.6), b.z - own.z + dice(0.6)];
			own.cool = 0.7;
			o.p.act('kick', 1.9);
			kicks(o, dx, dz, 3.4, 0.3);
		}
		return;
	}
	if (back === o) {
		// In the line from the ball to the middle of the goal, a step or two before it; and where a
		// ball that is already on its way will pass, as far as legs carry one there.
		// When you come with it they step out farther, and the goal behind them gets smaller.
		const long = far(b, { x: 0, z: home });
		const out =
			Math.min(own?.you && !ours ? 1.9 : 1.1, Math.max(long - 0.9, 0.6)) / Math.max(long, 1.1);
		const soon = (o.z - b.z) / (b.vz || 1);
		const comes = !own && b.vz * -o.side > 4 && soon > 0 && soon < 1;
		const x = comes ? clamp(b.x + b.vx * soon, -1.3, 1.3) : b.x * out;
		// Against you they throw themselves at it.
		const leap = game.you && o.side !== OURS ? 1.7 : 1.1;
		o.to = { x, z: comes ? o.z : home + (b.z - home) * out, fast: comes ? leap : 0.95 };
	} else {
		const wide = b.x > 0 ? -2.7 : 2.7;
		const deep = clamp(b.z + o.side * (ours ? 2.4 : -0.8), -4.2, 4.2);
		o.to = { x: wide + Math.sin(city.time * 0.7 + o.id) * 0.7, z: deep, fast: 0.8 };
	}
}

/** Feet: up to speed within a few steps, round each other, never through a goal or the net. */
export function walks(o: Friend, dt: number) {
	o.cool = Math.max(o.cool - dt, 0);
	const { x, z, fast = 0.5, yaw } = o.to;
	const [dx, dz] = [x - o.x, z - o.z];
	const long = Math.hypot(dx, dz);
	// Whoever is behind in a match with you runs a little faster for it.
	const keen = game.you && o.side !== OURS ? 1 + 0.07 * Math.max(-leading(o.side), 0) : 1;
	const top = RUN * fast * keen * (game.own === o ? 0.86 : 1);
	const pace = long < 0.18 ? 0 : Math.min(top, long * 3.2);
	let [gx, gz] = [(dx / (long || 1)) * pace, (dz / (long || 1)) * pace];
	for (const m of all) {
		const d = far(m, o);
		if (m === o || d > 0.8 || d < 1e-3) continue;
		gx += ((o.x - m.x) / d) * (0.8 - d) * 6;
		gz += ((o.z - m.z) / d) * (0.8 - d) * 6;
	}
	o.vx = ease(o.vx, gx, 11 * dt);
	o.vz = ease(o.vz, gz, 11 * dt);
	o.x += o.vx * dt;
	o.z += o.vz * dt;
	// Shoulders: two never stand in one place, however much both want the ball.
	for (const m of all) {
		const [ax, az] = [o.x - m.x, o.z - m.z];
		const d = Math.hypot(ax, az);
		if (m === o || d >= 0.46) continue;
		const by = (0.46 - d) / Math.max(d, 0.01);
		o.x += ax * by || by;
		o.z += az * by;
	}
	o.x = clamp(o.x, -4.4, 4.4);
	o.z = clamp(o.z, -6.2, 6.2);
	if (Math.abs(o.x) < GOAL.wide + 0.3) o.z = clamp(o.z, -GOAL.z + 0.3, GOAL.z - 0.3);
	const now = Math.hypot(o.vx, o.vz);
	const wants = yaw ?? (now > 0.7 ? Math.atan2(o.vx, -o.vz) : Math.atan2(b.x - o.x, o.z - b.z));
	o.yaw += clamp(round(wants - o.yaw), -9 * dt, 9 * dt);
	const clip = now > 2.2 ? 'run' : now > 0.25 ? 'walk' : (o.rest ?? 'ready');
	if (clip !== o.clip) o.p.act((o.clip = clip));
	o.p.stand({ x: o.x, y: 0, z: o.z, yaw: o.yaw });
}

/** Takes the ball when it is slow enough to be taken. */
export function takes() {
	if (game.own || b.out || b.y > 0.9) return;
	for (const o of all) {
		const [fx, fz] = ahead(o);
		const d = Math.hypot(b.x - o.x - fx * 0.3, b.z - o.z - fz * 0.3);
		const quick = Math.hypot(b.vx - o.vx, b.vz - o.vz);
		// You see less of your own feet than they do of theirs, so yours reach a little farther.
		if (o.cool > 0 || d > (o.you ? 0.62 : 0.5) || quick > (o.you ? 9.5 : 8.5)) continue;
		[game.own, game.last, o.held] = [o, o, 0];
		return;
	}
}
