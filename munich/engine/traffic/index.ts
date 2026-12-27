// Cars, bikes, buses and trams on the mapped streets and tracks.
import { Group } from 'three';
import type { Frame } from '../part';
import type { Build } from '../parts';
import { Drive } from './drive';
import { Fleet } from './fleet';
import { writePaper } from './look/paper';
import { Shine } from './look/shine';
import { buildPlan } from './network/plan';
import { readStreets } from './network/streets';
import { allTracks } from './network/tracks';
import { Parked, placesToPark } from './parked';
import { TRAMS, VEHICLES } from './sim/state';
import { World } from './sim/world';
import { layWires, Wires } from './wires';

export const buildTraffic: Build = ({ baked, height, walls }) => {
	const blocked = (x: number, z: number, r: number) => walls.blocks(x, z, r);
	const plan = buildPlan(baked, height, blocked);
	const places = placesToPark(plan, height, blocked);
	const world = new World(plan);
	const most = VEHICLES + TRAMS * 4 + places.length;
	const fleet = new Fleet(most);
	fleet.paint.paper.value = writePaper(plan.routes.map((r) => ({ line: r.number, to: r.to })));
	const drive = new Drive(world, fleet);
	const parked = new Parked(places, fleet);
	const shine = new Shine(most);
	const object = new Group();
	object.name = 'traffic';
	const wires = new Wires(layWires(plan, allTracks(readStreets(baked)), height, walls));
	object.add(fleet.mesh, shine.object, wires.object);
	return {
		layer: 'traffic',
		object,
		update(frame: Frame) {
			const { air, camera } = frame;
			world.to(frame.time, air.hour);
			// Lamps go on at dusk, in rain and in fog.
			const lit = air.night > 0.08 || air.rain > 0.25 || air.fog > 0.4;
			fleet.look(frame);
			shine.begin();
			drive.update(shine, lit);
			parked.update(shine);
			fleet.paint.lamps.value = 2.2 + 1.8 * (1 - air.night);
			fleet.send();
			const pixel = (2 * Math.tan((camera.fov * Math.PI) / 360)) / 1080;
			const gain = lit ? 0.5 + 0.9 * air.night : 0;
			wires.update(frame, pixel);
			shine.end(air.night, gain, pixel, air.fog * 0.003, Math.max(air.rain, air.cover));
		},
		dispose() {
			fleet.dispose();
			shine.dispose();
			wires.dispose();
		}
	};
};
