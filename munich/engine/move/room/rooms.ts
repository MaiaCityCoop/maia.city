// Draws the rooms of the tram or bus one rides in, or whose open door one stands before: two calls
// for each of its bodies, none at all for whoever walks. What falls through the windows is asked of
// the houses beside the tram, so a square is brighter inside than a narrow street.
import { type BufferGeometry, Group, type Matrix4, Mesh, Vector3 } from 'three';
import type { Air } from '../../part';
import { follow } from '../../render/gather/movers';
import { onlyOnCard } from '../../render/once';
import { sky } from '../../sky/uniforms';
import { type Sides, sidesOf, town } from '../../traffic/look/beside';
import { BUS_CABIN, TRAM_CABINS } from '../cabins';
import { type Cabin, newPose, type Pose, type Ride, type Trip } from '../ride';
import { planOf, type Room, roomOf } from './index';
import { looks, type OwnUniforms, roomUniforms, type RoomUniforms } from './look';
import { Sheet } from './sheet';
import type { Plan } from './stuff';

/** The longest thing of the street has four bodies. */
export const BODIES = 4;

const KNOWN: readonly Cabin[] = [...Object.values(TRAM_CABINS), BUS_CABIN];
const rooms = new Map<Cabin['floor'], Room>();
/** How many draw them: with the last one they go. */
let users = 0;
/** The room of a cabin, built when it is first asked for; a guest's cabin shares the floor of ours.
 * Nobody asks for its corners again, which are six megabytes for all five. */
const roomFor = (cabin: Cabin): Room | undefined => {
	const own = KNOWN.find((c) => c.floor === cabin.floor);
	if (!own) return;
	let room = rooms.get(own.floor);
	if (!room) {
		room = roomOf(own);
		for (const g of [room.body, room.glass]) onlyOnCard(g);
		rooms.set(own.floor, room);
	}
	return room;
};

type Body = { solid: Mesh; clear: Mesh; own: OwnUniforms; of: Cabin['floor'] | null };

/** Light over pi that a house front sends back, and how much of the sky it takes. */
const FRONT = 0.42;
const STREET = 0.17;
/** An eye gets used to a room: the day in it counts for more than next to the day outside. */
const USED_TO = 1.7;
/** Metres before and behind the car's middle at which the street is asked, and what each counts. */
const PLACES = [-7, -3.5, 0, 3.5, 7].map((at, i) => [at, [1, 2, 3, 2, 1][i]! / 9] as const);
/** What the bands of light send down, in the city's units. */
const LAMPS = 12;
/** How much more of it there is at night, as the picture shows it. */
const BY_NIGHT = 0.85;

const sun = new Vector3();
const tone = new Vector3();
const sides: Sides = [9, 9, 16, 16];

/** What stands outside one side: `to` is 1 for the left. Written into `high` and `low`. */
export function outsideOf(
	[left, right, tallL, tallR]: Sides,
	to: 1 | -1,
	high: Vector3,
	low: Vector3
): void {
	const [far, tall] = to > 0 ? [left, tallL] : [right, tallR];
	const [farO, tallO] = to > 0 ? [right, tallR] : [left, tallL];
	const { uFill, uBounce, uLand } = sky;
	const up = Math.max(sun.y, 0.03);
	const shade = tone.set(
		uFill.value.r * 0.62 + uBounce.value.r * 0.35,
		uFill.value.g * 0.62 + uBounce.value.g * 0.35,
		uFill.value.b * 0.62 + uBounce.value.b * 0.35
	);
	// The sun lights the front that looks at it, down to where the other side's shadow ends.
	const across = -sun.x * to;
	const edge = tallO - ((far + farO) * up) / Math.max(across, 1e-3);
	const lit = across > 0 ? Math.min(Math.max((tall - edge) / tall, 0), 1) * across : 0;
	const shadow = (across > 0 ? tallO : tall) * (Math.abs(sun.x) / up);
	const street = Math.min(Math.max(1 - (shadow - (across > 0 ? farO : far)) / 6, 0), 1);
	// Elevations up to sixty degrees count: over that the car's own roof is in the way.
	const open = Math.min(Math.max(1 - Math.atan2(tall - 1.6, far) / 1.05, 0), 1);
	for (const [k, c] of (['r', 'g', 'b'] as const).entries()) {
		const land = Math.max(uLand.value[c] - uFill.value[c], 0);
		const wall = FRONT * (shade.getComponent(k) + (land / up) * lit);
		high.setComponent(k, wall * (1 - open) + uFill.value[c] * 1.15 * open);
		low.setComponent(k, STREET * (shade.getComponent(k) + land * street));
	}
}

const [high, low] = [new Vector3(), new Vector3()];
const place = newPose();
/**
 * What stands outside both sides, taken at some places before and behind: so the light in a car
 * grows and fades as it passes a gap between two houses, and does not jump.
 */
function around(p: Pose, [highL, lowL, highR, lowR]: [Vector3, Vector3, Vector3, Vector3]): void {
	for (const v of [highL, lowL, highR, lowR]) v.set(0, 0, 0);
	for (const [ahead, share] of PLACES) {
		Object.assign(place, p);
		place.x += p.fx * ahead;
		place.z += p.fz * ahead;
		if (town.walls) sidesOf(town.walls, place, sides);
		outsideOf(sides, 1, high, low);
		highL.addScaledVector(high, share * USED_TO);
		lowL.addScaledVector(low, share * USED_TO);
		outsideOf(sides, -1, high, low);
		highR.addScaledVector(high, share * USED_TO);
		lowR.addScaledVector(low, share * USED_TO);
	}
}

const next = newPose();
const turns: [number, number] = [0, 0];
/** How far the bodies before and behind this one are turned to its left: tangents of half of it. */
export function bentTo(ride: Ride, body: number, p: Pose, now: number): readonly [number, number] {
	for (const [i, k] of [body - 1, body + 1].entries()) {
		turns[i] = 0;
		if (!ride.cabins[k] || !ride.pose(now, k, next)) continue;
		// Its way forward as this body sees it: metres to the left for each one ahead.
		const left = next.fx * p.fz - next.fz * p.fx;
		const ahead = next.fx * p.fx + next.fz * p.fz;
		turns[i] = Math.tan(Math.atan2(left, ahead) / 2);
	}
	return turns;
}

export class Rooms {
	readonly object = new Group();
	/** The light of the day and the lamps in there; the people aboard are lit by it too. */
	readonly u: RoomUniforms = roomUniforms();
	private readonly bodies: Body[] = [];
	private readonly sheet = new Sheet();
	/** Frames in which something stands ready without a size, so that nobody waits at a door. */
	private early = 5;

	constructor() {
		users++;
		this.u.uSheet.value = this.sheet.texture;
		this.object.name = 'saloon';
		this.object.matrixAutoUpdate = false;
	}

	private body(k: number): Body {
		const known = this.bodies[k];
		if (known) return known;
		const { solid, clear, own } = looks(this.u);
		const mesh = (material: typeof solid, order: number) => {
			const m = new Mesh<BufferGeometry>(undefined, material);
			m.matrixAutoUpdate = m.frustumCulled = m.visible = false;
			m.receiveShadow = true;
			m.renderOrder = order;
			this.object.add(m);
			return m;
		};
		const fresh = { solid: mesh(solid, 0), clear: mesh(clear, 4), own, of: null };
		follow(fresh.solid, solid);
		this.bodies[k] = fresh;
		return fresh;
	}

	/** The measures of body number `k`, once it stands. */
	own = (k: number): OwnUniforms | undefined => this.bodies[k]?.own;

	/** The first frames build the rooms one by one, and let the graphics card read the recipe. */
	private prepare(): void {
		if (this.early <= 0) return;
		const cabin = KNOWN[--this.early]!;
		const room = roomFor(cabin)!;
		const b = this.body(0);
		if (b.of) return;
		for (const [mesh, g] of [
			[b.solid, room.body],
			[b.clear, room.glass]
		] as const) {
			mesh.geometry = g;
			mesh.matrix.makeScale(0, 0, 0);
			mesh.matrixWorldNeedsUpdate = true;
			mesh.visible = this.early > 0;
		}
	}

	/** Puts body number `k` in its place, or takes it away; `turns` are those of its two joints. */
	put(
		k: number,
		cabin: Cabin | null,
		at: Matrix4,
		turns: readonly [number, number],
		open: number
	): void {
		if (k === 0) this.prepare();
		const room = cabin && roomFor(cabin);
		if (!room) {
			const b = this.bodies[k];
			if (b?.of) {
				b.solid.visible = b.clear.visible = false;
				b.of = null;
			}
			return;
		}
		const b = this.body(k);
		if (b.of !== cabin.floor) {
			b.of = cabin.floor;
			measure(planOf(cabin), b.own);
			b.solid.geometry = room.body;
			b.clear.geometry = room.glass;
			b.solid.visible = b.clear.visible = true;
		}
		b.own.uSpan.value.w = open;
		b.own.uJoint.value.set(turns[0], turns[1], 0);
		for (const mesh of [b.solid, b.clear]) {
			mesh.matrix.copy(at);
			mesh.matrixWorldNeedsUpdate = true;
		}
	}

	/** The day outside a body at this pose, the lamps, and what the screens say. */
	light(p: Pose, air: Air, kind: 'tram' | 'bus', trip: Trip): void {
		const { u } = this;
		const l = sky.uLightDir.value;
		const k = 1 / Math.max(Math.hypot(p.fx, p.fz), 1e-6);
		sun.set((l.x * p.fz - l.z * p.fx) * k, l.y, (l.x * p.fx + l.z * p.fz) * k);
		around(p, [u.uHighL.value, u.uLowL.value, u.uHighR.value, u.uLowR.value]);
		// The lamps burn all day long in trams and buses. In the evening the camera opens for the dark
		// street, and the same lamps fill the room with light.
		u.uLamp.value.set(1, 0.95, 0.87).multiplyScalar(LAMPS * (1 + BY_NIGHT * air.night));
		u.uLampSeen.value.set(1, 0.97, 0.92).multiplyScalar(3.4);
		// All that comes in is thrown from wall to wall before it is gone.
		const soft = u.uSoft.value.copy(u.uHighL.value).add(u.uHighR.value);
		soft.add(u.uLowL.value).add(u.uLowR.value).multiplyScalar(0.105);
		soft.addScaledVector(u.uLamp.value, 0.042);
		u.uGlow.value = 0.95 - 0.2 * air.night;
		this.sheet.write(kind, trip);
	}

	dispose(): void {
		for (const { solid, clear } of this.bodies)
			for (const { material } of [solid, clear]) if (!Array.isArray(material)) material.dispose();
		this.sheet.dispose();
		if (--users > 0) return;
		// Whoever rides next has them built anew, one in a frame as before.
		for (const { body, glass } of rooms.values()) for (const g of [body, glass]) g.dispose();
		rooms.clear();
	}
}

function measure(p: Plan, own: OwnUniforms): void {
	const { up, top, wall, back, front, cabin } = p;
	own.uRoom.value.set(wall, up + 0.835, up + 1.92, top);
	own.uSpan.value.set(up, back, front, 0);
	const [a = 99, b = 99, c = 99] = cabin.doors.map((d) => d.at[2]);
	own.uDoorAt.value.set(a, b, c);
}
