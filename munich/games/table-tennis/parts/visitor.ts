// The visitor and the evening around them: the free bat on the bench, where their stroke goes, what
// is said, and what the others do when somebody misses.
import { DT, LONG, PI, abs, around, clamp, cos, floorAt, hypot, max, min, sign, sin } from './ball';
import { acts, way } from './people';
import { city, type Player } from '../../../modules/door/script';
import type { Game } from './table';
import type { Mate, Spot, Three, Two } from './types';

/** The hand rests a little higher and farther out than an empty one; and where the free bat lies. */
const REST = { x: 0.02, y: 0.06, z: -0.08 };
export const BENCH = { x: 4.0, z: 3.55, seat: 0.47 };
/** The visitor's place among those who play, the round, and the match at the last table. */
export let me: Mate;
export let round6: Game;
export let match: Game;
export function seats(you: Mate, round: Game, two: Game) {
	[me, round6, match] = [you, round, two];
}
/** Whoever has taken the bat, as the door hands them in. */
export let guest: Player | null = null;
/** The gaze of the last steps, and the stroke that is going on. */
const gazes: Two[] = [];
let swing: { from: number; at: Three; done?: boolean } | null = null;
/** Only whoever plays reads anything: who just passes by sees people play, no more. And what they
 * read is their own game, not that of the other table: with `game` it is only said to its players. */
export const say = (text: string, seconds = 4, game = me.game) =>
	guest && game === me.game && city.say(text, seconds);

/** The score of a duel, the visitor's own points first. */
export function counts({ all, points }: Game) {
	if (!guest || !all.includes(me)) return;
	const [mine, other] = all[0] === me ? [0, 1] : [1, 0];
	city.score(points[mine], points[other]);
}
export function tells(game: Game, who: Mate, duel: number) {
	const { x, z } = who;
	const you = who === me;
	if (game.to && !duel) counts(game);
	if (!duel && !who.lives) {
		const last = game.to ? ': the last two play to three' : '';
		if (!you) say(`${who.name} is out${last}`, last ? 5 : 3, game);
	} else if (!duel) say(you ? 'Missed: one more and you are out' : `${who.name} misses`, 3, game);
	const calls = you || city.chance() < 0.5 ? 'laugh' : 'sigh';
	city.sound(calls, { x: x > 0 ? 3 : -3, y: 1.6, z, loud: 0.5, pitch: 0.85 + city.chance() * 0.5 });
	if (who.p && city.time > who.busy) acts(who, 'shake', 1);
	const glad = game.crew.find((m) => m !== who && m.rest === 'stand' && !m.way.length && m.v < 0.2);
	if (glad) acts(glad, city.chance() < 0.4 ? 'cheer' : 'talk', 1.6);
}
/** Out: the others sit down on the bench and watch, the visitor may go where they like. */
export function rests(m: Mate, k: number) {
	if (m === me) {
		leaves(null, 7 - k);
		return;
	}
	const to = { x: BENCH.x, z: BENCH.z - 0.65 - 0.55 * (k - 1) };
	way(m, k < 3 ? to : { x: 3.3, z: 5 + (k - 3) * 0.7 });
	Object.assign(m, { pace: 1.4, face: -PI / 2, rest: k < 3 ? 'sit' : 'talk', out: true });
}
/** The game is over for the visitor, and they keep a ball. */
export function leaves(won: Mate | null, place = 2) {
	if (me.game === round6 && place > 2) say(`You are out, number ${place} of six`, 8);
	else if (won && won !== me) say(`${won.name} wins, and shakes your hand`, 8);
	me.game = null;
	guest?.gift();
	guest?.free();
}
/** What goes on while no visitor plays: five run round the table, one waits for a partner. */
export function idles(game: Game) {
	if (game === round6) game.begin(game.crew);
	else Object.assign(game, { all: [], soon: [], live: false, holder: null });
}

/** Where a point is for the visitor's eyes: to the right, up, and behind them. */
function seen({ x, y, z, eye, yaw, pitch }: Player, b: Spot & { y: number }): Three {
	const [dx, dy, dz] = [b.x - x, b.y - y - eye, b.z - z];
	const ahead = dx * sin(yaw) - dz * cos(yaw);
	const [s, c] = [sin(pitch), cos(pitch)];
	return [dx * cos(yaw) + dz * sin(yaw), dy * c - ahead * s, -(ahead * c + dy * s)];
}
/** The spot one looks at beyond the net, and the way there: [how deep, turned to the right]. */
function gaze(one: Player, top: number): Two {
	const [pitch, yaw] = gazes[0] ?? [one.pitch, one.yaw];
	const out = pitch < -0.03 ? (one.y + one.eye - top) / Math.tan(-pitch) : 9;
	const deep = out > abs(me.x) + LONG ? 0.95 : clamp(out - abs(me.x), 0.5, 1.15);
	return [deep, clamp(around((-me.side * PI) / 2, yaw), -0.6, 0.6)];
}
/** The visitor's stroke: looks say where, a flick or the stick how hard, the moment how well. */
function strokes(one: Player, game: Game) {
	const { ball: b, top, plan, tz } = game;
	const ripe = game.live && game.next === me && game.landed;
	if (!ripe || hypot(b.x - me.x, b.z - me.z) > 1.6 || b.y < top - 0.35) {
		city.sound('swish', { x: one.x, y: 1.1, z: one.z, loud: 0.3 });
		return;
	}
	const flick = (one.pitch - (gazes[0]?.[0] ?? one.pitch)) * 5;
	const power = clamp(max(flick, 0) + max(one.ahead, 0) * 0.6, 0, 1);
	const cut = clamp(max(-flick, 0) + max(-one.ahead, 0) * 0.6, 0, 1);
	const late = clamp(city.time - (plan?.at ?? city.time), -0.25, 0.25);
	// A hand's breadth of time is nothing; who strikes with all their might needs a better eye.
	const off = sign(late) * max(abs(late) - 0.08, 0) * (1 + power);
	const [deep, turn] = gaze(one, top);
	const far = abs(me.x) + deep;
	const s = me.side;
	const aim = clamp(me.z - s * Math.tan(turn) * far - tz, -0.6, 0.6);
	const z = tz + aim - s * (one.side * 0.3 + off * 3);
	const spin: Two = [0, s * (40 + 260 * power - 220 * cut)];
	const long = 0.64 - 0.25 * power + 0.14 * cut;
	game.hits(me, -s * (deep - off * 2), z, long, spin, 0.006 + abs(off));
}
/** The bat in the visitor's hand: to the ball, through it, and back to rest. */
function swings(one: Player, game: Game) {
	const t = swing ? max(city.time - swing.from, 0) : 9;
	if (swing && t < 0.05) swing.at = seen(one, game.ball);
	const near = swing && hypot(...swing.at) < 1.25 ? swing.at : [0.1, -0.4, -0.7];
	const to = [near[0] - 0.21, near[1] + 0.27, near[2] + 0.46];
	const ease = (u: number) => u * u * (3 - 2 * u);
	const k = t < 0.05 ? t / 0.05 : t < 0.15 ? 1 : 1 - ease(clamp((t - 0.15) / 0.3, 0, 1));
	const on = ease(clamp((t - 0.05) / 0.1, 0, 1)) * k;
	const [x, y, z] = [to[0] * k - 0.2 * on, to[1] * k + 0.18 * on, to[2] * k - 0.1 * on];
	const bent = { yaw: 0.5 * on, pitch: 0.3 * k, roll: 0.5 * k };
	// An arm is only so long.
	const arm = min(1, 1.2 / (hypot(x, y, z) + 0.01));
	me.bat.hold(one, {
		...{ x: REST.x + x * arm, y: REST.y + y * arm, z: REST.z + z * arm },
		...bent
	});
	if (swing && !swing.done && t >= 0.05) {
		swing.done = true;
		strokes(one, game);
	}
	if (t > 0.5) swing = null;
}
/** One step of a visitor who plays. */
function plays(one: Player, game: Game) {
	const serves = game.ready && game.server === me && game.holder === me;
	const turn = game.live && game.next === me;
	const waits = me.way.length ? 'Run' : game.to ? 'Get ready' : 'Wait for your turn';
	one.offer(serves ? 'Serve' : turn ? 'Strike' : waits);
	me.keen = serves || turn;
	me.pace = 2.7 + max(one.ahead, 0) * 1.4 + (one.fast ? 0.4 : 0);
	one.bind(me.x, me.z, me.yaw);
	if (one.key && !swing) {
		// Too early by a little is early, not never: the arm waits as long as it can.
		const early = turn && game.plan ? game.plan.at - city.time : 0;
		if (!serves)
			swing = { from: city.time + (early < 0.6 ? max(early - 0.25, 0) : 0), at: [0, 0, 0] };
		else {
			game.ready = false;
			game.later(0.35, () => {
				swing = { from: city.time, at: [0, 0, 0], done: true };
			});
			game.throws(me, 0.4, () => gaze(one, game.top));
		}
	}
	swings(one, game);
	gazes.push([one.pitch, one.yaw]);
	if (gazes.length > 9) gazes.shift();
}
/** With the bat in hand one goes to the five, or to the last table. */
function chooses(one: Player) {
	[me.x, me.z, me.yaw, me.way] = [one.x, one.z, one.yaw, []];
	const alone = one.z > 4.4;
	one.offer(alone ? 'Play a match, first to five' : 'Join them, round the table');
	swings(one, match);
	if (!one.key) return;
	me.game = alone ? match : round6;
	if (alone) match.begin([match.crew[0], me], 5);
	else round6.begin([...round6.crew, me]);
	say(
		alone
			? 'Look where it shall go, strike as it drops'
			: 'Strike once, then run. Two misses and out',
		7
	);
}
export function visits(one: Player) {
	if (one.joined) guest = one;
	if (one.plays && me.game) plays(one, me.game);
	else if (one.plays) chooses(one);
	if (!one.left) return;
	const { game } = me;
	Object.assign(me, { x: 99, z: 99, game: null });
	guest = swing = null;
	me.bat.move({ x: BENCH.x, y: floorAt(BENCH.x, BENCH.z) + BENCH.seat, z: BENCH.z, pitch: PI / 2 });
	if (game) idles(game);
}
/** Whoever waits for a partner keeps the ball in the air on their own bat. */
export function juggles({ all, crew: [m], thing, ball }: Game) {
	if (all.length) return;
	m.goal = { x: -2.35, z: match.tz + 0.1 };
	[m.face, m.rest, m.side] = [PI / 2, 'ready', -1];
	const [u, long] = [city.time % 0.62, 0.62];
	Object.assign(ball, {
		x: m.x + 0.52,
		z: m.z + 0.27,
		y: floorAt(m.x, m.z) + 1.08 + 4.9 * u * (long - u)
	});
	thing.move({ x: ball.x, y: ball.y, z: ball.z });
	if (u < DT) city.sound('tock', { x: ball.x, y: 1.1, z: ball.z, loud: 0.55, pitch: 1.1 });
}
