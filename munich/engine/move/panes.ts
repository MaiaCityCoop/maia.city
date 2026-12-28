// Hangs the glass where somebody sits: in the windows on both sides of a tram or a bus, or in the
// windscreen in front of a driver. And finds out whether the sun reaches this street just now.
import { Matrix4, type Vector3 } from 'three';
import type { Air } from '../part';
import { sky } from '../sky/uniforms';
import { poseOf, type Wheels } from './drive';
import { frameOf } from './garage';
import { Glass, type Room } from './glass';
import { MAKES } from './makes';
import type { Mover } from './mover';
import { type Cabin, newPose } from './ride';
import type { Space } from './space';
import { screenOf } from './things/cockpit';
import { SILL, TOP } from './room/shell';

/** How far ahead of the eye houses are looked for that stand in the sun, in steps that grow. */
const [STEPS, FIRST, GROW] = [15, 2.4, 1.32];

/** Whether the light of the sun or the moon gets here between the roofs. */
export function sunny(
	space: Space,
	at: { x: number; y: number; z: number },
	to: Pick<Vector3, 'x' | 'y' | 'z'>
): boolean {
	let far = FIRST;
	for (let i = 0; i < STEPS; i++, far *= GROW)
		if (!space.free(at.x + to.x * far, at.y + to.y * far, at.z + to.z * far, 0.1, 0.6))
			return false;
	return true;
}

const pose = newPose();
const body = new Matrix4();
const pane = new Matrix4();

export class Panes {
	private readonly glass = new Glass(2);
	readonly object = this.glass.object;
	private sun = true;
	private looked = -1;
	private readonly room: Room = {
		...{ ceiling: 1, half: 5, lamps: 0.6, lit: false },
		...{ pace: 0, wipes: false }
	};

	/** `inside` is false once the eye has left the head. */
	update(m: Mover, inside: boolean, now: number, air: Air, space: Space): void {
		const w = inside && m.way === 'wheel' ? m.wheels : null;
		const r = inside && m.way === 'ride' ? m.rider : null;
		const { kind } = r?.ride ?? { kind: '' };
		if (w && MAKES[w.make].wheels === 4) this.screen(w);
		else if (r && (kind === 'tram' || kind === 'bus') && r.ride.pose(now, r.body, pose)) {
			this.room.pace = Math.hypot(r.vx, r.vz);
			this.sides(r.ride.cabins[r.body]!);
		} else {
			this.glass.put(0, null);
			this.glass.put(1, null);
			return;
		}
		// Eight looks a second are enough for a tram that passes from the shade into the sun.
		const look = Math.floor(now * 8);
		if (look !== this.looked) this.sun = sunny(space, m.cam, sky.uLightDir.value);
		this.looked = look;
		this.glass.set(this.room, air, this.sun, now);
	}

	dispose(): void {
		this.glass.dispose();
	}

	private sides(cabin: Cabin): void {
		const { up, ceiling, front, back } = cabin.floor;
		const wide = cabin.width / 2 - 0.05;
		const { room } = this;
		room.ceiling = ceiling - up - SILL;
		room.half = (front - back) / 2;
		room.lamps = wide - 0.45;
		// What the glass mirrors of the lit car is room/look.ts.
		room.lit = false;
		room.wipes = false;
		frameOf(pose, 0, body);
		for (const [i, side] of [1, -1].entries()) {
			// Its first way runs to the front of the car, its second one up.
			pane.set(
				...([0, 0, side, side * wide] as const),
				...([0, TOP - SILL, 0, up + SILL] as const),
				...([front - back, 0, 0, (front + back) / 2] as const),
				...([0, 0, 0, 1] as const)
			);
			this.glass.put(i, pane.premultiply(body));
		}
	}

	private screen(w: Wheels): void {
		const { room } = this;
		room.lit = false;
		room.wipes = true;
		room.pace = 0;
		const { half, screen } = screenOf(MAKES[w.make], w.make === 'bus');
		const [[y0, z0], [y1, z1]] = [screen.foot, screen.top];
		// Its first way runs to the driver's right.
		pane.set(
			...([-half * 2, 0, 0, 0] as const),
			...([0, y1 - y0, 0, y0] as const),
			...([0, z1 - z0, 1, z0] as const),
			...([0, 0, 0, 1] as const)
		);
		this.glass.put(0, pane.premultiply(frameOf(poseOf(w, pose), -w.dip, body)));
		this.glass.put(1, null);
	}
}
