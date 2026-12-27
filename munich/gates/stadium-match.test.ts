// The match in the stadium against real football: how far and how fast players run, how often they
// pass, shoot and score, that nobody runs through anybody, that the ball is only moved by feet,
// heads, hands and posts, that every second can be opened by itself, and what it costs to draw.
import { describe, expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { END, HALF, matchSecond, SECOND, stageAt } from '../engine/stadium/match/clock';
import { EVENTS, eventsBetween, excitement, mood, scoreAt } from '../engine/stadium/match/events';
import { played, SEED } from '../engine/stadium/match/play/tape';

const PLAY = new URL('../engine/stadium/match/play/', import.meta.url).pathname;
const tape = played();
const spot = () => ({ x: 0, z: 0, vx: 0, vz: 0, fx: 0, fz: 0 });
const inPlay = (s: number) => (s >= 0 && s < HALF) || (s >= SECOND && s < END);
const seconds = function* (step: number) {
	for (let s = 0; s < END; s += step) if (inPlay(s)) yield s;
};
const kicks = (what: RegExp, team: 0 | 1) =>
	tape.acts.filter((a) => what.test(a.what) && a.who < 22 && (a.who < 11 ? 0 : 1) === team).length;

describe('the match', () => {
	test('is played with sums and roots only, so every browser plays the same one', () => {
		for (const file of readdirSync(PLAY).filter((f) => !/^(tell|tape)\.ts$/.test(f))) {
			const code = readFileSync(PLAY + file, 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
			expect([
				file,
				code.match(/Math\.(?!sqrt|abs|min|max|floor|round|sign|imul)\w+|\*\*/g)
			]).toEqual([file, null]);
		}
	});
	test('players run ten to twelve kilometres, and never faster than nine metres a second', () => {
		const p = spot();
		const km: number[] = [];
		let top = 0;
		for (let id = 0; id < 22; id++) {
			let gone = 0;
			for (const s of seconds(0.25)) {
				tape.where(id, s, p);
				const speed = Math.hypot(p.vx, p.vz);
				top = Math.max(top, speed);
				gone += speed / 4000;
			}
			km.push(gone);
		}
		const field = km.filter((_, id) => id % 11);
		const mean = field.reduce((a, b) => a + b) / field.length;
		// Teams of the first league run 110 to 120 kilometres together.
		expect(mean).toBeGreaterThan(10);
		expect(mean).toBeLessThan(11.9);
		expect(Math.min(...field)).toBeGreaterThan(8);
		expect(Math.max(...field)).toBeLessThan(13);
		expect(Math.max(km[0]!, km[11]!)).toBeLessThan(6);
		expect(top).toBeGreaterThan(7.8);
		expect(top).toBeLessThan(9.4);
	});
	test('has the passes, shots, corners, fouls and goals of a real one', () => {
		for (const team of [0, 1] as const) {
			const passes = kicks(/^(pass|long|cross|throw|punt|header)$/, team);
			expect(passes).toBeGreaterThan(300);
			expect(passes).toBeLessThan(620);
			const shots = tape.acts.filter((a) => a.what === 'shot' && a.who >= team * 11);
			const own = shots.filter((a) => a.who < team * 11 + 11).length;
			expect(own).toBeGreaterThanOrEqual(8);
			expect(own).toBeLessThanOrEqual(20);
		}
		const count = (kind: string) => tape.told.filter((e) => e.kind === kind).length;
		expect(count('goal')).toBeGreaterThanOrEqual(2);
		expect(count('goal')).toBeLessThanOrEqual(4);
		expect(count('corner')).toBeGreaterThanOrEqual(5);
		expect(count('corner')).toBeLessThanOrEqual(16);
		expect(count('foul')).toBeGreaterThanOrEqual(14);
		expect(count('foul')).toBeLessThanOrEqual(36);
		expect(count('offside')).toBeLessThanOrEqual(9);
	});
});

describe('players and the ball', () => {
	test('nobody runs through anybody', () => {
		const all = Array.from({ length: 25 }, spot);
		let least = 9;
		for (const s of seconds(0.7)) {
			all.forEach((p, id) => tape.where(id, s, p));
			for (let i = 0; i < 25; i++)
				for (let j = i + 1; j < 25; j++)
					if (Math.max(all[i]!.z, all[j]!.z) < 40)
						least = Math.min(least, Math.hypot(all[i]!.x - all[j]!.x, all[i]!.z - all[j]!.z));
		}
		expect(least).toBeGreaterThan(0.45);
	});
	test('the ball keeps to the laws of balls', () => {
		const [a, b, c] = [spot3(), spot3(), spot3()];
		let [fastest, lowest] = [0, 9];
		const touched = new Set(
			tape.acts.flatMap((t) => [-1, 0, 1, 2].map((k) => Math.round(t.at * 20) + k))
		);
		const thrown = new Set(
			tape.told
				.filter((t) => /newball|post|half|end/.test(t.kind))
				.flatMap((t) => [-1, 0, 1, 2].map((k) => Math.round(t.at * 20) + k))
		);
		let pushed = 0;
		for (let i = 20; i < HALF * 20; i++) {
			tape.ballAt((i - 1) / 20, a);
			tape.ballAt(i / 20, b);
			tape.ballAt((i + 1) / 20, c);
			lowest = Math.min(lowest, b.y);
			if (thrown.has(i)) continue;
			const speed = Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z) * 20;
			fastest = Math.max(fastest, speed);
			const before = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * 20;
			const held = b.y > 1.05 && b.y < 1.2;
			// Faster than before without a foot, and not because it falls.
			if (!touched.has(i) && !held && speed > before + 1.4 && Math.abs(b.x) < 52.4) pushed++;
		}
		expect(fastest).toBeGreaterThan(22);
		// The hardest shots measured in the league leave the boot at 35 to 37 metres a second.
		expect(fastest).toBeLessThan(40);
		expect(lowest).toBeGreaterThan(0.09);
		expect(pushed).toBeLessThan(6);
	});
	test('whoever plays the ball can reach it', () => {
		const p = spot();
		let [far, stretched] = [0, 0];
		for (const t of tape.acts) {
			if (t.who >= 22 || /fall|joy|slide|save|catch|place|pick/.test(t.what)) continue;
			tape.where(t.who, t.at, p);
			const off = Math.hypot(p.x - t.x, p.z - t.z);
			// Into a tackle a leg is stretched out, and the whole body goes after it.
			if (t.what === 'tackle') stretched = Math.max(stretched, off);
			else far = Math.max(far, off);
		}
		expect(far).toBeLessThan(1.3);
		expect(stretched).toBeLessThan(1.4);
	});
});
const spot3 = () => ({ x: 0, y: 0, z: 0 });

describe('the clock and the story', () => {
	test('is played twice a day, and the same second is always the same second', () => {
		expect(matchSecond(14, 0)).toBe(0);
		expect(matchSecond(14.5, 12)).toBe(1812);
		expect(matchSecond(20.25, 0)).toBe(2700);
		expect(stageAt(matchSecond(14.8, 0))).toBe('break');
		expect(stageAt(matchSecond(13.5, 0))).toBe('warmup');
		expect(matchSecond(10, 0)).toBeNull();
		expect(played(SEED).at).toEqual(tape.at);
	}, 30_000);
	test('the crowd knows exactly the goals that fall', () => {
		const goals = tape.told.filter((e) => e.kind === 'goal');
		const known = EVENTS.filter((e) => e.kind === 'goal');
		expect(known.map((e) => [e.at, e.side])).toEqual(
			goals.map((e) => [Math.round(e.at * 10) / 10, e.side ? 'guest' : 'home'])
		);
		for (const goal of known) {
			expect(excitement(goal.at + 1, goal.side)).toBeGreaterThan(0.9);
			expect(mood(goal.at + 3, goal.side)).toBeGreaterThan(0.8);
		}
		const [home, guest] = scoreAt(END);
		expect(home + guest).toBe(goals.length);
		expect(eventsBetween(0, END + 1).length).toBeGreaterThan(60);
	});
});
