// Cars, bikes, buses and trams on the mapped streets and tracks.
import { Group } from 'three';
import { post } from '../body';
import { track } from '../lines/tracked';
import { VANS } from '../stadium/plan/guard';
import { standing } from '../mould';
import { Aloft } from '../mould/aloft';
import type { Frame } from '../part';
import type { Build } from '../parts';
import { Drive } from './drive';
import { Fleet } from './fleet';
import { Guard } from './guard';
import { writePaper } from './look/paper';
import { Shine } from './look/shine';
import { readStreets } from './network/streets';
import { allTracks } from './network/tracks';
import { parkedIn, peopled } from './folk/town';
import { buildPlan } from './network/plan';
import { Parked } from './parked';
import { TRAMS, VEHICLES } from './sim/state';
import { layWires, POLE, Wires } from './wires';

export const buildTraffic: Build = ({ baked, height, walls }) => {
	const asked = { baked, height, list: walls.list };
	const plan = buildPlan(baked, height, (x, z, r) => walls.blocks(x, z, r));
	const places = parkedIn(plan, height, walls, asked);
	const world = peopled(plan, asked);
	const untrack = track(world);
	const most = VEHICLES + TRAMS * 4 + places.length + VANS.length;
	const fleet = new Fleet(most);
	fleet.paint.paper.value = writePaper(plan.tramSigns);
	const drive = new Drive(world, fleet);
	const parked = new Parked(places, fleet);
	const guard = new Guard(fleet);
	const shine = new Shine(most);
	const object = new Group();
	object.name = 'traffic';
	const line = layWires(plan, allTracks(readStreets(baked)), height, walls);
	const wires = new Wires(line);
	let cables: Aloft | undefined;
	object.add(fleet.mesh, shine.object, wires.object);
	return {
		layer: 'traffic',
		object,
		indoors: {
			...standing(line.masts.map(([x, y, z]) => post('mast', x, y, z, ...POLE))),
			aloft: () => (cables ??= new Aloft([], line.wires))
		},
		update(frame: Frame) {
			const { air, camera } = frame;
			world.to(frame.time, air.hour);
			// Lamps go on at dusk, in rain and in fog.
			const lit = air.night > 0.08 || air.rain > 0.25 || air.fog > 0.4;
			fleet.look(frame);
			shine.begin();
			drive.update(shine, lit);
			parked.update(shine);
			guard.update(shine, air.hour, frame.time);
			fleet.paint.lamps.value = 2.2 + 1.8 * (1 - air.night);
			fleet.send();
			const pixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / 1080;
			const gain = lit ? 0.5 + 0.9 * air.night : 0;
			wires.update(frame, pixel);
			shine.end(air.night, gain, pixel, air.fog * 0.003, Math.max(air.rain, air.cover));
		},
		dispose() {
			untrack();
			fleet.dispose();
			shine.dispose();
			wires.dispose();
		}
	};
};
