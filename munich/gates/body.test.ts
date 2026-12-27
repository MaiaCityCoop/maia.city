// The body of the one who looks, held against bodies: measures of real hands, feet that stay where
// they were put down, a hand that does not slip off its pole, joints that bend one way only.
import { describe, expect, test } from 'bun:test';
import {
	type Camera,
	OrthographicCamera,
	PerspectiveCamera,
	type SkinnedMesh,
	Vector3
} from 'three';
import {
	BODY,
	BONES,
	boneOf,
	PALM,
	PER_SIDE,
	right,
	trunk,
	WRIST
} from '../engine/guest/body/bones';
import { Bars, PALMS } from '../engine/guest/body/bars';
import { STUFF } from '../engine/guest/body/clay';
import { newDoing } from '../engine/guest/body/doing';
import { Bones } from '../engine/guest/body/figure';
import { BodyMesh, shadeOf } from '../engine/guest/body/mesh';
import {
	bendOf,
	corners,
	gripped,
	HZ,
	legOf,
	handOf,
	OUTFITS,
	placed,
	shapeOf,
	shoesFace,
	walked,
	thumbSkin,
	walks
} from '../engine/guest/body/measure';
import { glance, newGlance } from '../engine/guest/body/glance';
import { bodyOf, newBody } from '../engine/guest/body/somebody';
import { Follow } from '../engine/guest/body/follow';
import { type Rail, Tells } from '../engine/guest/body/from';
import { inBoat, inTram, onSeats } from '../engine/guest/body/watch';
import { newTraveller } from '../engine/guest/travel';
import { newCam } from '../engine/move/wish';
import { HOLD, onOar } from '../engine/play/boats/ride/strokes';

const p = new Vector3();
const summer = OUTFITS[0]!;

test('hands have the measures of hands', () => {
	const { tip, inner, outer, thick } = handOf(shapeOf(summer));
	// DIN 33402: men 0.189 +- 0.01 long, both sexes 0.175 to 0.19; breadth 0.078 to 0.09.
	expect(-tip).toBeGreaterThan(0.18);
	expect(-tip).toBeLessThan(0.196);
	expect(outer - inner).toBeGreaterThan(0.078);
	expect(outer - inner).toBeLessThan(0.092);
	expect(thick).toBeLessThan(0.02);
}, 30000);

test('skin knows its back from its palm, the same on both sides of every seam', () => {
	const { apart, back, palm } = thumbSkin(shapeOf(summer));
	expect(apart).toBeLessThan(0.02);
	// The ball of the thumb seen from its nail's side is a back too, though it lies low.
	expect(back).toBeGreaterThan(0.85);
	expect(palm).toBeLessThan(0.15);
});

describe('the shape', () => {
	test('stays below 25,000 triangles in every outfit, its shadow and its mirror image included', () => {
		for (const o of OUTFITS) {
			const { body, plain } = shapeOf(o);
			expect((body.index!.count + plain.index!.count) / 3).toBeLessThan(25000);
		}
	});
	test('has whole normals and is held by bones that exist', () => {
		for (const o of OUTFITS)
			for (const g of [shapeOf(o).body, shapeOf(o).plain]) {
				for (const [normal, weights, bone] of corners(g)) {
					if (Math.abs(normal - 1) > 1e-3 || Math.abs(weights - 1) > 1e-3) throw new Error('torn');
					if (bone >= BONES) throw new Error('no such bone');
				}
			}
	});
});

describe('clothes', () => {
	test('show their outside: shoes, soles and laces, sleeves and legs', () => {
		const out = shoesFace(shapeOf(summer).body);
		for (const stuff of [STUFF.shoe, STUFF.sole, STUFF.knit])
			expect([stuff, out.get(stuff)! > 60]).toEqual([stuff, true]);
	});
});

describe('somebody who stands and walks', () => {
	test('stands on the floor, not in it and not over it', () => {
		const [body, doing, bones] = [newBody(), newDoing(), new Bones()];
		doing.eye.y = 1.7;
		for (let i = 0; i < 60; i++) bones.pose(bodyOf(body, doing, 1 / HZ));
		for (const s of [0, 1]) {
			const x = s ? -BODY.hip[0] : BODY.hip[0];
			const y = placed(body, bones, right('foot') + s * PER_SIDE, [x, 0, 0]).y;
			expect(Math.abs(y)).toBeLessThan(0.004);
		}
	});
	test.each([0.7, 1.4, 3.2])('puts feet down at %p m/s and leaves them there', (speed) => {
		const { slip, down, deepest } = walked(speed);
		expect(down).toBeGreaterThan(100);
		expect(slip).toBeLessThan(0.0015);
		expect(deepest).toBeGreaterThan(-0.012);
	});
	test('steps on every stair where it is', () => {
		const [body, doing] = [newBody(), newDoing()];
		doing.up = (_left, ahead) => Math.max(0, Math.floor(ahead / 0.3)) * 0.165;
		for (let i = 0; i < 5 * HZ; i++) {
			walks(doing, 0.8, i / HZ);
			doing.eye.y = 1.7 + Math.max(0, (doing.ahead / 0.3) * 0.165);
			bodyOf(body, doing, 1 / HZ);
			for (const f of body.feet)
				if (f.t >= 1) expect(f.up).toBeCloseTo(doing.up(f.left, f.ahead), 4);
		}
	});
	test('gives the same journey for the same input', () => {
		const run = () => {
			const [body, doing, bones] = [newBody(), newDoing(), new Bones()];
			for (let i = 0; i < 200; i++) {
				walks(doing, 1.4, i / HZ);
				if (i > 90) doing.hands[0].does = 'wave';
				bones.pose(bodyOf(body, doing, 1 / HZ));
			}
			return bones.list.flatMap((m) => m.elements);
		};
		expect(run()).toEqual(run());
	});
});

describe('hands that hold', () => {
	test('do not slip while the tram brakes, turns and rocks', () => {
		const { slip, off } = gripped();
		expect(slip).toBeLessThan(0.002);
		// And the pole really runs through the hand.
		expect(off).toBeLessThan(0.016);
	});
	test('fingers close around thin and thick things and never bend backwards', async () => {
		const { grip } = await import('../engine/guest/body/hand/holds');
		const out = new Float64Array(20);
		let last = Infinity;
		for (const r of [6, 12, 17, 25, 40]) {
			grip(r, 1, out);
			const curl = out[9]! + out[10]! + out[11]!;
			expect(curl).toBeLessThan(last);
			last = curl;
			for (let i = 4; i < 20; i++) if (i % 4) expect(out[i]!).toBeGreaterThanOrEqual(0);
		}
	});
});

test('whoever sits keeps their chest where it is while the head turns and nods', () => {
	const [doing, body, bones] = [newDoing(), newBody(), new Bones()];
	const chest = (yaw: number, pitch: number) => {
		doing.sits = { at: [0, 0, 0], face: 0, high: 0.44, feet: null };
		doing.eyeAt(0, 1.2, 0);
		Object.assign(doing.eye, { yaw, pitch });
		for (let i = 0; i < 90; i++) bones.pose(bodyOf(body, doing, 1 / HZ));
		// The middle between the shoulders: they themselves may turn a little with the head.
		const [x, y, z] = BODY.shoulder;
		const out = placed(body, bones, right('upper'), [x, y, z], new Vector3());
		return out.add(placed(body, bones, right('upper') + PER_SIDE, [-x, y, z])).multiplyScalar(0.5);
	};
	const rest = chest(0, 0);
	for (const [yaw, pitch] of [
		[0.9, 0],
		[-0.9, 0],
		[0, -0.85],
		[0.9, -0.85]
	] as const) {
		const to = chest(yaw, pitch);
		expect(Math.abs(to.y - rest.y)).toBeLessThan(0.03);
		expect(Math.abs(to.x - rest.x)).toBeLessThan(0.03);
		expect(Math.abs(to.z - rest.z)).toBeLessThan(0.05);
	}
});

describe('sitting down and standing up', () => {
	test('moves nothing faster than a body moves, and knees bend one way', () => {
		const [body, doing, bones] = [newBody(), newDoing(), new Bones()];
		doing.on = 'bus';
		const seen = [
			[right('fore'), WRIST[0], WRIST[1] + BODY.fore, WRIST[2]],
			[right('shin'), BODY.hip[0], BODY.hip[1] - BODY.thigh, 0],
			[trunk('hips'), 0, BODY.hips, 0],
			[PALM + boneOf(2, 2), WRIST[0], WRIST[1] - 0.18, WRIST[2]]
		];
		const was = seen.map(() => new Vector3());
		let tall = 1.7;
		for (let i = 0; i < 6 * HZ; i++) {
			const sits = i > 60 && i < 220;
			doing.sits = sits ? { at: [0, 0, 0], face: 0, high: 0.45, feet: null } : null;
			tall += ((sits ? 1.2 : 1.7) - tall) * (1 - Math.exp(-1 / HZ / 0.25));
			doing.eyeAt(0, tall, 0);
			bones.pose(bodyOf(body, doing, 1 / HZ));
			seen.forEach(([b, ...at], k) => {
				const now = placed(body, bones, b!, at);
				if (i > 2) expect(now.distanceTo(was[k]!) * HZ).toBeLessThan(4.2);
				was[k]!.copy(now);
			});
			for (const s of [0, 1]) {
				// The shin's front looks behind the thigh's, never in front of it.
				expect(bendOf(bones, s)).toBeLessThan(0.02);
			}
		}
	});
});

describe('the body of a walker who takes lifts', () => {
	test('rows on the Kleinhesseloher See with both hands on the oars one sees', () => {
		const { watch, boating, boat } = inBoat('rowboat');
		expect(watch.go.t.on?.ride).toBe(boat);
		const handle: number[] = [];
		let [worst, long, short] = [0, -9, 9];
		const held = () => {
			for (const s of [0, 1] as const) {
				onOar(boating.craft!.oars[s], s, -HOLD + 0.012, handle);
				watch.held(s, 0.0172, p);
				worst = Math.max(worst, Math.hypot(p.x - handle[0]!, p.y - handle[1]!, p.z - handle[2]!));
				[long, short] = [Math.max(long, p.z), Math.min(short, p.z)];
			}
		};
		watch.for(2, { ahead: 1 }).for(8, { ahead: 1, side: 0.2 }, held);
		// Then down at the right hand, which is where everybody looks, and at the left one.
		watch.for(1, { ahead: 1, turn: 0.016, tilt: -0.022 }, held).for(6, { ahead: 1 }, held);
		watch.for(1, { ahead: 1, turn: -0.032 }, held).for(6, { ahead: 1 }, held);
		// The hands really travel, and are where the handles are the whole time.
		expect(long - short).toBeGreaterThan(0.5);
		expect(worst).toBeLessThan(0.012);
	}, 60_000);
	test('takes the pole when the tram brakes, with the hand on that side, and lets go to walk on', () => {
		const { watch, cabin } = inTram();
		const door = cabin.doors[0]!;
		expect(watch.go.t.on?.ride.kind).toBe('tram');
		expect(watch.own.doing.hands[0].does).toBe('hang');
		// Two steps to the right stands the pole of the door; in between there is only the bar above.
		watch.for(0.5, { side: 1 });
		const [first, r] = [new Vector3(), 0.017];
		watch.for(9 - watch.go.time);
		const s = watch.own.doing.hands[0].does === 'hold' ? 0 : 1;
		expect(s).toBe(0);
		watch.held(s, r, first);
		const x = door.side * (cabin.floor.half - 0.72);
		const z = door.at[2] + Math.sign(first.z - door.at[2]) * (door.wide / 2 + 0.05);
		expect(Math.hypot(first.x - x, first.z - z)).toBeLessThan(0.01);
		watch.for(4, {}, () => expect(watch.held(s, r, p).distanceTo(first)).toBeLessThan(0.004));
		watch.for(1, { ahead: 1 });
		expect(watch.own.doing.hands.every((h) => h.does === 'hang')).toBe(true);
	});
	test('asks the tram to stop with a finger on the button, while the other hand holds on', () => {
		const { watch } = inTram(true);
		watch.for(0.5, { side: 1 }).for(8 - watch.go.time);
		watch.for(0.8, { act: true });
		expect(watch.go.t.asked).toBe(true);
		const does = () => watch.own.state.hands.map((h) => h.does);
		expect(does()).toEqual(['hold', 'press']);
		watch.for(1.5);
		expect(does()).toEqual(['hold', 'hang']);
	});
});

describe('the body of a walker between lifts, and in the seats of the street', () => {
	test('gets out, turns to a driver who goes on, and waves', () => {
		const own = new Tells(newDoing());
		const t = newTraveller({ x: 0, z: 0, zoom: 0, yaw: 0, tilt: 0 });
		const tells = (time: number) => {
			own.tell(t, time);
			return own.doing.hands.map((h) => h.does).join(' ');
		};
		Object.assign(own.last, { kind: 'car', time: 3 });
		expect([3.2, 4.5, 7].map(tells)).toEqual(['hang hang', 'wave hang', 'hang hang']);
		// Nobody waves while walking away, or after a tram.
		t.m.walker.vx = 1.4;
		expect(tells(4.5)).toBe('hang hang');
		t.m.walker.vx = 0;
		own.last.kind = 'tram';
		expect(tells(4.5)).toBe('hang hang');
	});
	test('puts a hand on a rail that runs beside the steps', () => {
		const space = {
			floor: () => 0,
			rail: (x: number, _y: number, z: number, out: Rail) =>
				!!Object.assign(out, { x: x + 0.36, y: 0.95, z, wayX: 0, wayY: 0.5, wayZ: -0.86 })
		};
		const own = new Follow();
		const t = newTraveller({ x: 0, z: 0, zoom: 0, yaw: 0, tilt: 0 });
		t.m.cam.y = 1.7;
		for (let i = 0; i < 90; i++) own.step(t, i / HZ, 1 / HZ, { space, offers: [] });
		expect(own.state.hands.map((h) => h.does)).toEqual(['rest', 'hang']);
	});
	test('finds something for the hands in every seat of the street, and reaches it', () => {
		const kinds: string[] = [];
		onSeats((kind, own, bones) => {
			kinds.push(kind);
			for (const s of [0, 1] as const) {
				const [asked, hand] = [own.doing.hands[s], own.state.hands[s]];
				expect(`${kind} ${s} ${hand.does}`).toBe(`${kind} ${s} ${asked.does}`);
				// Knees bend, and the foot is where it was told to be: no leg is pulled long.
				expect(legOf(own.state, bones, s)).toBeLessThan((BODY.thigh + BODY.shin) * 0.999);
			}
			if (kind === 'motorcycle')
				expect(own.doing.hands.map((h) => h.does)).toEqual(['rest', 'rest']);
		});
		expect(kinds.sort()).toEqual(['bicycle', 'car', 'motorcycle', 'rickshaw', 'van']);
	});
});

describe('a head that turns by itself', () => {
	test('turns little and slowly, never on, and never against whoever looks', () => {
		const [g, cam] = [newGlance(), newCam()];
		const car = { x: 14, y: 1.1, z: -14 };
		let [last, fast, most] = [0, 0, 0];
		const step = (turn = 0) => {
			Object.assign(cam, { x: 0, y: 1.7, z: 0, pitch: 0, yaw: (yaw += turn) });
			glance(g, cam, car, 0, 0, 1 / HZ);
			fast = Math.max(fast, Math.abs(cam.yaw - yaw - last) * HZ);
			last = cam.yaw - yaw;
			most = Math.max(most, Math.abs(last));
		};
		let yaw = 0;
		for (let i = 0; i < 50; i++) step();
		expect(most).toBe(0);
		for (let i = 0; i < 300; i++) step();
		expect(most).toBeGreaterThan(0.15);
		expect(most).toBeLessThan((12.1 * Math.PI) / 180);
		expect(fast).toBeLessThan((8.1 * Math.PI) / 180);
		// They look away to the left: what the head does is what they do, and nothing more.
		const before = last;
		for (let i = 0; i < 30; i++) step(-0.03);
		expect(last).toBeCloseTo(before, 9);
	});
});

test('the four bones of each palm are where the light looks for them, to leave them out there', () => {
	const { list } = new Bars();
	for (const [s, first] of PALMS.entries())
		for (let i = first; i < first + 4; i++) expect(list[i]!.bone).toBe(PALM + s * PER_SIDE);
});

test('light falls on the body as this camera sees it, not as the last one did', () => {
	const { body: skin, plain } = shapeOf(summer);
	const body = new BodyMesh(skin);
	const shade = shadeOf(body, plain);
	const [first, second] = [new PerspectiveCamera(), new PerspectiveCamera()];
	second.rotation.set(0.4, 2, 0);
	second.updateMatrixWorld();
	const turn = () => [...body.inks.uToBody.value.elements];
	const sees = (mesh: SkinnedMesh, camera: PerspectiveCamera) => {
		mesh.onBeforeRender(
			...([null, null, camera] as unknown as Parameters<SkinnedMesh['onBeforeRender']>)
		);
		return turn();
	};
	const right = sees(body.mesh, second);
	sees(body.mesh, first);
	// Both have one material, and three hands its numbers over only for whichever comes first.
	expect(sees(shade, second)).toEqual(right);
});

test('casts its shadow into the maps of the sun, not into the six sides of a lamp', () => {
	const { body: shape, plain } = shapeOf(summer);
	const shade = shadeOf(new BodyMesh(shape), plain);
	const drawn = (from: Camera) => {
		shade.onBeforeShadow(
			...([null, shade, from, from] as unknown as Parameters<SkinnedMesh['onBeforeShadow']>)
		);
		return plain.drawRange.count;
	};
	expect([drawn(new OrthographicCamera()), drawn(new PerspectiveCamera())]).toEqual([Infinity, -1]);
	plain.setDrawRange(0, -1);
});

test('no clock, no dice, nothing thrown away in a frame', async () => {
	const files = new Bun.Glob('**/!(stage).ts').scanSync(`${import.meta.dir}/../engine/guest/body`);
	for (const f of files) {
		const text = await Bun.file(`${import.meta.dir}/../engine/guest/body/${f}`).text();
		expect(text.match(/Math\.random|Date\.now|performance\.now/)?.[0] ?? '').toBe('');
	}
	const { heapStats } = await import('bun:jsc');
	const [body, doing, bones] = [newBody(), newDoing(), new Bones()];
	const run = (n: number) => {
		for (let i = 0; i < n; i++) {
			walks(doing, 1.4, i / HZ);
			bones.pose(bodyOf(body, doing, 1 / HZ));
		}
		Bun.gc(true);
		return heapStats().objectCount;
	};
	const before = run(300);
	expect(run(3000) - before).toBeLessThan(200);
});
