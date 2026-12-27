// Where everybody without the ball wants to be: a team is a block that moves with the ball, wide
// and long when it has it, narrow and short when it has not. Defenders hold one line and stand
// between their man and the goal; whoever is close to the ball offers himself or presses.
import { clamp, long, mix } from './exact';
import { type Game, type Player, REFEREE, type Team } from './game';

/** Metres a second: strolling, jogging, running in play. */
export const WALK = 1.35;
export const JOG = 2.45;
export const RUN = 3.95;

/** Heads for a place; the nearer, the calmer. */
export function go(p: Player, x: number, z: number, most: number): void {
	const far = long(x - p.x, z - p.z);
	p.tx = x;
	p.tz = z;
	p.pace = far < 0.7 ? 0 : Math.min(most, far < 5.2 ? WALK : far < 11 ? JOG : most);
}

/** The block of a team: its last line, its front, how wide, in its own frame (u ahead, v left). */
function block(g: Game, team: Team) {
	const d = g.dir(team);
	const [bu, bv] = [g.ball.x * d, g.ball.z * d];
	// -1 when defending, 1 when attacking.
	const w = g.wave[team];
	const has = (w + 1) / 2;
	const line = g.offside(team);
	const back = mix(clamp(bu * 0.72 - 21, -44, 4), clamp(bu - 27, -36, 11), has);
	const front = mix(back + 31, Math.min(Math.max(bu + 17, back + 35), line - 0.7), has);
	return { d, bu, bv, back, front, wide: mix(0.66, 1.08, has), shift: mix(0.5, 0.2, has), has };
}
type Block = ReturnType<typeof block>;

function spot(p: Player, b: Block): [number, number] {
	const u = b.back + p.deep * (b.front - b.back);
	return [u, clamp(p.side * b.wide + b.bv * b.shift, -32.5, 32.5)];
}

/** How far the nearest opponent is from a place. */
export function room(g: Game, team: Team, x: number, z: number): number {
	let best = 1e6;
	for (const o of g.players) {
		if (o.id >= REFEREE || o.team === team) continue;
		const [dx, dz] = [o.x - x, o.z - z];
		best = Math.min(best, dx * dx + dz * dz);
	}
	return Math.sqrt(best);
}

/** With the ball in the team: into the shape, but a few steps to where nobody stands. */
function offer(g: Game, p: Player, b: Block, close: boolean): void {
	const [u, v] = spot(p, b);
	if (g.now > p.until) {
		p.until = g.now + g.dice.within(1.5, 3);
		let best = -1e6;
		const reach = close ? 8 : 5;
		for (let i = 0; i < 6; i++) {
			const [a, c] = [g.dice.within(-reach, reach), g.dice.within(-reach, reach)];
			let [x, z] = [(u + a) * b.d, clamp(v + c, -33, 33) * b.d];
			if (close) {
				// Somebody has to come and help: ten to fifteen metres from the ball.
				x = mix(x, g.ball.x + (a * 1.4 - 2 * b.d) * 1.3, 0.62);
				z = clamp(mix(z, g.ball.z + c * 1.7, 0.62), -33, 33);
			}
			const off = long(x - g.ball.x, z - g.ball.z);
			const good =
				Math.min(room(g, p.team, x, z), 7) -
				0.16 * long(x - u * b.d, z - v * b.d) -
				(off < 7 ? (7 - off) * 1.4 : 0);
			if (good > best) {
				best = good;
				p.ox = x - g.ball.x;
				p.oz = z - g.ball.z;
			}
		}
		// Now and then somebody starts into the space behind the last line.
		const free = p.line === 'front' ? 0.34 : p.deep > 0.5 ? 0.16 : 0.02;
		if (g.holder >= 0 && b.has > 0.7 && b.bu > -22 && g.dice.chance(free))
			p.dash = g.now + g.dice.within(1.6, 3);
	}
	if (p.dash > g.now) {
		p.tx = clamp(b.front + 16, 0, 49) * b.d;
		p.tz = (v * 0.72 + b.bv * 0.05) * b.d;
		p.pace = p.top;
		return;
	}
	const [x, z] = [g.ball.x + p.ox, g.ball.z + p.oz];
	const most = clamp(b.front, -40, 50);
	go(p, clamp(x * b.d, -48, Math.max(most, u)) * b.d, clamp(z, -33.3, 33.3), RUN);
}

/** Without it: the shape, and in it the man who is one's own just now. */
function guard(g: Game, p: Player, b: Block): void {
	let [u, v] = spot(p, b);
	const near = p.line === 'back' ? 11 : 8;
	let [man, best]: [Player | null, number] = [null, near];
	for (const o of g.players) {
		if (o.id >= REFEREE || o.team === p.team || o.line === 'keeper') continue;
		const far = long(o.x * b.d - u, o.z * b.d - v);
		if (far < best) [man, best] = [o, far];
	}
	if (man) {
		// Between him and the goal, closer the nearer the goal is.
		const danger = clamp((-b.bu + 5) / 35, 0, 1);
		const [mu, mv] = [man.x * b.d, man.z * b.d];
		const [gu, gv] = [-52 - mu, -mv];
		const far = long(gu, gv) || 1;
		const off = mix(3, 1.3, danger);
		const much = p.line === 'back' ? 0.35 + 0.5 * danger : 0.3 + 0.35 * danger;
		const su = mu + (gu / far) * off;
		u = p.line === 'back' ? mix(u, Math.max(su, b.back - 2 - 9 * danger), much) : mix(u, su, much);
		v = mix(v, mv + (gv / far) * off, much);
	}
	const hurry = Math.abs(p.x * b.d - u) > 9 && p.x * b.d > u;
	go(p, u * b.d, clamp(v, -33, 33) * b.d, hurry ? p.top * 0.9 : RUN);
}

/** On the line between ball and goal, further out the further the ball is. */
export function keep(g: Game, p: Player): void {
	const d = g.dir(p.team);
	const [bu, bv] = [g.ball.x * d + 52.5, g.ball.z * d];
	const far = long(bu, bv) || 1;
	const out = clamp(far * 0.17, 1.2, far > 55 ? 14 : 5.5);
	const x = (-52.5 + clamp((bu / far) * out, 0.7, 14)) * d;
	go(p, x, clamp((bv / far) * out, -3.2, 3.2) * d, far < 30 ? 4.6 : JOG);
	if (far < 32 && p.pace < 2.6 && long(p.tx - p.x, p.tz - p.z) > 0.25) p.pace = 2.6;
}

/** Everybody without a task of his own. `chasing` are those who go for the ball. */
export function shape(g: Game, chasing: ReadonlySet<number>): void {
	const blocks = [block(g, 0), block(g, 1)] as const;
	const near: number[] = [-1, -1, -1, -1];
	for (const team of [0, 1] as const) {
		let [a, c] = [1e6, 1e6];
		for (const p of g.players) {
			if (p.team !== team || p.id >= REFEREE || p.line === 'keeper' || chasing.has(p.id)) continue;
			const far = long(p.x - g.ball.x, p.z - g.ball.z);
			if (far < a) {
				[c, a] = [a, far];
				[near[team * 2 + 1], near[team * 2]] = [near[team * 2]!, p.id];
			} else if (far < c) {
				c = far;
				near[team * 2 + 1] = p.id;
			}
		}
	}
	for (const p of g.players) {
		if (p.id >= REFEREE || chasing.has(p.id)) continue;
		p.lx = g.ball.x;
		p.lz = g.ball.z;
		if (p.line === 'keeper') keep(g, p);
		else if (g.team === p.team) offer(g, p, blocks[p.team], near.includes(p.id));
		else guard(g, p, blocks[p.team]);
	}
}

/** The referee stays some fifteen metres off the ball, on the diagonal; his assistants run along
 * the touchlines, level with the last defender of their half. */
export function officials(g: Game): void {
	const [ref, south, north] = g.players.slice(REFEREE) as [Player, Player, Player];
	const { x, z } = g.ball;
	const [ax, az] = [clamp(x * 0.8 - 7, -42, 42), clamp(z * 0.55 + (z > 0 ? -12 : 12), -26, 26)];
	go(ref, ax, az, RUN);
	const [dx, dz] = [ref.x - x, ref.z - z];
	const near = long(dx, dz);
	if (near < 6 && near > 0.1) go(ref, ref.x + (dx / near) * 5, ref.z + (dz / near) * 5, RUN);
	// The main stand's assistant takes the half in the east, the other one the west.
	const east = g.dir(0) > 0 ? 0 : 1;
	const lines = [g.offside(east as Team), -g.offside((1 - east) as Team)];
	[south, north].forEach((p, i) => {
		p.tx = clamp(lines[i]!, i ? -52 : 0, i ? 0 : 52);
		p.tz = i ? -34.9 : 34.9;
		const far = long(p.tx - p.x, p.tz - p.z);
		p.pace = far < 0.5 ? 0 : clamp(far * 1.1, 1, 6.8);
	});
	for (const p of [ref, south, north]) {
		p.lx = x;
		p.lz = z;
	}
	// An assistant faces the pitch.
	south.lz = Math.min(z, 20);
	north.lz = Math.max(z, -20);
}
