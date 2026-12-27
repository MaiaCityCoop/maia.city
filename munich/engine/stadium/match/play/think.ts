// What whoever has the ball does with it. Every way out is weighed: how sure it is, what the place
// it leads to is worth, and what it costs to lose the ball there.
import { clamp, long } from './exact';
import { lob, paceFor } from './flight';
import { type Game, type Player, REFEREE, type Team } from './game';
import { HABITS } from './habits';
import { room } from './shape';

export type Plan =
	| { do: 'pass' | 'long' | 'cross'; to: Player; x: number; z: number; time: number; worth: number }
	| { do: 'shot'; worth: number }
	| { do: 'dribble'; x: number; z: number; worth: number }
	| { do: 'clear'; worth: number };

/** What the ball is worth at a place, seen by a team: a goal is 1. */
export function worth(u: number, v: number): number {
	const far = long(52.5 - u, v);
	const deep = (u + 52.5) / 105;
	return 0.006 + 0.03 * deep * deep + 0.24 / (1 + (far * far) / 110);
}

/** The chance that a shot from there goes in. */
export function xg(u: number, v: number): number {
	const far = long(52.5 - u, v);
	const open = (7.32 * (52.5 - u)) / (far * far + 1);
	return clamp((open * 0.9) / (1 + (far * far) / 260), 0, 0.75);
}

/** How surely a pass gets through: every opponent runs for the line it takes. */
function safe(g: Game, p: Player, x: number, z: number, time: number, high: boolean): number {
	const [dx, dz] = [x - g.ball.x, z - g.ball.z];
	const far = long(dx, dz) || 1;
	let least = 9;
	for (const o of g.players) {
		if (o.id >= REFEREE || o.team === p.team || o.down > g.now) continue;
		const along = clamp(((o.x - g.ball.x) * dx + (o.z - g.ball.z) * dz) / (far * far), 0, 1);
		if (high && along > 0.12 && along < 0.8) continue;
		const [cx, cz] = [g.ball.x + dx * along, g.ball.z + dz * along];
		const off = long(o.x + o.vx * 0.3 - cx, o.z + o.vz * 0.3 - cz);
		const reach = 0.6 + o.top * 0.72 * Math.max(time * along - 0.28, 0);
		least = Math.min(least, (off - reach) / (1 + 0.04 * far));
	}
	return clamp(0.72 + least * 0.17, 0.04, high ? 0.8 : 0.97);
}

/** How well a distance suits a pass: nothing right beside him, best at a dozen metres and more. */
const suits = (off: number): number =>
	clamp((off - HABITS.pass.least) / (HABITS.pass.good - HABITS.pass.least), 0, 1) *
	clamp((44 - off) / 18, 0, 1);

function passes(g: Game, p: Player, out: Plan[]): void {
	const d = g.dir(p.team as Team);
	const line = g.offside(p.team as Team);
	for (const m of g.players) {
		if (m.team !== p.team || m.id >= REFEREE || m === p || m.down > g.now) continue;
		const off = long(m.x - g.ball.x, m.z - g.ball.z);
		if (off < HABITS.pass.least || off > 58) continue;
		// Whoever stands beyond the line gets nothing, unless nobody notices.
		if (m.x * d > line + 0.15 && !g.dice.chance(0.16)) continue;
		const high = off > 27;
		const time = high ? 1 + off * 0.036 : off / (paceFor(off, 5.5) * 0.76);
		const lead = m.dash > g.now ? 0.95 : 0.55;
		const { side, end } = HABITS.lines;
		const x = clamp(m.x + m.vx * time * lead, end - 52.5, 52.5 - end);
		const z = clamp(m.z + m.vz * time * lead, side - 34, 34 - side);
		const sure = safe(g, p, x, z, time, high) * (m.line === 'keeper' ? 0.93 : 1);
		const [u, v] = [x * d, z * d];
		const free = Math.min(room(g, p.team as Team, x, z), 9);
		const wide = Math.abs(p.z) > 17 && p.x * d > 28 && u > 38 && Math.abs(v) < 12;
		// The way the chest looks makes a pass easy or hard.
		const ahead = ((x - p.x) * p.fx + (z - p.z) * p.fz) / off;
		if (ahead < -0.45) continue;
		const good =
			sure * (worth(u, v) * (0.55 + 0.05 * free) + 0.0035 * free) -
			(1 - sure) * (worth(-u, -v) + HABITS.lost) +
			HABITS.pass.worth * suits(off) -
			(m.line === 'keeper' ? 0.012 : 0) +
			(wide ? 0.012 : high ? HABITS.pass.high : 0.001) +
			0.004 * ahead;
		out.push({ do: wide ? 'cross' : high ? 'long' : 'pass', to: m, x, z, time, worth: good });
	}
}

/** Runs on with the ball: into the widest gap, towards the goal. */
function runs(g: Game, p: Player, out: Plan[]): void {
	const d = g.dir(p.team as Team);
	// Eight ways to go, without a sine.
	const ways = [
		[1, 0],
		[0.8, 0.6],
		[0.8, -0.6],
		[0.3, 0.954],
		[0.3, -0.954],
		[-0.6, 0.8],
		[-0.6, -0.8]
	] as const;
	// With nobody near there is no hurry to get rid of the ball.
	const calm = clamp((room(g, p.team as Team, p.x, p.z) - 2) / 5, 0.1, 1);
	for (const [a, b] of ways) {
		const [u, v] = [p.x * d + a * 7, p.z * d + b * 7];
		if (Math.abs(v) > 34 - HABITS.lines.side || u > 51.5) continue;
		const free = Math.min(
			room(g, p.team as Team, u * d, v * d),
			room(g, p.team, p.x + a * 2.6 * d, p.z + b * 2.6 * d) + 2
		);
		const sure = clamp(HABITS.run.sure + free * HABITS.run.room, 0, 0.93);
		const turned = a * p.fx * d + b * p.fz * d;
		const good =
			sure * worth(u, v) - (1 - sure) * (worth(-u, -v) + HABITS.lost + 0.002) + 0.003 * turned;
		out.push({ do: 'dribble', x: u * d, z: v * d, worth: good + HABITS.run.ease * calm });
	}
}

export function think(g: Game, p: Player, pressed: number): Plan {
	const d = g.dir(p.team as Team);
	const [u, v] = [p.x * d, p.z * d];
	const out: Plan[] = [];
	const facing = (52.5 * d - p.x) * p.fx - p.z * p.fz > 0;
	if (u > 22 && facing && p.line !== 'keeper') {
		let covered = 0;
		for (const o of g.players) {
			if (o.team === p.team || o.id >= REFEREE || o.line === 'keeper') continue;
			const [a, b] = [o.x * d - u, o.z * d - v];
			const along = a * (52.5 - u) - b * v;
			const far = long(52.5 - u, v);
			if (along > 0 && Math.abs(a * -v - b * (52.5 - u)) / far < 0.9 + long(a, b) * 0.09) covered++;
		}
		out.push({
			do: 'shot',
			worth:
				xg(u, v) * (covered ? 1 / (1 + 0.8 * covered) : 1.1) * HABITS.shot.sees - HABITS.shot.waste
		});
	}
	passes(g, p, out);
	if (p.line !== 'keeper') runs(g, p, out);
	if (u < -26 && pressed < 2.6) out.push({ do: 'clear', worth: HABITS.clear });
	let [best, top]: [Plan, number] = [{ do: 'clear', worth: -1 }, -1e6];
	for (const plan of out) {
		// Nobody sees everything, and under pressure less.
		const seen = plan.worth + g.dice.about() * (0.0035 + 0.004 * clamp(1 - pressed / 4, 0, 1));
		if (seen > top) [best, top] = [plan, seen];
	}
	return best;
}

/** The ball as it leaves for a shot: at a corner of the goal, less exactly from further off. */
export function shotAt(g: Game, p: Player, power = 1): void {
	const { ball, dice } = g;
	const d = g.dir(p.team as Team);
	const far = long(52.5 * d - ball.x, ball.z);
	const wild = (0.028 + 0.05 * (1 - p.skill)) * (far + 5) * HABITS.shot.wild * 0.75;
	const z = (dice.chance(0.5) ? 1 : -1) * dice.within(1.5, 3.3) + dice.about() * wild;
	// Whoever leans back lifts it: more fly over the bar than into the grass.
	const y = Math.max(
		dice.within(0.15, 2.1) + (dice.about() * 0.62 + HABITS.shot.high) * wild,
		0.13
	);
	const speed = power * dice.within(21, 28.5) * (far < 12 ? 0.85 : 1);
	const time = Math.max(far / (speed * (1 - 0.0045 * far)), 0.22);
	const b = lob(ball, 52.5 * d, z, y, time, dice.about() * 0.09);
	Object.assign(ball, { vx: b.vx, vy: b.vy, vz: b.vz, spin: b.spin });
}
