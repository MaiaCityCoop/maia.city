// A tenth of a second of the whole afternoon: warming up, walking out, playing, celebrating, the
// break and the way back into the tunnel.
import { END, HALF, SECOND, stageAt, WALK_OUT, WARM_END, WARM_UP } from '../clock';
import { clamp, long } from './exact';
import { still } from './flight';
import { type Game, type Player, REFEREE, type Team } from './game';
import { live, roll } from './live';
import { move } from './move';
import { dead, lineUp, resume } from './restart';
import { go, JOG, officials, RUN, shape, WALK } from './shape';

/** The way out from under the main stand. */
const TUNNEL = { x: 7.5, z: 44 };

/** One after the other through the narrow tunnel. */
function leave(p: Player, most: number): void {
	const gate = long(p.x - TUNNEL.x, p.z - 39);
	if (p.z > 38.4 && Math.abs(p.x - TUNNEL.x) < 1.2) go(p, TUNNEL.x, TUNNEL.z + 2, most);
	else go(p, TUNNEL.x, 39.2 + (gate < 1 ? 1 : 0), most);
	if (p.pace < WALK && p.z < 43) p.pace = WALK;
	p.lx = p.tx;
	p.lz = p.tz + 1;
}
/** Off the stairs of the tunnel first, then to the place. */
function comes(p: Player, x: number, z: number, most: number): void {
	if (p.z > 39 && Math.abs(p.x - TUNNEL.x) < 1.6) go(p, TUNNEL.x, 37.5, most);
	else go(p, x, z, most);
	if (p.z > 39) p.pace = Math.max(p.pace, WALK);
}

/** Runs across half the pitch and back, a stretch, a few sprints: each team in its own half. */
function warmUp(g: Game): void {
	const gone = g.now - WARM_UP;
	for (const p of g.players) {
		const late = p.id * 1.7 + (p.team ? 40 : 0);
		if (gone < late) continue;
		if (g.now > WARM_END - 130 + p.id * 2) {
			leave(p, JOG);
			continue;
		}
		if (p.id >= REFEREE) {
			const turn = Math.floor((gone + p.id * 3) / 21) % 2 ? 1 : -1;
			comes(p, 8 * turn, 16 + (p.id - REFEREE) * 2, JOG);
			continue;
		}
		const d = g.dir(p.team as Team);
		const lane = p.id % 11;
		// Two groups in turn: lengths across the half, and standing in a ring to stretch.
		const phase = Math.floor(gone / 150) % 3;
		if (phase === 2) {
			const [a, b] = RING[lane]!;
			comes(p, -26 * d + a * 7, b * 7, JOG);
			p.lx = -26 * d;
			p.lz = 0;
			continue;
		}
		const beat = Math.floor((gone + (lane % 3) * 1.4) / (phase ? 9 : 14)) % 2 ? 1 : -1;
		const x = (-14 - lane * 2.6) * d;
		comes(p, x, beat * (phase ? 15 : 13), phase ? 6.4 : JOG);
		p.lx = p.tx;
		p.lz = p.tz * 2;
	}
}
/** Eleven places round a circle. */
const RING = [
	...[
		[0, 1],
		[0.54, 0.84],
		[0.91, 0.42],
		[0.99, -0.14],
		[0.76, -0.65],
		[0.28, -0.96]
	],
	...[
		[-0.28, -0.96],
		[-0.76, -0.65],
		[-0.99, -0.14],
		[-0.91, 0.42],
		[-0.54, 0.84]
	]
] as const;

/** Behind the referee to the middle, side by side before the main stand, then to their places. */
function walkOut(g: Game): void {
	const gone = g.now - WALK_OUT;
	for (const p of g.players) {
		const official = p.id >= REFEREE;
		const place = official ? p.id - REFEREE : 1 + (p.id % 11);
		if (gone < place * 1.3 + (p.team && !official ? 0.6 : 0)) continue;
		const side = p.team ? 1 : -1;
		const x = official ? (p.id - REFEREE - 1) * 1.1 : side * (1.6 + place * 0.92);
		comes(p, x, 9, 1.7);
		p.lx = p.x;
		p.lz = 40;
	}
}

function parting(g: Game): void {
	const gone = g.now - END;
	for (const p of g.players) {
		const late = 70 + ((p.id * 7) % 25) * 3;
		if (gone > late || p.id >= REFEREE) {
			leave(p, WALK + 0.3);
			continue;
		}
		// Light blue thanks the west curve, red the corner in the north-east.
		const [x, z] = p.team ? [44, -17] : [-43, 0];
		if (gone < 8 + (p.id % 5)) go(p, p.x * 0.98, p.z * 0.98, WALK);
		else go(p, x, z + ((p.id % 11) - 5) * 1.5, 1.9);
		p.lx = x * 2;
		p.lz = z;
	}
}

/** The scorer to the corner flag, his team after him; the others trot back; one gets the ball. */
function joy(g: Game): void {
	const { who, until } = g.joy!;
	const star = g.players[who]!;
	const d = g.dir(star.team as Team);
	const left = until - g.now;
	const side = star.z > 0 ? 1 : -1;
	for (const p of g.players) {
		if (p.id >= REFEREE) continue;
		p.lx = star.x;
		p.lz = star.z;
		if (p.team !== star.team || left < 11) {
			go(p, (p.line === 'keeper' ? -48 : -30 + p.deep * 24) * g.dir(p.team as Team), p.side, 2);
			p.lx = 0;
			p.lz = 0;
		} else if (p === star) go(p, 46 * d, 29 * side, 6.6);
		else if (p.line !== 'keeper') {
			const ring = RING[p.id % 11]!;
			go(p, star.x + ring[0] * 0.95 - d * 0.5, star.z + ring[1] * 0.95, 6.2);
		} else go(p, p.x, p.z, WALK);
	}
	if (left < 0) {
		g.joy = null;
		g.inNet = false;
		const next = (1 - star.team) as Team;
		dead(g, 'kickoff', next, 0, 0);
		g.restart!.from = g.now + 9;
	}
}

/** One of those who have to kick off gets the ball out of the net and runs it to the middle. */
function fetching(g: Game): void {
	if (g.joy && g.fetch < 0 && g.joy.until - g.now < 22 && long(g.ball.x, g.ball.z) > 40) {
		const team = 1 - g.players[g.joy.who]!.team;
		let far = 1e6;
		for (const p of g.players)
			if (p.team === team && p.id < REFEREE && p.line !== 'keeper') {
				const off = long(p.x - g.ball.x, p.z - g.ball.z);
				if (off < far) [g.fetch, far] = [p.id, off];
			}
	}
	if (g.fetch < 0) return;
	const p = g.players[g.fetch]!;
	const { ball } = g;
	if (g.hands !== p.id) {
		const x = Math.abs(p.z) < 3.2 ? ball.x : 51 * Math.sign(ball.x);
		go(p, x, clamp(ball.z, -2.8, 2.8), RUN);
		p.pace = Math.max(p.pace, 2);
		[p.lx, p.lz] = [ball.x, ball.z];
		if (long(p.x - ball.x, p.z - ball.z) < 1.1 && ball.y < 0.6) {
			g.act(p.id, 'pick');
			g.hands = p.id;
		}
		return;
	}
	go(p, 0, 0.2, 5);
	p.lx = p.lz = 0;
	if (long(p.x, p.z) > 0.8) return;
	g.ball = still(0, 0);
	g.hands = -1;
	g.act(p.id, 'place');
	g.fetch = -1;
}

/** The wave goes to and fro as the ball changes hands. */
function tides(g: Game): void {
	for (const team of [0, 1] as const) {
		const to = g.team === team ? 1 : -1;
		g.wave[team] = clamp(g.wave[team] + (to - g.wave[team]) * 0.045, -1, 1);
	}
}

function whistle(g: Game, kind: 'half' | 'end'): void {
	g.tell(kind, g.team);
	Object.assign(g, { restart: null, joy: null, pass: null, holder: -1, hands: -1, fetch: -1 });
	g.inNet = false;
}

function playing(g: Game): void {
	tides(g);
	if (g.joy) joy(g);
	else if (g.restart) {
		lineUpFor(g);
		const r = g.restart;
		if (resume(g, r)) {
			g.restart = null;
			if (r.kind === 'kickoff') g.tell('kickoff', r.team);
		}
	} else live(g);
	fetching(g);
	officials(g);
}
/** Where the shape of open play helps, it is taken first and bent to the rules. */
function lineUpFor(g: Game): void {
	const r = g.restart!;
	if (r.kind !== 'kickoff' && r.kind !== 'penalty') asIfLive(g);
	lineUp(g, r);
}
const asIfLive = (g: Game) => {
	const [team, ball] = [g.team, g.ball];
	const r = g.restart!;
	g.team = r.team;
	g.ball = { ...still(r.x * 0.9, r.z * 0.8) };
	shape(g, NOBODY);
	g.ball = ball;
	g.team = team;
};

const NOBODY: ReadonlySet<number> = new Set();

/** Kick-off is prepared before the clock says so, and falls on the second. */
function ready(g: Game, at: number, team: Team): void {
	if (!g.restart) {
		g.ball = still(0, 0);
		g.inNet = false;
		g.team = team;
		g.last = team * 11 + 9;
		dead(g, 'kickoff', team, 0, 0);
		g.restart!.from = at;
	}
	for (const p of g.players) p.pace = 0;
	lineUp(g, g.restart!);
	resume(g, g.restart!);
	for (const p of g.players) {
		if (p.id >= REFEREE || p.z < 38.5) continue;
		comes(p, p.tx, p.tz, JOG);
	}
	officials(g);
	for (const p of g.players.slice(REFEREE)) if (p.z > 38.5) comes(p, p.tx, p.tz, JOG);
}

export function step(g: Game, seen: () => void): void {
	const { now } = g;
	const stage = stageAt(now);
	if (stage === 'warmup') warmUp(g);
	else if (stage === 'inside') for (const p of g.players) leave(p, JOG);
	else if (stage === 'walkout') {
		if (now < -42) walkOut(g);
		else ready(g, 0, 0);
	} else if (stage === 'break') {
		if (now < HALF + 0.05) whistle(g, 'half');
		if (now < SECOND - 95) for (const p of g.players) leave(p, WALK + 0.35);
		else ready(g, SECOND, 1);
	} else if (stage === 'after') {
		if (now < END + 0.05) whistle(g, 'end');
		parting(g);
	} else playing(g);
	move(g);
	roll(g, stage === 'play', seen);
}
