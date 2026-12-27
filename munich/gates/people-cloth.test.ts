// The clothes and the stance of people one can walk up to: feet that stay where they stand, folds
// that gather where a limb bends, and what somebody costs at each distance.
import { expect, test } from 'bun:test';
import { someone } from '../engine/people/crowd';
import { FOLDS, heightsOf } from '../engine/people/look/folds';
import { B, JOINT, moved, solve } from '../engine/people/motion/bones';
import { clip, CLIPS, stanceOf } from '../engine/people/motion/clips';
import { walkPose } from '../engine/people/motion/gait';
import { STANCES, WAITING } from '../engine/people/motion/stances';
import type { V3 } from '../engine/people/models/shape';
import { MODELS } from '../engine/people/pieces';
import { type Look, lookOf } from '../engine/people/wardrobe';

test('whoever stands keeps both feet flat on one spot while the body sways', () => {
	const standing = [...STANCES.filter((s) => /stand|talk/.test(s.name)), ...WAITING];
	expect(standing.length).toBe(4);
	// Heel and ball.
	for (const s of standing)
		for (const side of ['L', 'R'] as const)
			for (const [z, y] of [
				[0.06, 0],
				[-0.15, 0]
			] as const) {
				const at = Array.from({ length: s.poses }, (_, k) =>
					moved(solve(s.at(k / s.poses))[B[`foot${side}`]]!, [JOINT[`foot${side}`][0], y, z])
				);
				for (const p of at) {
					expect(Math.abs(p.y)).toBeLessThan(0.002);
					expect(p.distanceTo(at[0]!)).toBeLessThan(0.003);
				}
			}
});

test('people stand on one leg or the other, or on both', () => {
	const ways = new Set(Array.from({ length: 60 }, (_, i) => stanceOf('stand', i * 13 + 5)));
	expect([...ways].sort()).toEqual([clip('stand'), clip('lounge'), clip('wait')].sort());
	expect(stanceOf('talk', 5)).toBe(clip('talk'));
	// What others know by its number stays where it was.
	expect(
		CLIPS.slice(0, 10)
			.map((c) => c.name)
			.join(' ')
	).toBe('walk0 walk1 walk2 stand talk sit dine rest dogWalk dogStand');
});

test('every garment has folds of its own, deep enough to be seen and never deeper than a hand', () => {
	const seen = new Set<string>();
	for (const name of FOLDS) {
		const h = heightsOf(name, 64, 80);
		const most = h.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
		const deep = Math.sqrt(h.reduce((s, v) => s + v * v, 0) / h.length);
		expect({ name, enough: deep > 0.0008, sane: most < 0.04 }).toEqual({
			name,
			enough: true,
			sane: true
		});
		seen.add(deep.toFixed(7));
	}
	expect(seen.size).toBe(FOLDS.length);
});

test('a bent sleeve and a bent trouser leg fold more at the joint than elsewhere', () => {
	const steep = (name: (typeof FOLDS)[number], from: number, to: number) => {
		const h = heightsOf(name, 64, 80);
		let sum = 0;
		for (let r = Math.floor(from * 80); r < to * 80; r++)
			for (let i = 0; i < 64; i++) sum += Math.abs(h[(r + 1) * 64 + i]! - h[r * 64 + i]!);
		return sum / (to - from);
	};
	// The elbow is at 0.47 of a sleeve, the knee at 0.51 of a leg.
	expect(steep('sleeveBentA', 0.38, 0.58)).toBeGreaterThan(steep('sleeveBentA', 0.7, 0.9));
	expect(steep('legBentA', 0.42, 0.62)).toBeGreaterThan(steep('legBentA', 0.72, 0.92));
});

/** How far a paint reaches from the middle of the right arm at a height, by turns around it. */
function around(data: Float32Array, paint: number, y: number): number[] {
	const far = new Array<number>(12).fill(0);
	for (let i = 0; i < data.length; i += 24) {
		if (Math.floor(data[i + 4]!) !== paint || data[i]! < 0) continue;
		const at = [i, i + 8, i + 16].map((j) => [
			data[j]! - 0.187,
			data[j + 1]! - y,
			data[j + 2]! - 0.012
		]);
		// Where its edges cross this height, and the straight line between those two places.
		const cut = [0, 1, 2].flatMap((k) => {
			const [a, b] = [at[k]!, at[(k + 1) % 3]!];
			if (a[1]! * b[1]! > 0 || a[1] === b[1]) return [];
			const t = a[1]! / (a[1]! - b[1]!);
			return [[a[0]! + (b[0]! - a[0]!) * t, a[2]! + (b[2]! - a[2]!) * t] as const];
		});
		for (let k = 0; cut.length > 1 && k <= 20; k++) {
			const [x, z] = [0, 1].map((n) => cut[0]![n]! + ((cut[1]![n]! - cut[0]![n]!) * k) / 20);
			const turn = Math.floor(((Math.atan2(x!, -z!) / Math.PI / 2 + 1) % 1) * 12);
			far[turn] = Math.max(far[turn]!, Math.hypot(x!, z!));
		}
	}
	return far;
}

test('no bare arm comes through a short sleeve, near or far', () => {
	for (const [name, hem] of [
		['short', 1.235],
		['short-w', 1.29]
	] as const)
		for (const fine of ['closest', true, false] as const) {
			const { data } = MODELS.find((m) => m.name === name)!.make(fine);
			for (const y of [hem + 0.012, hem + 0.03, hem + 0.05]) {
				const [skin, cloth] = [around(data, 0, y), around(data, 2, y)];
				const worst = Math.max(...skin.map((v, i) => (cloth[i] ? v - cloth[i]! : 0)));
				expect({ name, fine, y, through: worst > 0 }).toEqual({ name, fine, y, through: false });
			}
		}
});

/** A model as it lies on a posed body, as plain corners. */
function posed(data: Float32Array, bones: ReturnType<typeof solve>): V3[] {
	const out: V3[] = [];
	for (let i = 0; i < data.length; i += 8) {
		const [x, y, z, , , both, share] = data.subarray(i, i + 8) as unknown as number[];
		const p = moved(bones[both! % 32]!, [x!, y!, z!]);
		p.lerp(moved(bones[Math.floor(both! / 32) % 32]!, [x!, y!, z!]), share!);
		out.push([p.x, p.y, p.z]);
	}
	return out;
}
/** How far corners reach from an upright line at a height, by 24 turns around it. */
function girdle(list: readonly V3[], mx: number, mz: number, y: number): number[] {
	const far = new Array<number>(24).fill(0);
	for (let i = 0; i < list.length; i += 3) {
		const cut = [0, 1, 2].flatMap((k) => {
			const [a, b] = [list[i + k]!, list[i + ((k + 1) % 3)]!];
			if ((a[1] - y) * (b[1] - y) > 0 || a[1] === b[1]) return [];
			const t = (y - a[1]) / (b[1] - a[1]);
			return [[a[0] + (b[0] - a[0]) * t - mx, a[2] + (b[2] - a[2]) * t - mz] as const];
		});
		if (cut.length < 2) continue;
		// Where a ray of each turn meets the line between those two places.
		for (let n = 0; n < 24; n++) {
			const [dx, dz] = [Math.sin((n * Math.PI) / 12), -Math.cos((n * Math.PI) / 12)];
			const [u, v] = cut.slice(0, 2).map(([x, z]) => z * dx - x * dz) as [number, number];
			if (u * v > 0 || u === v) continue;
			const [p, q] = cut.slice(0, 2).map(([x, z]) => x * dx + z * dz) as [number, number];
			far[n] = Math.max(far[n]!, p + (q - p) * (u / (u - v)));
		}
	}
	return far;
}

test('trousers do not come through the shirt over them, however the hips sway', () => {
	const poses = [
		...[...STANCES, ...WAITING]
			.filter((s) => /stand|talk|lounge|wait/.test(s.name))
			.flatMap((s) => [0.1, 0.6].map((p) => [s.name + p, s.at(p)] as const)),
		...[0, 0.12, 0.25, 0.4, 0.62, 0.9].map((p) => [`walk${p}`, walkPose(p, 1.42)] as const)
	];
	const made = (name: string) => MODELS.find((m) => m.name === name)!.make('closest').data;
	for (const end of ['', '-w'])
		for (const wear of ['trousers', 'trousers-slim', 'shorts'])
			for (const [name, pose] of poses) {
				const bones = solve(pose);
				const [top, low] = [`shirt${end}`, wear + end].map((n) => posed(made(n), bones)) as [
					V3[],
					V3[]
				];
				const hip = moved(bones[B.hips]!, [0, 0.9, 0]);
				for (const y of [0, 0.02, 0.05]) {
					const [over, under] = [top, low].map((l) => girdle(l, hip.x, hip.z, hip.y + y)) as [
						number[],
						number[]
					];
					const out = Math.max(...under.map((v, i) => (over[i] ? v - over[i]! : 0)));
					expect({ wear: wear + end, name, y, out: out > 0.001 }).toEqual({
						wear: wear + end,
						name,
						y,
						out: false
					});
				}
			}
});

/** Square centimetres of a hand's breadth around a shoulder where the inside of cloth is seen. */
function open(list: readonly V3[], mid: V3, look: V3): number {
	const [N, R] = [40, 0.09];
	const long = Math.hypot(...look);
	const w = look.map((v) => v / long) as unknown as V3;
	const flat = Math.hypot(w[0], w[2]);
	const u: V3 = [w[2] / flat, 0, -w[0] / flat];
	const v: V3 = [w[1] * u[2], w[2] * u[0] - w[0] * u[2], -w[1] * u[0]];
	const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
	const seen = list.map((p): V3 => {
		const q: V3 = [p[0] - mid[0], p[1] - mid[1], p[2] - mid[2]];
		return [((dot(q, u) / R + 1) * N) / 2 - 0.5, ((dot(q, v) / R + 1) * N) / 2 - 0.5, dot(q, w)];
	});
	const near = new Float32Array(N * N).fill(9);
	const side = new Int8Array(N * N);
	for (let i = 0; i < seen.length; i += 3) {
		const [a, b, c] = [seen[i]!, seen[i + 1]!, seen[i + 2]!];
		const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
		if (Math.abs(area) < 1e-9) continue;
		const from = (k: 0 | 1) => Math.max(0, Math.ceil(Math.min(a[k], b[k], c[k])));
		const to = (k: 0 | 1) => Math.min(N - 1, Math.floor(Math.max(a[k], b[k], c[k])));
		for (let y = from(1); y <= to(1); y++)
			for (let x = from(0); x <= to(0); x++) {
				const s = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / area;
				const t = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / area;
				const far = a[2] + s * (b[2] - a[2]) + t * (c[2] - a[2]);
				if (s < 0 || t < 0 || s + t > 1 || far >= near[y * N + x]!) continue;
				near[y * N + x] = far;
				side[y * N + x] = area > 0 ? 1 : -1;
			}
	}
	// Most of what is seen is the outside, whichever way round that is.
	const [out, inside] = [1, -1].map((k) => side.reduce((n, v) => n + (v === k ? 1 : 0), 0));
	return Math.min(out!, inside!) * ((2 * R * 100) / N) ** 2;
}

test('nobody looks into a sleeve at the shoulder, near or far, still or in a step', () => {
	const poses = [{}, walkPose(0.02, 1.42), walkPose(0.52, 1.42)];
	const ways: V3[] = [
		[0, 0, 1],
		[0, 0, -1],
		[0, -1, 0.01],
		[-0.5, -0.5, 0.7],
		[-0.5, -0.5, -0.7]
	];
	for (const fine of ['closest', true, false] as const)
		for (const [top, arm] of [
			['shirt', 'short'],
			['shirt-w', 'short-w'],
			['shirt', 'long'],
			['jacket-w', 'thick-w'],
			['coat', 'thick']
		] as const)
			for (const [n, pose] of poses.entries()) {
				const bones = solve(pose);
				const list = [top, arm].flatMap((name) =>
					posed(MODELS.find((m) => m.name === name)!.make(fine).data, bones)
				);
				const at = moved(bones[B.chest]!, [0.18, 1.4, 0.01]);
				const gap = ways.reduce((sum, way) => sum + open(list, [at.x, at.y, at.z], way), 0);
				expect(gap, `${top} ${arm} ${fine} ${n}`).toBeLessThan(4);
			}
});

/** Triangles of one person as they are drawn: whole chunks of 32. */
function costs(): { all: number[]; clothes: number[] }[] {
	const made = new Map(
		MODELS.map((m) => {
			const fine = m.make(true).triangles;
			const plain = m.make(false).triangles;
			return [m.name, [m.closest ? m.make('closest').triangles : fine, fine, plain]] as const;
		})
	);
	const of = (l: Look, n: string) => {
		const cut = n === 'shirt' ? l.worn : n === 'trousers' ? l.fit : '';
		const own = n + (cut ? `-${cut}` : '');
		return made.get(own + (l.woman ? '-w' : '')) ?? made.get(own) ?? made.get(n) ?? [0, 0, 0];
	};
	return (['summer', 'winter'] as const).flatMap((season) =>
		Array.from({ length: 400 }, (_, i) => {
			const l = lookOf(someone(i * 13 + 5, {}), season);
			const sum = (list: string[]) =>
				[0, 1, 2].map((g) => list.reduce((s, n) => s + Math.ceil(of(l, n)[g]! / 32) * 32, 0));
			return {
				all: sum(l.pieces),
				clothes: sum(l.pieces.filter((n) => !/^(head|hair|glasses|sunglasses)/.test(n)))
			};
		})
	);
}

test('one person costs at most 12,000, 3,000 and 800 triangles up close, near and further off', () => {
	const list = costs();
	const mean = (g: number) => list.reduce((s, c) => s + c.all[g]!, 0) / list.length;
	expect(mean(0)).toBeLessThan(12000);
	expect(mean(1)).toBeLessThan(3000);
	expect(mean(2)).toBeLessThan(800);
});
