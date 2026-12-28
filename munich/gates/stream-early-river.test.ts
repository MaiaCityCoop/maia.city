// The first picture has its rivers only painted, and whoever sets off walks over them. The water comes
// with the city, and then it has to take whoever stands there as it takes anybody who wades in.
import { expect, test } from 'bun:test';
import { inBox, WORLD } from '../city/geo';
import { airFor } from '../engine/air';
import { newTraveller, travel } from '../engine/guest/travel';
import { Swim } from '../engine/guest/swim';
import { newMover, stand } from '../engine/move/mover';
import { newWish } from '../engine/move/wish';
import { goesOn } from '../engine/stream/early/walker';
import { DAY, sunAt } from '../engine/sun';
import { still, waterAt } from '../engine/water/surface';
import { riverside } from './riverbed';

const DT = 1 / 30;

test('whoever stands on a painted river when the water comes is in it, and gets on', () => {
	const { space, sheet, waters } = riverside();
	const rooms = space.rooms.length;
	const air = airFor('summer', 'clear', 13, sunAt(DAY.summer, 13));
	const [here, stuck] = [still(), [] as string[]];
	let tried = 0;
	for (let z = WORLD.minZ + 200; z < WORLD.maxZ - 200; z += 240)
		for (let x = 0; x < 2700; x += 30) {
			if (!inBox(x, z, WORLD) || !waters.open(x, z)) continue;
			if ((waterAt(x, z, 0, here)?.depth ?? 0) < 0.8) continue;
			tried++;
			const before = newMover({ x, z, yaw: 1, tilt: 0, zoom: 0 });
			stand(before, x, space.height(x, z), z, 1);
			space.rooms.length = rooms;
			const swims = new Swim(space, sheet);
			const t = newTraveller({ x: 0, z: 0, yaw: 0, tilt: 0, zoom: 0 });
			goesOn(t.m, before);
			const town = { space, offers: [], yards: [], air };
			for (let i = 1; i <= 150; i++) {
				const wish = { ...newWish(), ahead: 1 };
				if (!swims.step(t, wish, DT, i * DT, town)) {
					travel(t, swims.wish(t, wish), DT, i * DT, town);
					swims.offers(t, i * DT);
				}
			}
			const { cam } = t.m;
			const level = waterAt(cam.x, cam.z, 5, here)?.level;
			const gone = Math.hypot(cam.x - x, cam.z - z);
			if (gone < 1 || (level !== undefined && cam.y < level - 0.05))
				stuck.push(`${x} ${z}: ${gone.toFixed(1)} m, eye ${(cam.y - (level ?? cam.y)).toFixed(2)}`);
		}
	expect(tried).toBeGreaterThan(20);
	expect(stuck).toEqual([]);
}, 100_000);
