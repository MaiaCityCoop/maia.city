// The people in the festival halls against what one knows of the real evening: a litre glass that
// holds a litre and weighs what it weighs, glasses that meet and do not go through each other, a
// glass on the boards or in a hand and never in the air, children with lemonade and early to bed,
// a day that goes from orderly to merry, and a full hall for few draw calls.
import { describe, expect, test } from 'bun:test';
import { Matrix4, ShaderLib, Vector3 } from 'three';
import { bandClips, PLAY } from '../engine/wiesn/inside/life/band/poses';
import { Bodies, missed, ROOM } from '../engine/wiesn/inside/life/bodies';
import { openChest } from '../engine/wiesn/inside/life/chest';
import { CLIPS, clip, poses, ROUND, ROWS, SLOT, WIDTH } from '../engine/wiesn/inside/life/clips';
import { Food, servedOn } from '../engine/wiesn/inside/life/food';
import { Glasses } from '../engine/wiesn/inside/life/glasses';
import { TEN } from '../engine/wiesn/inside/life/glass.glsl';
import { MOST } from '../engine/wiesn/inside/life/index';
import { HELD } from '../engine/wiesn/inside/life/limbs';
import { litres, LOAD, MUG } from '../engine/wiesn/inside/life/mug';
import { HALL_PERSON } from '../engine/wiesn/inside/life/person.glsl';
import { MOMENTS, momentsOf } from '../engine/wiesn/inside/life/pictures';
import { evenly } from '../engine/wiesn/inside/life/rounds';
import {
	fullAt,
	type Guest,
	levelOf,
	litresOf,
	musicAt,
	nowOf,
	tableStands,
	turnAt
} from '../engine/wiesn/inside/life/when';
import { isHere, rowsOf, type Soul, soulsOf } from '../engine/wiesn/inside/life/who';
import { BENCH, hallOf, TABLE } from '../engine/wiesn/inside/plan';
import { HallLight } from '../engine/wiesn/inside/hall/light';
import { TENTS } from '../engine/wiesn/site';

function all<T>(make: Generator<void, T>): T {
	for (;;) {
		const step = make.next();
		if (step.done) return step.value;
	}
}
const hall = hallOf(TENTS[0]!);
const { souls } = all(soulsOf(hall, new Matrix4()));
const guests = souls.filter((s): s is Soul & { guest: Guest } => !!s.guest);
const moves = all(poses());
const at = (row: number, x: number) =>
	moves.subarray((row * WIDTH + x) * 4, (row * WIDTH + x) * 4 + 4);
const rowOf = (name: string, share: number) => {
	const c = CLIPS[clip(name)]!;
	return c.row + Math.round(share * c.poses);
};
/** A bone of a row as a matrix. */
const bone = (row: number, b: number) =>
	new Matrix4().set(
		...([...at(row, b * 3), ...at(row, b * 3 + 1), ...at(row, b * 3 + 2)] as unknown as [
			...[number, number, number, number, number, number],
			...[number, number, number, number, number, number]
		]),
		...([0, 0, 0, 1] as const)
	);
const says = (row: number) => {
	const [table = 0, meet = 0, mouth = 0, lids = 0] = at(row, 48);
	const [lipY = 0, lipZ = 0, drinks = 0, sway = 0] = at(row, 49);
	return { table, meet, mouth, lids, lipY, lipZ, drinks, sway, grip: at(row, 50)[3]! };
};
/** A point in somebody's own frame, in the city's. */
function inCity(s: Soul, x: number, z: number): [number, number] {
	const [c, i] = [Math.cos(s.heading), Math.sin(s.heading)];
	return [s.x + c * x - i * z, s.z + i * x + c * z];
}

describe('the litre glass', () => {
	test('holds a litre up to its line, and ten of them weigh over twenty kilos', () => {
		expect(litres()).toBeGreaterThan(0.98);
		expect(litres()).toBeLessThan(1.06);
		expect(LOAD).toBeGreaterThan(20);
		expect(MUG.high).toBeCloseTo(0.196, 2);
	});
	test('stands on the boards whenever it is said to', () => {
		for (const c of CLIPS.filter((c) => c.stance !== 'floor'))
			for (let k = 0; k <= c.poses; k++) {
				const s = says(c.row + k);
				if (s.table < 0.999) continue;
				const foot = new Vector3().setFromMatrixPosition(bone(c.row + k, 15));
				expect(Math.abs(foot.y - TABLE.high)).toBeLessThan(0.02);
				expect(Math.abs(foot.z + BENCH.out)).toBeLessThan(TABLE.wide / 2 - MUG.r + 0.01);
			}
	});
	test('is in the palm of whoever holds it', () => {
		for (const c of CLIPS)
			for (let k = 0; k <= c.poses; k++) {
				const row = c.row + k;
				if (says(row).grip < 0.99) continue;
				const palm = new Vector3(0.182, 0.795, -0.035).applyMatrix4(bone(row, 8));
				const hold = new Vector3(HELD.off, HELD.up, 0).applyMatrix4(bone(row, 15));
				expect(palm.distanceTo(hold)).toBeLessThan(0.06);
			}
	});
	test('is at the lips when somebody drinks', () => {
		for (const name of ['drink', 'toast', 'toasts', 'draught']) {
			const c = CLIPS[clip(name)]!;
			let drank = 0;
			for (let k = 0; k <= c.poses; k++) {
				const s = says(c.row + k);
				if (s.drinks < 0.99) continue;
				drank++;
				const mug = bone(c.row + k, 15);
				const lips = new Vector3(0, s.lipY, s.lipZ);
				const rim = lips.applyMatrix4(mug.invert());
				expect(Math.abs(rim.y - MUG.high)).toBeLessThan(0.025);
				expect(Math.hypot(rim.x, rim.z)).toBeLessThan(MUG.r + 0.02);
			}
			expect(drank).toBeGreaterThan(2);
		}
	});
	test('ten of a waitress do not stand in each other', () => {
		TEN.forEach((a, i) => {
			for (const b of TEN.slice(i + 1)) {
				const beside = Math.hypot(a[0] - b[0], a[2] - b[2]);
				expect(beside > 2 * MUG.r || Math.abs(a[1] - b[1]) > MUG.high - 0.02).toBe(true);
			}
		});
	});
});

describe('a toast', () => {
	/** Where everybody's glass is in the city when the glasses meet. */
	const row = rowOf('toast', 0.275);
	const foot = new Vector3().setFromMatrixPosition(bone(row, 15));
	const glass = (s: Soul) => inCity(s, foot.x + s.meet[0], foot.z);
	test('brings glasses together that touch and do not go through each other', () => {
		expect(says(row).meet).toBeGreaterThan(0.95);
		let met = 0;
		for (let n = 0; n < 40; n++) {
			const own = guests.filter((g) => g.guest.table === n && !g.child);
			for (const [i, a] of own.entries()) {
				const [ax, az] = glass(a);
				const off = own
					.filter((_, k) => k !== i)
					.map((b) => {
						const [bx, bz] = glass(b);
						return Math.hypot(ax - bx, az - bz);
					});
				const least = Math.min(...off);
				expect(least).toBeGreaterThan(2 * MUG.r - 0.002);
				if (least < 2 * MUG.r + 0.012) met++;
			}
		}
		expect(met).toBeGreaterThan(250);
	});
	test('is drunk by a table together', () => {
		const night = guests.filter((g) => !g.child && !tableStands(0, g.guest.table, 18));
		let seen = 0;
		for (let t = 3; t < ROUND; t += SLOT) {
			const table = Math.floor(t / SLOT) % 60;
			const own = night.filter((g) => g.guest.table === table);
			const toasting = own.filter((g) => turnAt(g.guest, t, 18).clip === clip('toast')).length;
			if (toasting < 3) continue;
			seen++;
			expect(toasting / own.length).toBeGreaterThan(0.6);
		}
		expect(seen).toBeGreaterThan(3);
	});
});

describe('the bodies', () => {
	test('keep their feet out of the floor and stand on the benches', () => {
		for (const c of CLIPS.filter((c) => c.mode !== 'step'))
			for (let k = 0; k <= c.poses; k += 3) {
				const soles = [11, 14].map((b) => {
					const side = b === 11 ? -0.1 : 0.1;
					return new Vector3(side, 0, 0.02).applyMatrix4(bone(c.row + k, b)).y;
				});
				const low = Math.min(...soles) - (c.stance === 'bench' ? BENCH.high : 0);
				expect(low).toBeGreaterThan(-0.05);
				if (c.stance === 'bench') expect(low).toBeLessThan(0.06);
			}
	});
	test('know every movement by a small picture of the same stance', () => {
		const moments = momentsOf(moves);
		expect(moments.length).toBe(ROWS);
		for (const c of CLIPS) {
			const [name] = MOMENTS[moments[c.row]!]!;
			expect(CLIPS[clip(name)]!.stance).toBe(c.stance);
		}
	});
	test('wear the moods on the faces the city gives them', () => {
		const chest = all(openChest());
		const light = new HallLight(hall, null as never);
		const { mesh } = new Bodies(all(Bodies.outfits([], chest)), chest, {}, light);
		const { vertexShader, fragmentShader } = ShaderLib.standard;
		const shader = { vertexShader, fragmentShader, uniforms: {} };
		mesh.material.onBeforeCompile(shader as never, null as never);
		expect([...missed]).toEqual([]);
		expect(shader.vertexShader).toContain('glassOf');
	}, 60_000);
	test('of the band are twelve and more, each with something to do', () => {
		const band = souls.filter((s) => s.does === 'play');
		expect(band.length).toBeGreaterThanOrEqual(12);
		expect(bandClips().length).toBe(Object.keys(PLAY).length);
		expect(band.some((s) => s.clip === clip('conduct'))).toBe(true);
		expect(band.some((s) => s.clip === clip('singer'))).toBe(true);
	});
});

describe('the day', () => {
	const seated = (hour: number) => guests.filter((g) => isHere(g, fullAt(hour), hour));
	test('begins at ten, is full at five and over at half past eleven', () => {
		expect(seated(9.5).length).toBe(0);
		expect(seated(12).length).toBeGreaterThan(guests.length * 0.3);
		expect(seated(17.5).length).toBeGreaterThan(guests.length * 0.9);
		expect(seated(23.6).length).toBe(0);
	});
	test('has children only until eight, and they never have beer', () => {
		const children = guests.filter((g) => g.child);
		expect(children.length).toBeGreaterThan(20);
		for (const g of children) {
			expect(isHere(g, fullAt(20.05), 20.05)).toBe(false);
			for (let t = 0; t < ROUND; t += 31)
				expect(['toast', 'drink', 'raise']).not.toContain(CLIPS[turnAt(g.guest, t, 18).clip]!.name);
		}
	});
	test('finds nobody on a bench at noon and nearly everybody at eight', () => {
		const up = (hour: number) => {
			const own = seated(hour);
			const on = own.filter((g) => CLIPS[turnAt(g.guest, 100, hour).clip]!.stance === 'bench');
			return on.length / own.length;
		};
		expect(up(12)).toBe(0);
		expect(up(16)).toBeLessThan(0.15);
		expect(up(20.5)).toBeGreaterThan(0.6);
	});
	test('makes nobody drink more than four and a half litres', () => {
		for (const g of guests.slice(0, 500)) expect(litresOf(g.seed, 23)).toBeLessThanOrEqual(4.5);
	});
	test('raises every glass when the band gives the sign', () => {
		let t = 0;
		while (musicAt(0, t, 20).song !== 'sign') t++;
		const own = seated(20).filter((g) => !g.child);
		const names = ['raise', 'sing'].map(clip);
		const high = own.filter((g) => names.includes(turnAt(g.guest, t + 3, 20).clip));
		expect(high.length / own.length).toBeGreaterThan(0.97);
	});
	test('comes round after a quarter of an hour, and a glass is only filled when it is empty', () => {
		for (const g of guests.slice(0, 200)) {
			const [one, two] = [nowOf(g.guest, 123.4, 19), nowOf(g.guest, 123.4 + ROUND, 19)];
			expect(two.a.clip).toBe(one.a.clip);
			expect(two.b.clip).toBe(one.b.clip);
			let last = levelOf(g.guest, 0, 19);
			for (let t = 5; t < ROUND; t += 5) {
				const now = levelOf(g.guest, t, 19);
				if (now > last) expect(now).toBeGreaterThan(0.9);
				last = now;
			}
		}
	});
});

describe('a full hall', () => {
	test('has five thousand guests and says of each what the shaders read', () => {
		expect(guests.length).toBeGreaterThan(5000);
		const { data } = rowsOf(souls);
		expect(data.some((v) => !Number.isFinite(v))).toBe(false);
	});
	test('is drawn in few calls, with room for all that is near', () => {
		const light = new HallLight(hall, null as never);
		const glasses = new Glasses({}, light, 10);
		const food = new Food(hall, light);
		// Bodies, small pictures, glasses and food.
		const calls = 2 + glasses.meshes.length + food.meshes.length;
		expect(calls).toBeLessThanOrEqual(60);
		const chest = all(openChest());
		const chunks = (i: number, less: number) =>
			souls[i]!.look.pieces.reduce((sum, name) => {
				const id = chest.wardrobe.worn(souls[i]!.look, name);
				return (
					sum +
					chest.library.pieces[less ? id + less - 1 : chest.wardrobe.closest()[id] || id]!.chunks
				);
			}, 0);
		const mean = [0, 1, 2, 3].map((less) => {
			let sum = 0;
			for (let i = 200; i < 400; i++) sum += chunks(i, less);
			return sum / 200;
		});
		const [closest, fine, plain, small] = MOST.high;
		const most =
			closest * mean[0]! +
			(fine - closest) * mean[1]! +
			(plain - fine) * mean[2]! +
			(small - plain) * mean[3]!;
		expect(most * 1.1).toBeLessThan(ROOM);
		// Triangles of everything that can be in one picture.
		const far = (guests.length + 1200) * (glasses.meshes[3]!.geometry.index!.count / 3);
		expect(most * 32 + far).toBeLessThan(1_000_000);
	}, 60_000);
	test('has its food between the glasses, not under them', () => {
		const { things } = servedOn(hall);
		expect(things.length).toBeGreaterThan(1500);
		const seats = guests.filter((g) => g.guest.table < 60);
		for (const t of things.filter((t) => t.table < 60))
			for (const g of seats.filter((g) => g.guest.table === t.table)) {
				const [x, z] = inCity(g, 0.2, -0.5);
				expect(Math.hypot(x - t.x, z - t.z)).toBeGreaterThan(MUG.r + 0.1);
			}
	});
	test('has waitresses who walk whole rounds', () => {
		const walkers = souls.filter((s) => s.round);
		expect(walkers.length).toBeGreaterThan(30);
		for (const { round } of walkers) {
			const laps = (round!.pace * ROUND) / (round!.count * round!.step);
			expect(Math.abs(laps - Math.round(laps))).toBeLessThan(1e-6);
			expect(round!.pace).toBeLessThan(1.7);
		}
		expect(
			evenly([
				[0, 0],
				[10, 0],
				[10, 10],
				[0, 10]
			]).step
		).toBeCloseTo(0.5, 2);
	});
	test('has a shader of its own that says where everybody is', () => {
		expect(HALL_PERSON).toContain('Person personAt(int id, float time)');
		expect(HALL_PERSON).toContain('void bodyAt(');
		// The shape comes from the city's people, the row from the hall: a word of theirs that nobody
		// here has would leave every hall empty, as the program would not compile.
		const [, has] = HALL_PERSON.match(/struct Person \{([^}]*)\}/)!;
		const words = new Set(
			'x y z xy xz'.split(' ').concat(has!.replace(/\/\*[^]*?\*\//g, '').match(/\w+(?=[,;])/g)!)
		);
		const read = [...HALL_PERSON.matchAll(/\bp\.(\w+)/g)].map(([, word]) => word!);
		expect(read.filter((word) => !words.has(word))).toEqual([]);
	});
});
