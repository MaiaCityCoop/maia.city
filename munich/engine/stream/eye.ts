// What all that streams is told of whoever looks (contract.ts), from the frame that is being drawn.
import { Vector3 } from 'three';
import type { Frame } from '../part';
import type { Eye } from './contract';

/** Metres a second that no legs, tram or wings bring: a jump on the map is no speed. */
const JUMP = 200;
const ahead = new Vector3();

export class Follow {
	private last?: { x: number; z: number; time: number };
	private speed: [number, number] = [0, 0];

	step({ camera, above, time }: Frame): Eye {
		const { x, z } = camera.position;
		const { last } = this;
		const dt = last ? time - last.time : 0;
		if (dt > 0) {
			const [vx, vz] = [(x - last!.x) / dt, (z - last!.z) / dt];
			// One step to the side is no journey: half a second has to pass.
			const k = Math.min(dt * 2, 1);
			const [sx, sz] = this.speed;
			this.speed = Math.hypot(vx, vz) > JUMP ? [0, 0] : [sx + (vx - sx) * k, sz + (vz - sz) * k];
		}
		this.last = { x, z, time };
		camera.getWorldDirection(ahead);
		const flat = Math.hypot(ahead.x, ahead.z) || 1;
		return { x, z, above, ahead: [ahead.x / flat, ahead.z / flat], speed: this.speed };
	}
}
