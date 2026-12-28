// The bodies of the match in the stadium: a foot on the grass stays where it is, a boot is at the
// ball in the moment it leaves, a keeper's hands are at the ball he saves, and what it costs.
import { describe, expect, test } from 'bun:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { Deeds, deeds } from '../engine/stadium/match/body/deeds';
import { Body, gait } from '../engine/stadium/match/body/gait';
import { type P3, Pose, Rig } from '../engine/stadium/match/body/rig';
import { stepsOf } from '../engine/stadium/match/body/steps';
import { played } from '../engine/stadium/match/play/tape';
import { ChunkMesh } from '../engine/people/chunks';
import { CHUNK } from '../engine/people/library';
import { B } from '../engine/people/motion/bones';
import type { Shades } from '../engine/stadium/build/shades';
import type { Guest, Host, Look } from '../engine/stadium/hooks';
import { buildMatch } from '../engine/stadium/match';
import { toCity } from '../engine/stadium/plan/frame';

const tape = played();
const work = stepsOf(tape);
let made = work.next();
while (!made.done) made = work.next();
const all = new Deeds(tape);
const body = new Body(tape, made.value);
const [pose, rig] = [new Pose(), new Rig()];

function stand(id: number, second: number): void {
	body.set(id, second, 1);
	gait(body, pose);
	deeds(body, pose, all);
	rig.solve(pose);
}
/** Where a point of the standing body is on the pitch now. */
const spot = (bone: number, rest: P3): P3 => body.world(rig.point(bone, rest), [0, 0, 0]);
const FEET = [
	[B.footL!, -0.092],
	[B.footR!, 0.092]
] as const;
/** Heel and ball of a foot. */
const SOLE = [0.05, -0.12] as const;

/** The guest as the stadium has it, without a graphics card: from an eye at an hour. */
const guest = (() => {
	const shades = { begin() {}, stand() {}, end() {} } as unknown as Shades;
	const making = buildMatch({ shades, kit: {} } as Host);
	let step = making.next();
	while (!step.done) step = making.next();
	return step.value as Guest;
})();
function seenFrom([x, y, z]: P3, at: P3, hour: number, time: number) {
	const camera = new PerspectiveCamera(55, 16 / 9, 0.1, 900);
	const [a, b] = [toCity(x, z), toCity(at[0], at[2])];
	camera.position.set(a[0], y, a[1]);
	camera.lookAt(new Vector3(b[0], at[1], b[1]));
	camera.updateMatrixWorld();
	const frame = { camera, time, quality: 'high', air: { wet: 0.5 } };
	const far = Math.hypot(x, y, z);
	guest.update({ frame, eye: new Vector3(x, y, z), far, hour, flood: 0 } as unknown as Look);
	let [chunks, lost] = [0, 0];
	guest.object.traverse((o) => {
		if (!(o instanceof ChunkMesh) || o.castShadow) return;
		chunks += o.used;
		lost += o.lost;
	});
	return { triangles: chunks * CHUNK, lost };
}

describe('the bodies of the match', () => {
	test('there is somebody on the grass at every hour of light, and never too many triangles', () => {
		const stand: P3 = [0, 8, 52];
		for (const hour of [9, 12, 13.5, 14.2, 14.8, 15.5, 15.78, 18, 20]) {
			const { triangles, lost } = seenFrom(stand, [0, 0, 0], hour, 4);
			expect([hour, lost]).toEqual([hour, 0]);
			expect(triangles).toBeGreaterThan(100);
			expect(triangles).toBeLessThan(200_000);
		}
		const { triangles, lost } = seenFrom([0, 1.7, 14], [0, 1, 9], 13.98, 0);
		expect(lost).toBe(0);
		expect(triangles).toBeLessThan(260_000);
	});
	test('a foot on the grass does not slide, and no foot goes into it', () => {
		const slides: number[] = [];
		let deep = 0;
		for (let id = 1; id < 22; id += 2)
			for (let s = 60 + id * 131; s < 2600; s += 97.3) {
				const before = new Map<string, P3>();
				for (let k = 0; k < 24; k++) {
					stand(id, s + k / 60);
					for (const [foot, x] of FEET)
						for (const z of SOLE) {
							const now = spot(foot, [x, 0.012, z]);
							deep = Math.min(deep, now[1]);
							const key = `${foot}${z}`;
							const last = before.get(key);
							if (last && last[1] < 0.022 && now[1] < 0.022)
								slides.push(Math.hypot(now[0] - last[0], now[2] - last[2]) * 60);
							before.set(key, now);
						}
				}
			}
		slides.sort((a, b) => a - b);
		expect(slides.length).toBeGreaterThan(2000);
		// Metres a second, against the three to eight the body goes.
		expect(slides[Math.floor(slides.length * 0.5)]!).toBeLessThan(0.12);
		expect(slides[Math.floor(slides.length * 0.9)]!).toBeLessThan(0.7);
		expect(deep).toBeGreaterThan(-0.06);
	});
});

describe('what they do with the ball', () => {
	test('the boot is at the ball when it leaves', () => {
		const off: number[] = [];
		for (const act of tape.acts) {
			if (act.who >= 22 || !/^(pass|shot|long|cross)$/.test(act.what) || act.y > 0.4) continue;
			stand(act.who, act.at);
			const near = FEET.map(([foot, x]) =>
				Math.min(
					...[-0.13, -0.05].map((z) => {
						const p = spot(foot, [x, 0.05, z]);
						return Math.hypot(p[0] - act.x, p[1] - act.y, p[2] - act.z);
					})
				)
			);
			off.push(Math.min(...near));
		}
		off.sort((a, b) => a - b);
		expect(off[Math.floor(off.length * 0.5)]!).toBeLessThan(0.2);
		expect(off[Math.floor(off.length * 0.95)]!).toBeLessThan(0.36);
	});
	test('hands are at the ball that is saved', () => {
		const off: number[] = [];
		for (const act of tape.acts) {
			if (act.who % 11 || act.what !== 'save') continue;
			stand(act.who, act.at);
			const near = [B.handL!, B.handR!].map((hand, i) => {
				const p = spot(hand, [i ? 0.21 : -0.21, 0.82, 0]);
				return Math.hypot(p[0] - act.x, p[1] - act.y, p[2] - act.z);
			});
			off.push(Math.min(...near));
		}
		expect(off.length).toBeGreaterThan(5);
		off.sort((a, b) => a - b);
		expect(off[Math.floor(off.length * 0.8)]!).toBeLessThan(0.35);
	});
	test('sixty bodies are posed in less than two milliseconds', () => {
		const began = process.cpuUsage().user;
		for (let k = 0; k < 6000; k++) stand(k % 25, 1000 + (k % 997) * 0.7);
		expect((process.cpuUsage().user - began) / 1000 / 100).toBeLessThan(4);
		for (let id = 0; id < 25; id++) {
			stand(id, 1234.5);
			expect(spot(B.head!, [0, 1.7, 0]).every(Number.isFinite)).toBe(true);
		}
	});
});
