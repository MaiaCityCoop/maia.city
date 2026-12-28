// Who one rides with, as one sees them from the seat: the dashboard, the wheel and the driver of a
// car, the rider of a motorcycle, the carriage behind a bicycle. Cars and bicycles themselves are
// drawn by the traffic, with their own paint; this adds what the traffic does not have.
import { Matrix4 } from 'three';
import { frameOf, Garage, modelling } from '../../move/garage';
import { MAKES } from '../../move/makes';
import { INKS, INSIDE } from '../../move/paint';
import { newPose, type Pose } from '../../move/ride';
import { roads } from '../../render/carry';
import { made } from '../../render/queue';
import { fellow } from '../../move/things/fellow';
import type { Cam } from '../../move/wish';
import type { Pose as Bent } from '../../people/motion/bones';
import { clothOf, paintOf } from '../../traffic/look/stuff';
import { LAMP } from '../../traffic/look/material';
import { chance } from '../../traffic/sim/kinds';
import { within } from '../inside';
import type { Lift } from '../lift';
import { AHEAD, carriage } from './carriage';

/** Lifts that can be about at one time, and the things each of them may need. */
const LIFTS = 5;
const THINGS = { ride: 0, cockpit: 1, wheel: 2, who: 3 } as const;
const EACH = 4;

/** Both hands on the wheel, eyes on the road. */
const DRIVES = {
	...{ shift: [0, -0.4, 0.02], hips: [-0.12, 0, 0], chest: [0.02, 0, 0], head: [0.06, 0, 0] },
	...{
		thighL: [1.42, 0.16, 0],
		shinL: [-1.05, 0, 0],
		thighR: [1.4, -0.1, 0],
		shinR: [-0.95, 0, 0]
	},
	...{ upperL: [0.62, 0, -0.12], foreL: [0.72, -0.12, 0], upperR: [0.62, 0, 0.12] },
	foreR: [0.72, 0.12, 0]
} as unknown as Parameters<typeof fellow>[0]['pose'];
const DRIVERS = [
	{ cut: 'shirt', hair: 'short', colour: 'leather', legs: 'trousers', pose: DRIVES },
	{ cut: 'jacket', hair: 'long', colour: 'helmet', legs: 'trousers', pose: DRIVES },
	{ cut: 'shirt', hair: 'bun', colour: 'grey', legs: 'box', pose: DRIVES }
] as const;
/** Whoever pedals a carriage: bent a little to the bars, both hands on them. */
const PEDALS: Bent = {
	shift: [0, 0.055, 0],
	hips: [-0.3, 0, 0],
	chest: [-0.1, 0, 0],
	head: [0.3, 0, 0],
	upperL: [0.33, -0.44, -0.56],
	foreL: [1.16, 0, 0],
	upperR: [0.33, 0.44, 0.56],
	foreR: [1.16, 0, 0]
};
const CYCLISTS = [
	{ cut: 'shirt', hair: 'short', colour: 'leather', legs: 'trousers', pose: PEDALS, bust: true },
	{ cut: 'jacket', hair: 'bun', colour: 'helmet', legs: 'trousers', pose: PEDALS, bust: true }
] as const;
/** The saddle, ahead of the middle of the carriage. */
const SADDLE = AHEAD - 0.29;
/** From the floor under somebody seated to their eyes. */
const TALL = 1.2;

const pose = newPose();
const [frame, one, two] = [new Matrix4(), new Matrix4(), new Matrix4()];

export class Company {
	/** What it shows of the garage's own things; the others would lie in it for nothing. */
	static readonly shown = (name: string): boolean =>
		/^(drone|wheel|rider|motorcycle( far)?|cockpit .*)$/.test(name);
	readonly garage: Garage;
	private readonly own = new Map<string, number>();
	private readonly shown = new Map<number, string>();

	constructor(models = made(modelling(Company.shown))) {
		this.garage = new Garage(LIFTS * EACH, models);
		const { mesh } = this.garage;
		mesh.visible = false;
		const more = [
			...DRIVERS.map((d, i) => [`driver ${i}`, fellow(d)] as const),
			...CYCLISTS.map((d, i) => [`cyclist ${i}`, fellow(d)] as const),
			['carriage', carriage(0).build()] as const,
			['carriage far', carriage(1).build()] as const
		];
		// The garage is built to measure; ours need room beside its own.
		const used = mesh.geometry;
		let [points, corners] = [used.attributes.position!.count, used.index!.count];
		for (const [, g] of more) {
			points += g.attributes.position!.count;
			corners += g.index!.count;
		}
		mesh.setGeometrySize(points, corners);
		for (const [name, g] of more) {
			this.own.set(name, mesh.addGeometry(g));
			g.dispose();
		}
		mesh.name = 'company';
		this.garage.full(this.own.values());
	}

	/** Shows one of the garage's things or of ours at a place of the list. */
	private show(id: number, model: string): void {
		const mine = this.own.get(model);
		if (this.shown.get(id) === model) return;
		this.shown.set(id, model);
		// The garage remembers what it shows, so it has to let go of its own first.
		this.garage.show(id, mine === undefined ? model : 'drone');
		if (mine !== undefined) this.garage.mesh.setGeometryIdAt(id, mine);
	}

	update(lifts: readonly Lift[], time: number, eye: Cam, night: number): void {
		// What is out of sight is not sent to the card, and a phone may never need it.
		if (lifts.length || roads.finest === 0) this.garage.mesh.visible = true;
		for (let k = 0; k < LIFTS; k++) {
			const lift = lifts[k];
			const there = !!lift?.pose(time, 0, pose);
			for (const thing of Object.values(THINGS)) if (!there) this.show(k * EACH + thing, '');
			if (!there) continue;
			if (lift.taker.stranger) this.stranger(lift, k * EACH, time, eye, night);
			else this.car(lift, k * EACH, time, eye);
		}
		this.garage.send(2.2 + 1.8 * (1 - night));
	}

	/** A motorcycle and who rides it, or a bicycle with its carriage. */
	private stranger(lift: Lift, first: number, time: number, eye: Cam, night: number): void {
		const { garage } = this;
		const far = Math.hypot(pose.x - eye.x, pose.z - eye.z) > 30;
		const moto = lift.kind === 'motorcycle';
		const ride = moto ? 'motorcycle' : 'carriage';
		this.show(first, far ? `${ride} far` : ride);
		const whose = Math.floor(chance(lift.lead, 64) * CYCLISTS.length);
		this.show(first + THINGS.who, moto ? 'rider' : far ? '' : `cyclist ${whose}`);
		this.show(first + THINGS.cockpit, '');
		this.show(first + THINGS.wheel, '');
		const run = lift.rolled(time);
		const slow = lift.speed(time) < 0.15 ? LAMP.brake : 0;
		garage.turn(first, (night > 0.05 || moto ? LAMP.low : 0) | slow, ...rolls(run, pose, moto));
		garage.dress(
			first,
			moto ? paintOf(chance(lift.lead, 61)) : clothOf(chance(lift.lead, 62)),
			0.3
		);
		garage.write(first, INKS);
		garage.write(first + THINGS.who, INKS);
		garage.dress(first + THINGS.who, clothOf(chance(lift.lead, 63)), 0.44);
		frameOf(pose, 0, frame);
		garage.put(first, frame);
		if (!moto) frame.multiply(one.makeTranslation(0, 0, SADDLE));
		garage.put(first + THINGS.who, frame);
	}

	/** The inside of a car and its driver, for as long as one's eye is in there. */
	private car(lift: Lift, first: number, time: number, eye: Cam): void {
		const { garage } = this;
		const cage = !lift.taker.leans && within(lift, time, eye);
		lift.pose(time, 0, pose);
		this.show(first, '');
		this.show(first + THINGS.cockpit, cage ? `cockpit ${lift.make}` : '');
		this.show(first + THINGS.wheel, cage ? 'wheel' : '');
		const who = Math.floor(chance(lift.lead, 64) * DRIVERS.length);
		this.show(first + THINGS.who, cage ? `driver ${who}` : '');
		if (!cage) return;
		for (const thing of [THINGS.cockpit, THINGS.wheel, THINGS.who]) {
			garage.turn(first + thing, INSIDE, 0, 0, 0);
			garage.write(first + thing, INKS);
			garage.dress(first + thing, clothOf(chance(lift.lead, 65)), 0.44);
		}
		const [left, up, ahead] = MAKES[lift.make].eye;
		frameOf(pose, 0, frame);
		garage.put(first + THINGS.cockpit, frame);
		one.makeTranslation(left, up - TALL, ahead - 0.06).premultiply(frame);
		garage.put(first + THINGS.who, one);
		// The wheel turns 14 times as far as the road wheels do; its column is tipped to the driver.
		one.makeTranslation(left, up - 0.36, ahead + 0.43).premultiply(frame);
		one.multiply(two.makeRotationX(-0.42)).multiply(two.makeRotationZ(-pose.steer * 14));
		garage.put(first + THINGS.wheel, one);
	}

	dispose(): void {
		this.garage.dispose();
	}
}

/** How far wheels, bars and pedals have turned after so many metres. */
const rolls = (run: number, p: Pose, moto: boolean): [number, number, number] => [
	(run / (moto ? 0.31 : 0.35)) % (Math.PI * 2),
	p.steer,
	(run * 1.25) % (Math.PI * 2)
];
