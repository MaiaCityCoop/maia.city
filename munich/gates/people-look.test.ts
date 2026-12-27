// People who pass for people: what a crowd wears, how bodies differ, that faces have relief and
// clothes lie over what is under them, and what one person may cost at each distance.
import { expect, test } from 'bun:test';
import { type Person, idleArms, someone } from '../engine/people/crowd';
import type { Packed } from '../engine/people/library';
import { skinOf } from '../engine/people/colours';
import { DYE } from '../engine/people/look/cloth.glsl';
import { satchel } from '../engine/people/models/carry';
import type { Fine } from '../engine/people/models/paint';
import { standsOff } from '../engine/people/models/strap';
import { B, moved, solve } from '../engine/people/motion/bones';
import { hold } from '../engine/people/motion/clips';
import { STRIDES, walkPose } from '../engine/people/motion/gait';
import { ARMS } from '../engine/people/motion/stances';
import { MODELS } from '../engine/people/pieces';
import { DARK } from '../engine/people/skin';
import { type Look, lookOf } from '../engine/people/wardrobe';

const CROWD = 3000;
const crowd = (season: 'summer' | 'autumn' | 'winter', more: Partial<Person> = {}): Look[] =>
	Array.from({ length: CROWD }, (_, i) => lookOf(someone(i * 13 + 5, more), season));
const parts = (c: number) => [c >> 16, (c >> 8) & 255, c & 255];
/** How strong a colour is, 0 to 1, and its hue in degrees. */
function strength(c: number): [strong: number, hue: number] {
	const [r, g, b] = parts(c) as [number, number, number];
	const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
	const d = high - low || 1;
	const hue = high === r ? ((g - b) / d) % 6 : high === g ? (b - r) / d + 2 : (r - g) / d + 4;
	return [high < 70 ? 0 : (high - low) / high, ((hue * 60 + 360) % 360) as number];
}
const share = (looks: Look[], is: (l: Look) => boolean) => looks.filter(is).length / looks.length;

test('a crowd wears navy, black, grey, white, denim and beige, and now and then a strong colour', () => {
	for (const season of ['summer', 'autumn', 'winter'] as const) {
		const looks = crowd(season);
		const strong = share(looks, (l) => {
			const [s, hue] = strength(l.colours[2]!);
			return s > 0.42 && (hue < 190 || hue > 250);
		});
		const yellow = share(looks, (l) => {
			const [s, hue] = strength(l.colours[2]!);
			return s > 0.42 && hue > 35 && hue < 70;
		});
		expect(strong).toBeGreaterThan(0.02);
		expect(strong).toBeLessThan(0.18);
		expect(yellow).toBeLessThan(0.03);
	}
	const white = share(crowd('summer'), (l) => Math.min(...parts(l.colours[2]!)) > 170);
	expect(white).toBeGreaterThan(0.18);
	expect(white).toBeLessThan(0.4);
});

test('no two bodies are alike: heights, shoulders, bellies, bent backs, faces and hair', () => {
	const looks = crowd('summer');
	const heights = looks.map((l) => l.scale * 1.77).sort((a, b) => a - b);
	expect(heights[Math.floor(CROWD * 0.95)]! - heights[Math.floor(CROWD * 0.05)]!).toBeGreaterThan(
		0.22
	);
	for (const of of [
		(l: Look) => Math.round(l.build!.shoulders),
		(l: Look) => Math.round(l.build!.stoop),
		(l: Look) => l.face,
		(l: Look) => l.pieces.find((p) => p.startsWith('hair-'))! + l.style
	] as ((l: Look) => unknown)[])
		expect(new Set(looks.map(of)).size).toBeGreaterThan(4);
	expect(share(looks, (l) => Math.round(l.build!.belly) > 2)).toBeGreaterThan(0.05);
	const children = crowd('summer', { kind: 'child' });
	expect(Math.max(...children.map((l) => l.scale * 1.77))).toBeLessThan(1.52);
	expect(Math.min(...children.map((l) => l.head))).toBeGreaterThan(1.08);
});

const made = (name: string, fine: Fine): Packed => MODELS.find((m) => m.name === name)!.make(fine);

/** How far out a ray from the middle of the body last meets a model, or 0. */
function reach({ data }: Packed, y: number, round: number, from: readonly [number, number]) {
	const [dx, dz] = [Math.sin(round), -Math.cos(round)];
	let far = 0;
	for (let i = 0; i < data.length; i += 24) {
		const [ax, ay, az] = [data[i]! - from[0], data[i + 1]! - y, data[i + 2]! - from[1]];
		const [bx, by, bz] = [data[i + 8]! - from[0], data[i + 9]! - y, data[i + 10]! - from[1]];
		const [cx, cy, cz] = [data[i + 16]! - from[0], data[i + 17]! - y, data[i + 18]! - from[1]];
		if (Math.min(ay, by, cy) > 0 || Math.max(ay, by, cy) < 0) continue;
		// Seen along the ray the triangle is flat: across it, and up.
		const [au, bu, cu] = [ax * -dz + az * dx, bx * -dz + bz * dx, cx * -dz + cz * dx];
		const area = (bu - au) * (cy - ay) - (cu - au) * (by - ay);
		if (Math.abs(area) < 1e-12) continue;
		const s = (-au * (cy - ay) + (cu - au) * ay) / area;
		const t = (-(bu - au) * ay + au * (by - ay)) / area;
		if (s < 0 || t < 0 || s + t > 1) continue;
		const at = (x: number, z: number) => x * dx + z * dz;
		far = Math.max(far, at(ax, az) * (1 - s - t) + at(bx, bz) * s + at(cx, cz) * t);
	}
	return far;
}
const ROUND = Array.from({ length: 24 }, (_, i) => ((i + 0.37) / 24) * Math.PI * 2);

test('a face has a nose, brows, eye sockets, lips and a chin, and no two are the same', () => {
	const faces = [0, 1, 2, 3, 4, 5, 6].map((i) => made(i ? `head-${i}` : 'head', 'closest'));
	const front = (m: Packed, x: number, y: number) => reach(m, y, 0, [x, 0]);
	for (const m of faces) {
		const nose = front(m, 0, 1.623);
		const cheek = front(m, 0.04, 1.623);
		expect(nose - cheek).toBeGreaterThan(0.024);
		expect(front(m, 0.0305, 1.676) - front(m, 0.0305, 1.665)).toBeGreaterThan(0.0015);
		expect(front(m, 0, 1.585) - front(m, 0, 1.574)).toBeGreaterThan(0.002);
		expect(front(m, 0, 1.557) - front(m, 0, 1.535)).toBeGreaterThan(0.01);
	}
	for (let i = 0; i < faces.length; i++)
		for (let j = 0; j < i; j++) {
			const apart = [1.557, 1.585, 1.604, 1.623, 1.64, 1.676].flatMap((y) =>
				[0, 0.6, 1.2].map((a) =>
					Math.abs(reach(faces[i]!, y, a, [0, 0]) - reach(faces[j]!, y, a, [0, 0]))
				)
			);
			expect(Math.max(...apart)).toBeGreaterThan(0.0015);
		}
});

test('clothes lie over what is under them, a few steps away and before the eye', () => {
	for (const fine of [true, 'closest'] as const)
		for (const end of ['', '-w']) {
			const [skin, legs] = [made(end ? 'head-3' : 'head', fine), made(`trousers${end}`, fine)];
			for (const cut of ['shirt', 'jacket', 'coat', 'puffer']) {
				const cloth = made(cut + end, fine);
				for (const round of ROUND) {
					for (const y of [0.9, 0.94, 0.98, 1.01]) {
						const [over, under] = [cloth, legs].map((m) => reach(m, y, round, [0, 0.006]));
						if (under) expect([cut, y, round, over! > under!]).toEqual([cut, y, round, true]);
					}
					for (const y of [1.38, 1.4]) {
						const [over, under] = [cloth, skin].map((m) => reach(m, y, round, [0, 0.012]));
						if (under) expect([cut, y, round, over! > under!]).toEqual([cut, y, round, true]);
					}
				}
			}
		}
});

test('sleeves have a lining, and a person costs what their distance allows', () => {
	for (const cut of ['long', 'thick', 'short'])
		for (const fine of [true, 'closest'] as const) {
			const { data } = made(cut, fine);
			let inside = 0;
			for (let i = 0; i < data.length; i += 8)
				if (Math.floor(data[i + 4]!) === 2 && data[i + 7]! < 0.2) inside++;
			expect(inside).toBeGreaterThan(20);
		}
	const cost = (fine: Fine) => (look: Look) =>
		look.pieces.reduce((sum, name) => {
			const model = MODELS.find((m) => m.name === name)!;
			return sum + model.make(fine === 'closest' && !model.closest ? true : fine).triangles;
		}, 0);
	const looks = crowd('winter').slice(0, 300);
	const mean = (fine: Fine) => looks.map(cost(fine)).reduce((a, b) => a + b, 0) / looks.length;
	expect(mean('closest')).toBeLessThan(17000);
	expect(mean(true)).toBeLessThan(6000);
	expect(mean(false)).toBeLessThan(1700);
});

test('the strap of a bag lies on the clothes it is worn over, and never in them', () => {
	for (const sex of ['man', 'woman'] as const)
		for (const under of ['light', 'over', 'padded'] as const) {
			const who = { sex, under };
			const front = satchel(true, who).corners.filter(
				({ p }) => p[2] < 0 && p[1] > 1.1 && p[1] < 1.4 && Math.abs(p[0]) < 0.1
			);
			expect(front.length).toBeGreaterThan(20);
			const gaps = front.map(({ p }) => -p[2] - standsOff(who, p[0], p[1], 2, -1));
			expect(Math.min(...gaps)).toBeGreaterThan(0);
			expect(Math.max(...gaps)).toBeLessThan(0.045);
		}
	const wardrobe = new Set(MODELS.map((m) => m.name));
	for (const under of ['-over', '-padded', '-over-w', '-padded-w', '-w'])
		for (const bag of ['backpack', 'satchel']) expect(wardrobe.has(bag + under)).toBe(true);
});

test('nobody walks with bent knees: the leg one stands on is nearly straight', () => {
	const knee = (phase: number, stride: number) =>
		(-walkPose(phase, stride).shinL![0]! * 180) / Math.PI;
	for (const stride of STRIDES)
		for (let phase = 0; phase < 0.33; phase += 0.02) {
			const bent = knee(phase, stride);
			expect(bent, `${stride} m, ${phase}`).toBeLessThan(phase > 0.22 ? 18.5 : 25);
		}
});

test('summer clothes are not one uniform: skirts, long dresses, bare shoulders, cropped trousers', () => {
	const looks = crowd('summer');
	const has = (name: string) => share(looks, (l) => l.pieces.includes(name));
	for (const [name, least] of [
		['dress', 0.05],
		['midi', 0.03],
		['skirt', 0.03],
		['cropped', 0.06],
		['none', 0.08],
		['shorts', 0.15]
	] as const)
		expect([name, has(name) > least]).toEqual([name, true]);
	// Half of all legs are neither black nor navy.
	const light = share(looks, (l) => Math.max(...parts(l.colours[3]!)) > 90);
	expect(light).toBeGreaterThan(0.5);
});

test('a skirt is wider at its hem than at the hips and hangs in flutes', () => {
	for (const [name, low, hip] of [
		['dress-w', 0.55, 0.9],
		['midi', 0.33, 0.9],
		['skirt', 0.58, 0.92]
	] as const) {
		const at = (y: number) =>
			ROUND.map((round) => reach(made(name, 'closest'), y, round, [0, 0.005]));
		const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
		const edge = at(low);
		expect(mean(edge)).toBeGreaterThan(mean(at(hip)) * 1.2);
		const waves = edge.map((v, i) => Math.abs(v - (edge.at(i - 1)! + edge[(i + 1) % 24]!) / 2));
		expect(Math.max(...waves)).toBeGreaterThan(0.012);
	}
});

test('couples walk hand in hand, and their hands meet', () => {
	const arm = ARMS.find((a) => a.name === 'hand')!.at(0);
	const bones = solve(arm);
	const palm = (side: 1 | -1) =>
		moved(bones[side > 0 ? B.handR : B.handL]!, [side * 0.188, 0.79, -0.01]);
	// Two who walk 58 cm apart: the right hand of the left one, the left hand of the right one.
	const [a, b] = [palm(1), palm(-1)];
	expect(Math.abs(a.x - 0.29 - (b.x + 0.29))).toBeLessThan(0.05);
	expect(Math.abs(a.y - b.y)).toBeLessThan(0.01);
	const looks = ['handRight', 'handLeft'].map((arms) => lookOf(someone(77, { arms }), 'summer'));
	expect(looks[0]!.right).toBe(hold('hand'));
	expect(looks[1]!.left).toBe(hold('hand'));
});

test('those who stand about hold their arms in many ways', () => {
	const ways = new Map<string, number>();
	for (let seed = 0; seed < 600; seed++) {
		const n = seed * 7919 + 13;
		const { right, left } = lookOf(someone(n, { arms: idleArms(n, 'stand') }), 'summer');
		ways.set(`${right} ${left}`, (ways.get(`${right} ${left}`) ?? 0) + 1);
	}
	const most = Math.max(...ways.values());
	expect(ways.size).toBeGreaterThan(4);
	expect(most / 600).toBeLessThan(0.62);
	// Folded arms lie before the chest: both hands at the other side, neither inside the body.
	const bones = solve(ARMS.find((a) => a.name === 'folded')!.at(0));
	for (const side of [1, -1] as const) {
		const hand = moved(bones[side > 0 ? B.handR : B.handL]!, [side * 0.188, 0.79, -0.01]);
		expect(hand.x * side).toBeLessThan(-0.08);
		expect(hand.y).toBeGreaterThan(1.1);
		expect(hand.z).toBeLessThan(-0.13);
	}
});

/** The corners of a model as they stand in a pose, metres. */
function posed({ data }: Packed, bones: ReturnType<typeof solve>): number[][] {
	const out: number[][] = [];
	for (let i = 0; i < data.length; i += 8) {
		const [x, y, z, , , both, share] = data.subarray(i, i + 8) as unknown as number[];
		const p = moved(bones[both! % 32]!, [x!, y!, z!]);
		if (share! > 0.004) p.lerp(moved(bones[Math.floor(both! / 32) % 32]!, [x!, y!, z!]), share!);
		out.push([p.x, p.y, p.z]);
	}
	return out;
}

/** Whether a triangle lies before a point, seen from the front. */
function covers([a, b, c]: number[][], [x, y, z]: number[]): boolean {
	const area = (b![0]! - a![0]!) * (c![1]! - a![1]!) - (c![0]! - a![0]!) * (b![1]! - a![1]!);
	const u = ((x! - a![0]!) * (c![1]! - a![1]!) - (c![0]! - a![0]!) * (y! - a![1]!)) / area;
	const v = ((b![0]! - a![0]!) * (y! - a![1]!) - (x! - a![0]!) * (b![1]! - a![1]!)) / area;
	if (!(u >= 0 && v >= 0 && u + v <= 1)) return false;
	return a![2]! + u * (b![2]! - a![2]!) + v * (c![2]! - a![2]!) < z!;
}

test('no knee comes through the front of a coat in a step', () => {
	for (const of of ['', '-w']) {
		const [coat, legs] = [made(`coat${of}`, true), made(`trousers${of}`, true)];
		let [bare, all] = [0, 0];
		for (let phase = 0; phase < 1; phase += 0.125) {
			const bones = solve(walkPose(phase, 1.42));
			const [over, under] = [posed(coat, bones), posed(legs, bones)];
			under.forEach((p, i) => {
				const [y, z] = [legs.data[i * 8 + 1]!, legs.data[i * 8 + 2]!];
				if (y < 0.6 || y > 0.95 || z > -0.045) return;
				all++;
				for (let t = 0; t < over.length; t += 3) if (covers(over.slice(t, t + 3), p)) return;
				bare++;
			});
		}
		expect(all).toBeGreaterThan(200);
		expect(bare / all).toBeLessThan(0.01);
	}
});

test('shirts and jackets drop straight from the chest: no corset, no bell at the hip', () => {
	for (const cut of ['shirt', 'jacket', 'shirt-w', 'jacket-w']) {
		const cloth = made(cut, 'closest');
		const sides = [Math.PI / 2, Math.PI * 1.5];
		const wide = (y: number) =>
			sides.map((a) => reach(cloth, y, a, [0, 0.006])).reduce((a, b) => a + b, 0);
		const [chest, waist, hip] = [wide(1.29), wide(1.1), wide(0.9)];
		expect([cut, waist / chest > (cut.endsWith('w') ? 0.93 : 0.96)]).toEqual([cut, true]);
		expect([cut, hip / chest < (cut.endsWith('w') ? 1.17 : 1.09)]).toEqual([cut, true]);
		expect([cut, hip / waist < 1.2]).toEqual([cut, true]);
	}
});

test('parted hair falls to both sides of a face, never across an eye', () => {
	const { data } = made('hair-long', 'closest');
	expect(data.length).toBeGreaterThan(0);
	for (const name of ['hair-long', 'hair-long-1', 'hair-long-2', 'hair-long-3', 'hair-beanie'])
		for (const fine of [true, 'closest'] as const) {
			const m = made(name, fine).data;
			let across = 0;
			for (let i = 0; i < m.length; i += 8)
				if (Math.floor(m[i + 4]!) === 1 && Math.abs(m[i]!) < 0.05 && m[i + 2]! < -0.06)
					if (m[i + 1]! < 1.69) across++;
			expect([name, fine, across]).toEqual([name, fine, 0]);
		}
});

test('hands are busy: in winter in pockets, on straps, or swinging little', () => {
	const walk = { place: 'shop', loop: {} } as unknown as Partial<Person>;
	const held = (season: 'summer' | 'winter', name: string) =>
		share(crowd(season, walk), (l) => l.right === hold(name) || l.left === hold(name));
	expect(held('winter', 'pockets')).toBeGreaterThan(0.3);
	expect(held('summer', 'pockets')).toBeGreaterThan(0.1);
	expect(held('winter', 'strap')).toBeGreaterThan(0.06);
	expect(held('summer', 'strap')).toBeGreaterThan(0.06);
	expect(held('summer', 'calm')).toBeGreaterThan(0.2);
});

/** How high whatever is no cloth of the legs reaches at a place on the ground. */
function shoeUnder(data: Float32Array, x: number, z: number): number {
	let top = 0;
	for (let i = 0; i < data.length; i += 24) {
		if (Math.floor(data[i + 4]!) === 3) continue;
		const [bx, bz] = [data[i + 8]! - data[i]!, data[i + 10]! - data[i + 2]!];
		const [cx, cz] = [data[i + 16]! - data[i]!, data[i + 18]! - data[i + 2]!];
		const [px, pz] = [x - data[i]!, z - data[i + 2]!];
		const area = bx * cz - cx * bz;
		const [s, t] = [(px * cz - pz * cx) / area, (pz * bx - px * bz) / area];
		if (!(s >= 0 && t >= 0 && s + t <= 1)) continue;
		top = Math.max(top, data[i + 1]! * (1 - s - t) + data[i + 9]! * s + data[i + 17]! * t);
	}
	return top;
}

test('trousers lie on the shoe and hair grows down before the ear', () => {
	for (const name of ['trousers', 'trousers-w'])
		for (const fine of [true, 'closest'] as const) {
			const { data } = made(name, fine);
			// The lowest point of the hem in front, and how high the shoe is right under it.
			let hem = [0, 1, 0];
			for (let i = 0; i < data.length; i += 8) {
				const at = [data[i]!, data[i + 1]!, data[i + 2]!];
				const front = at[2]! < -0.02 && Math.abs(Math.abs(at[0]!) - 0.09) < 0.025;
				if (Math.floor(data[i + 4]!) === 3 && front && at[1]! < hem[1]!) hem = at;
			}
			const gap = hem[1]! - shoeUnder(data, hem[0]!, hem[2]!);
			expect([name, fine, gap < 0.015, gap > -0.02]).toEqual([name, fine, true, true]);
		}
	const { data } = made('hair-short', 'closest');
	let burn = 1.7;
	for (let i = 0; i < data.length; i += 8) {
		const [x, y, z] = [Math.abs(data[i]!), data[i + 1]!, data[i + 2]!];
		if (x > 0.06 && z < -0.008 && z > -0.045) burn = Math.min(burn, y);
	}
	expect(burn).toBeLessThan(1.65);
});

test('black cloth and dark faces are no holes, neither in the shade nor under a grey sky', () => {
	const soft = (a: number, b: number, v: number) => {
		const t = Math.min(Math.max((v - a) / (b - a), 0), 1);
		return t * t * (3 - 2 * t);
	};
	/** 0 to 255 on the screen for a grey of so much reflection, through the camera's own curve. */
	const shown = (reflects: number, light: number) => {
		const v = light * reflects * (1 + DARK.most * (1 - soft(DARK.from, DARK.to, reflects)));
		const film = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081);
		return 255 * Math.max(film, 0) ** (1 / 2.2);
	};
	// Estimated light on people: in the shade of a street, and in the overcast.
	const [shade, grey] = [0.285, 0.4];
	const cloth = 0.95 * (0x1d / 255) ** 2.2 + DYE;
	expect(shown(cloth, shade)).toBeGreaterThan(15);
	expect(shown(cloth, grey)).toBeGreaterThan(22);
	expect(shown(cloth, grey)).toBeLessThan(45);
	const skin = Math.min(
		...Array.from({ length: 400 }, (_, i) => (parts(skinOf(i, 1))[1]! / 255) ** 2.2)
	);
	expect(shown(skin * 1.22, shade)).toBeGreaterThan(20);
});
