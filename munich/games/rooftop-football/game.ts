// The match and what goes on around it: kick-off, goals, your own feet, the ball in the street.
import {
	FIRST,
	LONG,
	OURS,
	R,
	START,
	THEIRS,
	Z,
	b,
	becomes,
	clamp,
	dice,
	far,
	friends,
	hear,
	here,
	round,
	score
} from './parts/ball';
import { ahead, frees, kicks, mates, nearest, rolls, takes, thinks, walks } from './parts/friends';
import { city, type Piece, play, type Player, type V3 } from '../../modules/door/script';
import { game, type Kicker, type You } from './parts/state';

/** Everybody back to their places, the ball in the middle for the side that has it now. */
function lines(side: number, seconds: number) {
	becomes('line');
	[game.still, game.starts] = [seconds, side];
	for (const o of friends) o.rest = undefined;
	[game.own, game.call, game.power, game.charging] = [null, 0, 0, false];
	Object.assign(b, { x: 0, y: R, z: 0, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, out: false });
	b.scored = 0;
	friends.forEach((o, i) => {
		const { x, z } = START[i];
		const near = i === (side === OURS ? 0 : 3) ? 0.45 : 1;
		o.to = { x: x * near, z: z * near, fast: 1, yaw: o.side === OURS ? 0 : Math.PI };
		o.plan = null;
	});
}

/** The next ball out of the bag, thrown in from the bench. */
function next() {
	Object.assign(b, { x: -3.4, y: 1.3, z: -5.9, vx: 2.2, vy: 1.6, vz: 4, out: false, scored: 0 });
	[game.own, game.last] = [null, null];
	for (const o of friends) o.rest = undefined;
	becomes(game.you ? 'play' : 'idle');
	game.over = 45 + city.chance() * 50;
}

/** Over the net and down: aimed at the street in front of the house, where people walk. */
function lobs(o: Kicker) {
	const [x, z] = [dice(3), 11 + city.chance() * 5];
	const up = 11.5 + city.chance();
	kicks(o, x - o.x, z - o.z, Math.hypot(up, Math.hypot(x - o.x, z - o.z) / 2.9), up, dice(6));
	o.p?.act('kick', 1.7);
}

function goal(s: number) {
	const ours = s === OURS;
	score[ours ? 0 : 1] += 1;
	city.score(...score);
	b.scored = 0;
	hear('net', 0.8);
	hear('cheer', ours ? 1 : 0.6);
	for (const o of friends) o.p.act(o.side === s ? 'cheer' : 'shake');
	city.say(game.last?.you ? 'Goal! That was yours' : ours ? 'Goal for us' : 'Goal for them', 3);
	if (Math.max(...score) >= FIRST) ends();
	else lines(-s, 3.2);
}

function ends() {
	const [a, c] = score;
	becomes('done');
	hear('whistle', 1);
	city.say(
		a > c
			? `${a} : ${c}. Won! Come back tomorrow`
			: a < c
				? `${a} : ${c}. Lost, and nobody minds`
				: 'A draw'
	);
	for (const o of friends) o.p.act(a === c || a > c === (o.side === OURS) ? 'cheer' : 'shake');
	game.you?.one.gift();
}

/** Aim is where one looks, strength is how long the key is held. */
function yours(you: You, one: Player, dt: number) {
	const { own } = game;
	Object.assign(you, { vx: (one.x - you.x) / dt, vz: (one.z - you.z) / dt });
	Object.assign(you, {
		x: one.x,
		z: one.z,
		yaw: one.yaw,
		cool: Math.max(you.cool - dt, 0)
	});
	const has = own === you;
	const foe = own && own.side === THEIRS && far(own, you) < 1.25;
	one.offer(
		has ? 'Hold and let go: pass or shoot' : foe ? 'Take it off them' : 'Call for the ball'
	);
	game.call = Math.max(game.call - dt, 0);
	if (one.holds && !game.charging) [game.charging, game.power] = [true, 0];
	else if (one.holds) game.power = Math.min(game.power + dt / 0.85, 1);
	if (game.charging)
		city.line(0, has ? '●'.repeat(1 + Math.floor(game.power * 5.99)).padEnd(7, '○') : '');
	if (one.holds || !game.charging) return;
	game.charging = false;
	city.line(0, '');
	const [fx, fz] = ahead(you);
	if (has) {
		const m = nearest(mates(you), { x: you.x + fx * 3, z: you.z + fz * 3 });
		const turn = m ? round(Math.atan2(m.x - you.x, you.z - m.z) - you.yaw) : 9;
		// A short push that points at a friend goes to that friend.
		if (m && game.power < 0.3 && Math.abs(turn) < 0.5)
			return kicks(
				you,
				m.x + m.vx * 0.4 - b.x,
				m.z + m.vz * 0.4 - b.z,
				4.6 + far(m, you) * 0.6,
				0.4
			);
		const up = clamp(one.pitch + 0.42, 0, 1) * (2 + game.power * 9);
		kicks(you, fx, fz, 6 + game.power * 11, up, -one.side * 30);
	} else if (foe && you.cool <= 0) {
		you.cool = 0.5;
		if (city.chance() < 0.55) [own.cool, game.own, game.last] = [0.9, you, you];
		hear('kick', 0.4);
	} else game.call = 1.4;
}

/** What happens between the kicks. */
function rules(dt: number) {
	game.since += dt;
	if (game.mode === 'line') {
		for (const o of friends) walks(o, dt);
		game.you?.one.bind(0, game.starts === OURS ? 0.75 : 2.6, 0);
		if (game.since < game.still) return;
		game.you?.one.free();
		hear('whistle', 0.8);
		// The ball belongs to the side that has just had it in its goal.
		game.own = game.last =
			game.starts === OURS && game.you ? game.you : friends[game.starts === OURS ? 0 : 3];
		game.own.held = 0;
		return becomes(game.you ? 'play' : 'idle');
	}
	const plays = game.mode === 'idle' || game.mode === 'play';
	for (const o of friends) {
		if (plays && (city.step + o.id * 2) % 8 === 0 && !o.plan) thinks(o);
		if (o.plan && city.time >= o.plan.at) {
			const { dx, dz, speed, up, curl } = o.plan;
			if (game.own === o) kicks(o, dx, dz, speed, up, curl);
			o.plan = null;
		}
		walks(o, dt);
	}
	if (plays) {
		takes();
		frees(dt);
	}
	if (game.mode === 'play') {
		game.clock += dt;
		if (city.step % 60 === 0)
			city.line(
				1,
				`${Math.floor((LONG - game.clock) / 60)}:${`${Math.floor((LONG - game.clock) % 60)}`.padStart(2, '0')}`
			);
		if (b.scored) return goal(b.scored);
		if (game.clock >= LONG) return ends();
	} else if (game.mode === 'idle') {
		if (b.scored) lines(-b.scored, 2.5);
		else if (game.own && game.since > game.over && Math.abs(b.z) < 3.6) lobs(game.own);
	}
	if (b.out && plays) falls();
}

/** The ball is over the net: two run to the fence and call, the others wait. */
function falls() {
	hear('shout', 1, 1, { x: b.x, y: -6, z: Z });
	friends.forEach((o, i) => {
		o.plan = null;
		o.rest = i % 2 ? 'talk' : 'stand';
		const fence = { x: [-2.6, 0, 2.2, 0, 3.3][i], z: 6.15, yaw: Math.PI, fast: 0.9 };
		o.to = i % 2 ? { x: i - 5, z: i - 4, fast: 0.4, yaw: i } : fence;
	});
	becomes(game.mode === 'play' ? 'over' : 'down');
	if (game.you) city.say('Over the net! Here comes the next one', 3);
}

/** The ball lies in the street: whoever comes by hears them, and may pick it up. */
function waits(players: readonly Player[]) {
	const { step } = city;
	const who = players[0];
	const near = who && far(who, b) < 1.8 && Math.abs(who.y - b.y) < 1.2;
	if (step % 540 === 200)
		hear('shout', 1, 0.94 + city.chance() * 0.2, { x: b.x * 0.5, y: -14, z: 8 });
	if (step % 300 === 0) friends[step % 600 ? 0 : 2].p.act('cheer');
	who?.offer(near ? 'Pick up the ball' : '');
	if (who?.joined) {
		becomes('bring');
		return city.say('“You up for a game? Through the yard and up the stairs!”', 9);
	}
	if (game.since > 90 && !(who && far(who, b) < 12)) next();
}

/** You carry it; on the pitch you are in the team. */
function brings(one: Player | undefined) {
	if (!one) return next();
	one.offer('');
	game.ball?.hold(one, { x: -0.13, y: 0.04, z: 0 });
	if (game.since > 120) one.out();
	if (one.y > -0.5 && Math.abs(one.x) < 4.4 && Math.abs(one.z) < 6.2) begins(one);
}

function begins(one: Player) {
	game.you = {
		id: 5,
		side: OURS,
		you: true,
		one,
		x: one.x,
		z: one.z,
		vx: 0,
		vz: 0,
		yaw: one.yaw,
		cool: 0
	};
	score.fill(0);
	game.clock = 0;
	city.score(0, 0);
	city.say('You are with the yellow shirts. The first three goals win', 5);
	lines(OURS, 2.6);
}

/** Nobody plays: whoever stands beside the ball may join in. */
function looksOn(players: readonly Player[]) {
	const [who] = players;
	const on = who && who.y > -0.5 && Math.abs(who.x) < 4.5 && Math.abs(who.z) < 6.35;
	who?.offer(on && far(who, b) < 1.9 ? 'Play along' : '');
	if (who?.joined) return begins(who);
	const guest = on && { id: 6, side: 0, x: who.x, z: who.z, vx: 0, vz: 0, yaw: who.yaw, cool: 9 };
	here(...(guest ? [guest] : []));
}

function shows() {
	const pace = Math.hypot(b.vx, b.vz);
	if (pace > 0.3) b.yaw = Math.atan2(b.vx, -b.vz);
	b.pitch = round(b.pitch - Math.min(pace / R, 28) * city.dt);
	const { x, y, z, yaw, pitch } = b;
	if (game.mode !== 'bring') game.ball?.move({ x, y, z, yaw, pitch });
}

play({
	start() {
		const patches: [turn: number, up: number][] = [
			[0, 1],
			[0, -1]
		];
		for (let i = 0; i < 10; i++) patches.push([(i * Math.PI) / 5, i % 2 ? 0.447 : -0.447]);
		const spot = ([turn, up]: [number, number]): V3 => {
			const [flat, long] = [Math.sqrt(1 - up * up), 0.0695];
			return [Math.cos(turn) * flat * long, up * long, Math.sin(turn) * flat * long];
		};
		const skin = { kind: 'ball', material: 'leather' } as const;
		city.shape('ball', [
			{ ...skin, size: [2 * R, 2 * R, 2 * R], colour: '#f1efe8' },
			...patches.map(
				(p): Piece => ({
					...skin,
					size: [0.086, 0.086, 0.086],
					at: spot(p),
					colour: '#23282e'
				})
			)
		]);
		game.ball = city.thing('ball', b);
		START.forEach(({ side, x, z, looks, legs, shirt }, id) => {
			const yaw = side === OURS ? 0 : Math.PI;
			const p = city.person({ looks, shirt, trousers: legs, shoes: '#e9e7e1', x, z, yaw });
			const still = { vx: 0, vz: 0, cool: 0, held: 0, plan: null };
			friends.push({ id, side, p, x, z, yaw, to: { x, z }, ...still });
		});
		here();
		lines(OURS, 0.5);
	},
	step(players) {
		const { dt } = city;
		const one = players.find((p) => p.plays);
		if (game.you && (!one || one.left)) {
			game.you = null;
			[0, 1].forEach((row) => void city.line(row, ''));
			lines(THEIRS, 1.5);
		}
		if (game.you) here(game.you);
		if (game.you && one) yours(game.you, one, dt);
		rules(dt);
		if (game.mode === 'down') waits(players);
		else if (game.mode === 'bring') brings(one);
		else if (game.mode === 'over' && game.since > 2.4) next();
		else if (game.mode === 'done' && game.since > 5) game.you?.one.out();
		else if (!game.you) looksOn(players);
		if (game.mode !== 'bring') for (const half of [0.5, 0.5]) rolls(dt * half);
		shows();
	}
});
