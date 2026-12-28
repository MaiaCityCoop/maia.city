// The boats that take a guest, as one sees them: the boat, its oars or pedals where the one who
// works them has them right now, that person, and the wake behind. Boats, people and strokes are
// those of play/boats; only where everything is comes from here.
import { Matrix4, Object3D } from 'three';
import { LEVEL } from '../../../lake/place';
import { takeWake, type Wake } from '../../../lake/shore/wakes';
import type { Pose } from '../../../move/ride';
import { newPose } from '../../../move/ride';
import type { Frame } from '../../../part';
import { Crew } from '../../../play/boats/crew/crew';
import { type Doing, pose as sits } from '../../../play/boats/crew/poses';
import { BERTHS } from '../../../play/boats/lake/berths';
import { type Float, floatMatrix, newFloat } from '../../../play/boats/lake/float';
import { newDoing } from '../../../play/boats/lake/outing';
import { made, pause } from '../../../render/queue';
import { Flotilla } from '../../../play/boats/look/flotilla';
import { type Vessel, Vessels } from '../../../play/boats/look/vessels';
import { byClock } from '../../../play/boats/ride/strokes';
import type { Boat, Lake } from './afloat';
import { speedOf } from './hull';

type Drawn = { boat: Boat; vessel: Vessel; wake: Wake; doing: Doing };

/** A pose of ours as the boats of the lake have it. */
export function floats(p: Pose, out: Float): Float {
	out.x = p.x;
	out.y = p.y - LEVEL;
	out.z = p.z;
	out.yaw = Math.atan2(p.fx, -p.fz);
	out.pitch = Math.asin(p.fy);
	out.roll = -(p.lean ?? 0);
	return out;
}

/** Radians the head turns towards a guest, who sits behind the one that pedals or before a rower. */
const GLANCE = 0.5;

const guided = (lake: Lake) => lake.boats.filter((b) => b.crew);
function launching(lake: Lake): Generator<void, Flotilla> {
	const boats = guided(lake);
	const rowing = boats.filter((b) => b.kind === 'rowboat').length;
	return Flotilla.launched(boats.length * 3 + 1, rowing + 1);
}
const crewOf = (lake: Lake) => new Crew(guided(lake).map((b) => ({ seed: 5201 + b.no * 13 })));

/** The boats, then who sits in them, then where each of them is. */
export function* looking(lake: Lake): Generator<void, LakeLook> {
	const flotilla = yield* pause(yield* launching(lake));
	return new LakeLook(lake, flotilla, yield* pause(crewOf(lake)));
}

export class LakeLook {
	readonly object = new Object3D();
	private readonly flotilla: Flotilla;
	private readonly vessels: Vessels;
	private readonly crew: Crew;
	private readonly drawn: Drawn[];
	private readonly pose = newPose();
	private readonly float = newFloat();
	private readonly matrix = new Matrix4();

	constructor(lake: Lake, flotilla = made(launching(lake)), crew = crewOf(lake)) {
		const boats = guided(lake);
		[this.flotilla, this.crew] = [flotilla, crew];
		this.vessels = new Vessels(this.flotilla);
		this.drawn = boats.map((boat) => {
			const { kind, no } = BERTHS[boat.no]!;
			const wake = takeWake(kind === 'row' ? 1.3 : 1.6);
			wake.off = true;
			const vessel = this.vessels.add(kind, no, (boat.no * 0.618) % 1);
			return { boat, vessel, wake, doing: newDoing() };
		});
		this.object.name = 'boats for guests';
		this.object.add(this.flotilla.object, this.crew.object);
	}

	update({ time, dt, camera, air }: Pick<Frame, 'time' | 'dt' | 'camera' | 'air'>): void {
		const { crew, flotilla, float, matrix } = this;
		crew.dress(air.season);
		crew.begin();
		const eye = camera.position;
		this.drawn.forEach((d, i) => {
			const { boat, vessel, doing } = d;
			boat.pose(time, 0, this.pose);
			floatMatrix(floats(this.pose, float), matrix);
			const far = Math.hypot(eye.x - float.x, eye.y - LEVEL, eye.z - float.z);
			this.works(d, time, dt);
			this.vessels.show(vessel, matrix, far, doing);
			const body = crew.body(i);
			sits(body, vessel.kind === 'row' ? 'row' : 'left', doing, 310 + i * 31, time);
			if (boat.guest && vessel.kind === 'pedal') body.turn = GLANCE * Math.sin(time / 7);
			crew.put(i, matrix, far);
		});
		crew.end();
		flotilla.done();
	}

	/** Arms, pedals, rudder and wake of a boat at a second. */
	private works({ boat, vessel, wake, doing }: Drawn, time: number, dt: number): void {
		const b = boat.seen(time);
		const speed = speedOf(boat.now);
		wake.off = speed < 0.05;
		wake.x = b.x;
		wake.z = b.z;
		wake.speed = speed;
		wake.turn = speed > 0.1 ? Math.atan2(boat.now.vx, -boat.now.vz) : b.yaw;
		// Hands that push off are not at the oars; and nobody goes from rest to full at once.
		const hard = boat.handled ? 0 : Math.min(Math.hypot(b.ahead, b.side), 1);
		doing.effort += (hard - doing.effort) * (1 - Math.exp(-dt * 2.5));
		if (vessel.kind === 'pedal') {
			doing.crank = b.stroke * Math.PI * 2;
			doing.rudder = Math.min(Math.max(b.side, -0.7), 0.7);
			return;
		}
		// Whoever turns to the right pulls less with the oar on that side.
		const less = (side: 1 | -1) => doing.effort * (1 - 0.55 * Math.max(b.side * side, 0));
		byClock(b.stroke, less(-1), doing.arms[0]);
		byClock(b.stroke, less(1), doing.arms[1]);
	}

	dispose(): void {
		this.flotilla.dispose();
		this.crew.dispose();
	}
}
