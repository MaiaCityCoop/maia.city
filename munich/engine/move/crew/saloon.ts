// One tram or bus with everything in it: its rooms, the people aboard, and those who get off and
// on. There is one for whoever rides, and two for the vehicles that stand or pass close by.
import { Group, Matrix4, type PerspectiveCamera } from 'three';
import type { Air } from '../../part';
import { roofOver } from '../../sky/roofs';
import { GIVE, type Rider } from '../aboard';
import { frameOf } from '../garage';
import { type Cabin, inward, newPose, newTrip, outward, type Ride } from '../ride';
import { type OwnUniforms, ownUniforms } from '../room/look';
import { BODIES, bentTo, Rooms } from '../room/rooms';
import { type Crew, Crews, DOES } from './index';
import { inSaloon } from './light';
import { type Kerb, Party } from './party';
import { Strays } from './strays';
import { MOST, standOf } from './who';

/** Metres from the eye to the end of a car in which its people are bodies, not dots. */
const SEEN = 16;
/** Radians they lean for every metre a second squared: over the feet, not from the hips. */
const LEAN = 0.016;
/** Whoever sits or stands where the eye is has to make room for it. */
const OWN = 0.4;
const STRAIGHT = [0, 0] as const;

const step = { x: 0, y: 0, z: 0 };

const pose = newPose();
const car = new Matrix4();
const lean = new Matrix4();

/** Everything that is asked of the city in a frame. */
export type Sight = { camera: PerspectiveCamera; air: Air; kerb: Kerb };

export class Saloon {
	readonly object = new Group();
	private readonly rooms = new Rooms();
	private readonly crews = new Crews((m, crew) => {
		const own = ownUniforms();
		crew.own = own;
		inSaloon(m, this.rooms.u, own);
	});
	private readonly trip = newTrip();
	private party: Party | null = null;
	private readonly strays = new Strays();

	constructor() {
		this.object.add(this.rooms.object, this.crews.object);
	}

	/** Has the first people made and gives them back, for their shaders to be compiled. */
	first(): Group {
		this.crews.of('nobody', MOST).near.object.visible = false;
		return this.crews.object;
	}

	/**
	 * Draws those bodies of a ride that `shows` names, or nothing; `r` is whoever rides in it.
	 * Returns a bit for every body that is there, and leaves how far the doors are open in `open`.
	 */
	show(
		ride: Ride | null,
		shows: (body: number) => boolean,
		now: number,
		sight: Sight,
		r: Rider | null
	): number {
		this.crews.begin();
		if (ride && this.party?.ride.id !== ride.id) this.party = new Party(ride, this.strays);
		if (ride) {
			this.party!.to(now, sight.kerb);
			ride.trip(now, this.trip);
		}
		let [shown, lit] = [0, false];
		for (let k = 0; k < BODIES; k++) {
			const cabin = ride?.cabins[k];
			if (!cabin || !shows(k) || !ride.pose(now, k, pose)) {
				this.rooms.put(k, null, car, STRAIGHT, 0);
				continue;
			}
			shown |= 1 << k;
			roofOver(pose, cabin);
			frameOf(pose, 0, car);
			this.rooms.put(k, cabin, car, bentTo(ride, k, pose, now), this.open);
			// The light is that of the body one is in, or of the first one there is.
			if (r ? k === r.body : !lit)
				this.rooms.light(pose, sight.air, ride.kind as 'tram', this.trip);
			lit = true;
			this.shines(k, cabin, sight);
			const { x, y, z } = sight.camera.position;
			const far = Math.hypot(pose.x - x, pose.y - y, pose.z - z) - cabin.length / 2;
			if (far < SEEN) this.people(this.party!, k, now, sight, r);
		}
		this.left(now, sight);
		this.crews.end();
		return shown;
	}

	/** How far the light of the room falls out through the doors, and on what height of paving. */
	private shines(body: number, { doors, width }: Cabin, { air, kerb }: Sight): void {
		const ground = this.rooms.own(body)!.uGround.value;
		const [door] = doors;
		const much = this.open * Math.min(Math.max((air.night - 0.25) / 0.5, 0), 1);
		ground.y = door ? much : 0;
		if (!door || !much) return;
		outward(pose, door.side * (width / 2 + 0.8), 0.35, door.at[2], step);
		step.y = kerb.floor(step.x, step.y, step.z);
		ground.x = inward(pose, step.x, step.y, step.z, step).y;
	}

	get open(): number {
		return this.trip.doors;
	}

	/** Everybody of the body whose frame is in `car`. */
	private people(party: Party, body: number, now: number, sight: Sight, r: Rider | null): void {
		const { up } = party.ride.cabins[body]!.floor;
		const crew = this.crews.of(`${party.ride.id} ${body}`, MOST);
		const { uRoom, uSpan, uDoorAt } = crew.own as OwnUniforms;
		const room = this.rooms.own(body);
		if (room) {
			uRoom.value.copy(room.uRoom.value);
			uSpan.value.copy(room.uSpan.value);
			uDoorAt.value.copy(room.uDoorAt.value);
		}
		let outside = false;
		for (let i = 0; i < MOST; i++) outside = this.place(crew, party, body, i, now, r) || outside;
		if (r) {
			// The push of the ride, back from how far it moves the one who looks.
			const push = LEAN / (r.seat >= 0 ? GIVE.seated : GIVE.standing);
			const [x, z] = [r.swayLeft * push, r.swayAhead * push];
			car.multiply(lean.set(1, x, 0, -x * up, 0, 1, 0, 0, 0, z, 1, -z * up, 0, 0, 0, 1));
		}
		this.crews.show(crew, car, sight.camera, now, sight.air.season);
		// The roof over them shades them all; only whoever stands in the street throws a shadow.
		if (!outside) crew.near.shadows.visible = false;
	}

	/** Those who got off and walk on along the pavement, when their tram has long gone. */
	private left(now: number, sight: Sight): void {
		const { strays } = this;
		strays.to(now);
		if (!strays.list.length) return;
		const crew = this.crews.of('strays', MOST);
		// No room is round them.
		(crew.own as OwnUniforms).uRoom.value.set(-1, 0, 0, 0);
		for (let i = 0; i < MOST; i++) {
			const one = strays.list[i];
			crew.seat(i, one?.who ?? null, true);
			const at = one && strays.at(one, now);
			if (at) crew.put(i, at, one.who.person.kind === 'dog' ? DOES.trots : at.does, false);
			crew.hide(i, false);
		}
		frameOf(strays.frame, 0, car);
		this.crews.show(crew, car, sight.camera, now, sight.air.season);
	}

	/** Puts one of them where they are now; true for whoever is on the pavement. */
	private place(
		...[crew, party, body, i, now, r]: [Crew, Party, number, number, number, Rider | null]
	): boolean {
		const at = party.at(body, i, now);
		crew.seat(i, at?.who ?? null, !!at?.move);
		if (!at) return false;
		const { who, move } = at;
		if (move) crew.put(i, move, move.does, move.arms);
		else crew.put(i, standOf(who, party.ride.cabins[body]!.floor.up));
		const p = move ?? { x: who.left, z: who.ahead };
		crew.hide(i, r?.body === body && Math.hypot(p.x - r.left, p.z - r.ahead) < OWN);
		return Math.abs(p.x) > party.ride.cabins[body]!.width / 2;
	}

	dispose(): void {
		this.crews.dispose();
		this.rooms.dispose();
	}
}
