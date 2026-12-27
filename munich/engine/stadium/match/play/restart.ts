// When the ball is dead: who gets it, where it is set down, how both teams line up, and the kick
// that brings it back. A ball boy throws in a new ball; the old one lies at the boards.
import { clamp, long } from './exact';
import { lob, paceFor, R, still } from './flight';
import { type Game, type Player, REFEREE, type Restart, type Team } from './game';
import { go, JOG, keep, room, RUN } from './shape';
import { shotAt } from './think';
import { sent } from './touch';

/** Where ball boys sit, outside the lines. */
export const BOYS: readonly (readonly [number, number])[] = [
	[-38, 37.2],
	[-20, 37.2],
	[12, 37.2],
	[38, 37.2],
	[-36, -37.2],
	[-12, -37.2],
	[12, -37.2],
	[36, -37.2],
	[55.6, 13],
	[55.6, -13],
	[-55.6, 13],
	[-55.6, -13]
];

const LEAST = {
	...{ kickoff: 6, throwin: 6, goalkick: 11, corner: 13, freekick: 11, penalty: 32 }
} as const;

export function dead(g: Game, kind: Restart['kind'], team: Team, x: number, z: number): void {
	const wait = LEAST[kind] + g.dice.within(0, 6);
	g.restart = {
		kind,
		team,
		x,
		z,
		taker: -1,
		since: g.now,
		from: g.now + wait,
		placed: 0,
		sent: false
	};
	g.holder = -1;
	g.pass = null;
	g.tried.clear();
	g.restart.taker = takerOf(g, g.restart);
}

function takerOf(g: Game, r: Restart): number {
	const mine = g.players.filter((p) => p.team === r.team && p.id < REFEREE);
	const d = g.dir(r.team);
	if (r.kind === 'goalkick') return mine[0]!.id;
	if (r.kind === 'kickoff') return mine[9]!.id;
	if (r.kind === 'penalty') return mine[r.team ? 10 : 9]!.id;
	const near = (p: Player) => long(p.x - r.x, p.z - r.z) + (p.line === 'keeper' ? 60 : 0);
	if (r.kind === 'freekick' && r.x * d > 24) return mine[r.team ? 8 : 10]!.id;
	// Throw-ins are for the wide men, corners for a winger.
	const wide = (p: Player) =>
		near(p) +
		(Math.abs(p.side) < 15 ? 14 : 0) +
		(r.kind === 'corner' && p.line === 'back' ? 30 : 0);
	return mine.slice().sort((a, b) => wide(a) - wide(b))[0]!.id;
}

/** Into the box at a corner or a wide free kick; the others stay behind, for the counter. */
function crowd(g: Game, r: Restart, p: Player, i: number): [number, number] {
	const d = g.dir(r.team);
	const [ax, side] = [52.5 * d, r.z > 0 ? 1 : -1];
	const spots = [
		...[
			[-6, 2.5],
			[-9, -1],
			[-11.5, 3.5],
			[-7.5, -4],
			[-10, 7],
			[-17, -3]
		],
		...[
			[-20, 9],
			[-33, 5],
			[-36, -8]
		]
	] as const;
	const s = spots[i % 9]!;
	if (p.team === r.team) return [ax + s[0] * d, s[1] * side];
	// Each a step nearer to his goal than his man, one at the near post.
	if (i === 6) return [ax - 0.9 * d, 3.1 * side];
	if (i === 8) return [ax - 24 * d, -2];
	return [ax + (s[0] + 1.3) * d, (s[1] - 0.8) * side];
}

function wall(g: Game, r: Restart, i: number, many: number): [number, number] {
	const d = g.dir(r.team);
	const [dx, dz] = [52.5 * d - r.x, -r.z];
	const far = long(dx, dz) || 1;
	const across = (i - (many - 1) / 2) * 0.58 + (r.z > 0 ? 0.9 : -0.9);
	return [
		r.x + (dx / far) * 9.3 - (dz / far) * across,
		r.z + (dz / far) * 9.3 + (dx / far) * across
	];
}

/** Everybody to where he belongs while the ball is dead. */
export function lineUp(g: Game, r: Restart): void {
	const d = g.dir(r.team);
	const deep = r.x * d;
	const close = r.kind === 'corner' || (r.kind === 'freekick' && deep > 24);
	const walls = r.kind === 'freekick' && deep > 24 && long(52.5 - deep, r.z) < 34 ? 4 : 0;
	const count = [0, 0];
	let stands = 0;
	for (const p of g.players) {
		if (p.id >= REFEREE || p.id === r.taker) continue;
		p.lx = r.x;
		p.lz = r.z;
		if (p.line === 'keeper' && r.kind !== 'kickoff') {
			keep(g, p);
			if (r.kind === 'penalty' && p.team !== r.team) go(p, 52.3 * d, 0, JOG);
			continue;
		}
		const own = g.dir(p.team as Team);
		if (r.kind === 'kickoff') {
			const u = p.line === 'keeper' ? -49 : -34 + p.deep * 27;
			const second = p.team === r.team && p.number === 10 && r.team === 0;
			const x = second ? -0.6 * own : Math.min(u, -1.5) * own;
			const off = p.team !== r.team && long(x, p.side) < 9.6 ? -10 * own : x;
			go(p, off, second ? 3 : p.side * own, p.id % 3 ? JOG : 2.4);
		} else if (r.kind === 'penalty') {
			const i = count[p.team]!++;
			go(p, (34.5 - (i % 3) * 1.6) * d, (i * 3.6 - 16) * (p.team ? 1 : 0.94) + p.team * 1.7, JOG);
		} else if (close) {
			if (p.team !== r.team && stands < walls && p.line !== 'back') {
				const [x, z] = wall(g, r, stands++, walls);
				go(p, x, z, JOG);
				continue;
			}
			const [x, z] = crowd(g, r, p, count[p.team]!++);
			// They push and turn before the ball comes.
			const beat = (Math.floor(g.now * 0.6 + p.id * 0.37) % 3) - 1;
			go(p, x + beat * 0.7, z + ((p.id % 3) - 1) * beat * 0.6, RUN * 0.8);
		} else go(p, p.tx, p.tz, JOG);
	}
	if (r.kind === 'kickoff' || r.kind === 'penalty' || close) return;
	keepOff(g, r);
}

/** Opponents leave the taker the distance the rules ask for. */
function keepOff(g: Game, r: Restart): void {
	const least = r.kind === 'throwin' ? 2.6 : 9.3;
	for (const p of g.players) {
		if (p.id >= REFEREE || p.team === r.team || p.id === r.taker) continue;
		const [dx, dz] = [p.tx - r.x, p.tz - r.z];
		const far = long(dx, dz);
		if (far >= least) continue;
		const k = least / (far || 1);
		p.tx = r.x + (far ? dx * k : -least);
		p.tz = clamp(r.z + dz * k, -34, 34);
		p.pace = Math.max(p.pace, JOG);
	}
}

/** The ball boy next to the spot throws a new ball as soon as the taker is near. */
function newBall(g: Game, r: Restart, t: Player): void {
	if (r.kind === 'kickoff' || r.kind === 'freekick' || r.kind === 'penalty') {
		// It lies near enough: he fetches it himself, or picks it up at the middle.
		if (g.hands === t.id || long(g.ball.x - r.x, g.ball.z - r.z) < 0.4) {
			r.sent = true;
			return;
		}
		if (r.kind === 'kickoff') {
			if (g.now - r.since < 3 || g.fetch >= 0) return;
			throwIn(g, t);
			r.sent = true;
			return;
		}
		go(t, g.ball.x, g.ball.z, RUN);
		if (long(t.x - g.ball.x, t.z - g.ball.z) < 0.75 && g.ball.y < 0.6) {
			g.act(t.id, 'pick');
			g.hands = t.id;
			r.sent = true;
		} else if (g.now - r.since > 9) {
			throwIn(g, t);
			r.sent = true;
		}
		return;
	}
	if (g.now - r.since < 2 || long(t.x - r.x, t.z - r.z) > 11) return;
	throwIn(g, t);
	r.sent = true;
}
function throwIn(g: Game, t: Player): void {
	let [best, far]: [number, number] = [0, 1e6];
	BOYS.forEach(([x, z], i) => {
		const off = long(x - t.x, z - t.z);
		if (off < far) [best, far] = [i, off];
	});
	const [x, z] = BOYS[best]!;
	g.tell('newball', best % 2 ? 1 : 0, g.ball.x, g.ball.z);
	g.ball = still(x, z, 1.1);
	const time = 0.5 + far * 0.045;
	Object.assign(g.ball, lob(g.ball, t.x + t.vx * time * 0.6, t.z + t.vz * time * 0.6, 1.2, time));
	g.act(100 + best, 'throw');
	g.hands = -1;
}

/** Runs once a tick while the ball is dead. True in the moment it is played again. */
export function resume(g: Game, r: Restart): boolean {
	const t = g.players[r.taker]!;
	const { ball } = g;
	const d = g.dir(r.team);
	const fromHands = r.kind === 'throwin';
	const inn = r.kind === 'throwin' ? [r.x, r.z + (r.z > 0 ? 0.35 : -0.35)] : back(g, r, t);
	t.lx = r.x + (r.kind === 'throwin' ? d * 4 : (r.x - inn[0]!) * 3);
	t.lz = r.kind === 'throwin' ? 0 : r.z + (r.z - inn[1]!) * 3;
	if (!r.sent) {
		go(t, inn[0]!, inn[1]!, r.kind === 'throwin' ? RUN : 4.4);
		newBall(g, r, t);
		return false;
	}
	if (g.hands !== t.id && !r.placed) {
		// He catches it, or picks it up where it has come to lie.
		if (long(ball.x - r.x, ball.z - r.z) < 0.4 && ball.y < 0.2 && !fromHands) {
			// He stops it with his sole: it may still roll.
			g.ball = still(ball.x, ball.z);
			r.placed = g.now;
			return false;
		}
		go(t, ball.x + ball.vx * 0.4, ball.z + ball.vz * 0.4, RUN);
		if (long(ball.x - t.x, ball.z - t.z) < 0.85 && ball.y < 2.2) {
			g.act(t.id, ball.y > 0.6 ? 'catch' : 'pick');
			g.hands = t.id;
		}
		return false;
	}
	if (fromHands) {
		go(t, inn[0]!, inn[1]!, JOG);
		if (long(t.x - inn[0]!, t.z - inn[1]!) > 0.75 || g.now < r.from) return false;
		thrown(g, r, t);
		return true;
	}
	if (!r.placed) {
		go(t, r.x, r.z, JOG);
		if (long(t.x - r.x, t.z - r.z) < 0.75) {
			g.ball = still(r.x, r.z);
			g.hands = -1;
			g.act(t.id, 'place');
			r.placed = g.now;
		}
		return false;
	}
	const ready = g.now > r.from && g.now > r.placed + 3.2;
	if (!ready) {
		if (g.now > r.placed + 0.9) go(t, inn[0]!, inn[1]!, JOG);
		return false;
	}
	// The run-up ends with the ball beside the standing foot.
	t.tx = r.x;
	t.tz = r.z;
	t.pace = r.kind === 'kickoff' ? 2.4 : 5.2;
	if (long(t.x - r.x, t.z - r.z) > 0.62) return false;
	kicked(g, r, t);
	return true;
}

/** Where a run-up starts: a few steps behind the ball, a little to the side. */
function back(g: Game, r: Restart, t: Player): [number, number] {
	const d = g.dir(r.team);
	const steps = r.kind === 'kickoff' ? 0.9 : r.kind === 'corner' ? 2.8 : 4.2;
	const [gx, gz] = r.kind === 'corner' ? [46 * d - r.x, -r.z] : [52.5 * d - r.x, -r.z];
	const far = long(gx, gz) || 1;
	const lean = t.id % 2 ? 0.5 : -0.5;
	return [
		r.x - (gx / far) * steps - (gz / far) * steps * lean,
		r.z - (gz / far) * steps + (gx / far) * steps * lean
	];
}

/** The best man for a throw or a short free kick. */
function free(g: Game, t: Player, most: number): Player {
	const d = g.dir(t.team as Team);
	let [to, best]: [Player, number] = [g.players[t.team * 11 + 2]!, -1e6];
	for (const m of g.players) {
		if (m.team !== t.team || m.id >= REFEREE || m === t) continue;
		const far = long(m.x - t.x, m.z - t.z);
		if (far > most || far < 4) continue;
		const good = Math.min(room(g, t.team as Team, m.x, m.z), 8) + (m.x - t.x) * d * 0.16;
		if (good > best) [to, best] = [m, good];
	}
	return to;
}

function thrown(g: Game, r: Restart, t: Player): void {
	const to = free(g, t, 21);
	const { ball } = g;
	Object.assign(ball, { x: t.x, z: t.z + (r.z > 0 ? -0.2 : 0.2), y: 2.25 });
	const far = long(to.x - ball.x, to.z - ball.z);
	const y = g.dice.chance(0.4) ? 1 : 0.3;
	Object.assign(ball, lob(ball, to.x + to.vx * 0.4, to.z + to.vz * 0.4, y, 0.45 + far * 0.038));
	sent(g, t, 'throwin', to.id);
}

function kicked(g: Game, r: Restart, t: Player): void {
	const { ball, dice } = g;
	const d = g.dir(r.team);
	const goal = long(52.5 * d - r.x, r.z);
	if (r.kind === 'penalty' || (r.kind === 'freekick' && goal < 27 && Math.abs(r.z) < 19)) {
		shotAt(g, t, r.kind === 'penalty' ? 0.95 : 0.92);
		sent(g, t, 'shot', -1, true);
		return;
	}
	const box = r.kind === 'corner' || (r.kind === 'freekick' && r.x * d > 24);
	if (box) {
		const x = (52.5 - dice.within(5, 10.5)) * d;
		const time = 0.95 + 0.022 * long(x - ball.x, ball.z);
		Object.assign(
			ball,
			lob(ball, x, dice.within(-4, 4), dice.within(1.7, 2.2), time, 0.06 * (r.z > 0 ? -d : d))
		);
		sent(g, t, 'cross');
		return;
	}
	const far = r.kind === 'goalkick' && dice.chance(0.5);
	const to =
		r.kind === 'kickoff'
			? g.players[r.team * 11 + 6 + (dice.chance(0.5) ? 1 : 0)]!
			: free(g, t, 32);
	if (far) {
		const z = dice.within(-20, 20);
		Object.assign(ball, lob(ball, r.x + dice.within(44, 58) * d, z, R, dice.within(2.7, 3.3)));
		sent(g, t, 'long');
		return;
	}
	const off = long(to.x - ball.x, to.z - ball.z) || 1;
	const v = paceFor(off, 5);
	ball.vx = ((to.x - ball.x) / off) * v;
	ball.vz = ((to.z - ball.z) / off) * v;
	sent(g, t, 'pass', to.id);
}
