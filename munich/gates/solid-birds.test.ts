// Boats and birds of the lake together, as they are drawn: a bird that swims makes way for every
// boat that is out, wherever the one who looks on stands, and not for the boats near them alone.
import { expect, test } from 'bun:test';
import { PerspectiveCamera } from 'three';
import { actNumber } from '../engine/lake/life/birds/acts';
import { KINDS } from '../engine/lake/life/birds/list';
import { Stir } from '../engine/lake/life/stir';
import { known } from '../engine/lake/life/ways/known';
import { trace } from '../engine/lake/life/ways/flock';
import { RESIDENTS } from '../engine/lake/life/ways/residents';
import { newShove, shove } from '../engine/lake/life/ways/shy';
import { newHere, whereIs } from '../engine/lake/life/ways/track';
import { BOX, groundAt, LEVEL, toBank } from '../engine/lake/place';
import { gatherWakes, takeWake } from '../engine/lake/shore/wakes';
import type { Frame } from '../engine/part';
import { Fleet, howMany } from '../engine/play/boats/lake/fleet';
import { newFloat } from '../engine/play/boats/lake/float';

/** Half a rowing boat and half a pedal boat, and the width their wakes have (lake/outing.ts). */
const HULL = { row: [2.25, 0.72, 1.3], pedal: [1.9, 0.8, 1.6] } as const;
/** The second it begins, how long it is watched, and how long everybody finds their place first. */
const [FROM, LONG, SETTLE, PACE] = [3600, 110, 6, 0.1];
/** Who looks on: from the south bank, from the west bank. */
const EYES = [
	[1583, -2380],
	[1340, -2500]
] as const;

/** From this movement on a bird runs over the water, flies or dives and keeps to its plan. */
const RUN = actNumber('run');

test('no bird swims through a boat, however far away both are', () => {
	const fleet = new Fleet();
	const boats = fleet.rounds.slice(0, howMany('summer', 'clear', 13)).map(({ kind, crew }, i) => {
		const [half, wide, wake] = HULL[kind];
		return { i, half, wide, asleep: crew === 'asleep', wake: takeWake(wake) };
	});
	expect(boats.length).toBeGreaterThan(20);
	const ground = known({ toBank, height: groundAt, level: LEVEL }, BOX);
	const birds = RESIDENTS.flatMap((plan) =>
		trace(plan, ground).map((track, i) => {
			const { gait } = KINDS[plan.members[i]!.kind as number]!;
			return { track, gait, name: `${plan.name} ${i + 1}`, own: (i * 0.37) % 1 };
		})
	);
	const [float, here, stir, camera] = [newFloat(), newHere(), new Stir(), new PerspectiveCamera()];
	const found = new Map<string, number>();
	EYES.forEach(([x, z]) => {
		camera.position.set(x, LEVEL + 2, z);
		const shoves = birds.map(newShove);
		for (let k = 0; k * PACE < LONG; k++) {
			const time = FROM + k * PACE;
			for (const { i, asleep, wake } of boats) {
				const { x, z, yaw } = fleet.at(i, time, float);
				Object.assign(wake, { x, z, turn: yaw, speed: asleep ? 0 : fleet.speed });
			}
			gatherWakes(x, z);
			stir.gather({ camera, above: 99, dt: PACE } as unknown as Frame);
			birds.forEach(({ track, gait, name, own }, b) => {
				whereIs(track, time, here);
				const [flies, s] = [here.doing >= RUN, shoves[b]!];
				const most = here.afloat > 0.5 ? gait.swim * 3 : gait.walk * 2.4;
				shove(s, here.x, here.z, PACE, most, flies ? [] : stir.comers, own);
				if (k * PACE < SETTLE || flies || here.y > LEVEL + 0.6) return;
				for (const { i, half, wide, wake } of boats) {
					const [dx, dz] = [here.x + s.x - wake.x, here.z + s.z - wake.z];
					if (Math.abs(dx) + Math.abs(dz) > 4) continue;
					const [sin, cos] = [Math.sin(wake.turn), Math.cos(wake.turn)];
					const deep = Math.min(
						half - Math.abs(dx * sin - dz * cos),
						wide - Math.abs(dx * cos + dz * sin)
					);
					const key = `${name} in boat ${i}`;
					if (deep > 0.05) found.set(key, Math.max(found.get(key) ?? 0, deep));
				}
			});
		}
	});
	for (const { wake } of boats) wake.off = true;
	stir.dispose();
	expect([...found].map(([who, deep]) => `${who}, ${deep.toFixed(2)} m`)).toEqual([]);
}, 60000);
