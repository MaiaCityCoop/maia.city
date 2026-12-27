// What drives: cars by their tyres, buses, bicycles and trams. Reads the traffic after it moved.
import { chance, type Kind, TRAM } from '../../traffic/sim/kinds';
import { carPose, newPose, type Pose, tramPose } from '../../traffic/sim/pose';
import { TRAMS, VEHICLES } from '../../traffic/sim/state';
import type { World } from '../../traffic/sim/world';
import { GROUNDS } from '../rows';
import { type Ask, fadeAt, farFrom, type Here, type Say, Spare } from './ask';

/** Metres from which one can still be told from the hum of the town. */
const EARSHOT = { car: 260, bus: 300, bike: 45, tram: 380 } as const;
const ASPHALT = GROUNDS.indexOf('asphalt');
const heard = (kind: Kind): 'car' | 'bus' | 'bike' =>
	kind === 'bus' ? 'bus' : kind === 'bike' || kind === 'cargo' ? 'bike' : 'car';
/** 0 electric, 1 petrol, 2 diesel, 3 a bus; the shares are a guess for cars in a German city. */
const fuelOf = (kind: Kind, i: number) => {
	if (kind === 'bus') return 3;
	const dice = chance(i, 71);
	if (kind === 'van') return dice < 0.12 ? 0 : 2;
	return dice < 0.13 ? 0 : dice < 0.68 ? 1 : 2;
};

export function trafficSounds(world: World): Ask {
	const pose = newPose();
	const spare = new Spare(VEHICLES, 17);
	const kinds = world.kinds.map(heard);
	const fuel = world.kinds.map(fuelOf);
	return (here, say) => {
		// From under the street nothing is left of the traffic but the hum.
		if (here.below) return;
		// The picture has moved it to this second already, unless the city rests behind a wall.
		world.to(Math.max(here.time, 0), here.air.hour);
		const { now, into } = world;
		spare.begin(here);
		const wet = here.air.wet;
		for (let i = 0; i < VEHICLES; i++) {
			if (now.path[i] === -1) {
				spare.keep(i, 0);
				continue;
			}
			if (!spare.due(i)) continue;
			const kind = kinds[i]!;
			const p = carPose(world, i, world.kinds[i]!, pose);
			const far = farFrom(here, p.x, p.y, p.z);
			spare.keep(i, far - EARSHOT[kind]);
			if (far > EARSHOT[kind]) continue;
			const speed = Math.max(now.v[i]! + now.a[i]! * into, 0);
			const e = kind === 'bike' ? (chance(i, 72) < 0.3 ? 1 : 0) : fuel[i]!;
			say({
				...{ kind, id: i, x: p.x, y: p.y + 0.4, z: p.z },
				...{ a: speed, b: now.a[i]!, c: wet, d: ASPHALT, e },
				f: now.run[i]! + now.v[i]! * into,
				louder: fadeAt(far, EARSHOT[kind])
			});
		}
		for (let t = 0; t < TRAMS; t++) if (now.tramRoute[t] !== -1) tram(world, t, here, say, pose);
	};
}

/** One hears a tram from where it is nearest: of 27 or 37 metres that is not its middle. */
function tram(world: World, t: number, here: Here, say: Say, pose: Pose): void {
	const { now, into } = world;
	const parts = world.trams.sections[t]!;
	let [first, last] = [0, 0];
	let [x, y, z, all, near] = [0, 0, 0, 0, 1e9];
	for (let k = 0; k < parts; k++) {
		const p = tramPose(world, t, k, TRAM.section, pose);
		const far = farFrom(here, p.x, p.y, p.z);
		if (k === 0) {
			first = Math.atan2(p.fx, p.fz);
		}
		last = Math.atan2(p.fx, p.fz);
		// Every section sounds; the near ones count most, so the place glides and never jumps.
		const w = 1 / (far * far + 4) ** 1.5;
		x += p.x * w;
		y += p.y * w;
		z += p.z * w;
		all += w;
		near = Math.min(near, far);
	}
	if (near > EARSHOT.tram) return;
	const speed = Math.max(now.tramV[t]! + now.tramA[t]! * into, 0);
	const bent = Math.abs(Math.atan2(Math.sin(first - last), Math.cos(first - last)));
	say({
		...{ kind: 'tram', id: t, x: x / all, y: y / all + 0.6, z: z / all },
		...{ a: speed, b: now.tramA[t]!, c: Math.min(Math.max(now.tramHalt[t]! / 1.6, 0), 1) },
		// In a tight bend the flanges squeal: thirty degrees along the tram is one.
		...{
			d: Math.min(Math.max((bent - 0.22) / 0.6, 0), 1),
			e: now.tramS[t]! + now.tramV[t]! * into
		},
		louder: fadeAt(near, EARSHOT.tram)
	});
}
