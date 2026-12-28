// The lamps of the pitch and of the stairs after dark: the light they throw, in the way the lamps of
// the streets do it (engine/people/lamplight.ts), and the shine around each.
import type { Mesh } from 'three';
import type { HeightAt } from '../../../city/height';
import type { Kit } from '../../../engine/parts';
import { halos, LampLight } from '../../../engine/people/lamplight';
import { PER_THING } from '../../../engine/people/thing-glsl';
import type { Things } from '../../../engine/people/things';
import { toCity } from '../../../modules/play/place';
import { LAMPS, STEPS_LIT } from './pieces';
import { levels, PLACE, STAIRS } from './plan';
import { off } from '../../../engine/render/off';

/** Metres the city's light step hangs a lamp under its wire. */
const WIRE = 0.7;
type Lamp = { x: number; y: number; z: number; power: number; reach: number; over: number };

function lampsAt(height: HeightAt): Lamp[] {
	const { base, each, yard } = levels(height);
	const at = (x: number, y: number, z: number) => ({ ...toCity(PLACE, x, z), y });
	return [
		...LAMPS.map(([x, y, z]) => ({
			...at(x - Math.sign(x) * 0.2, base + y - 0.12, z),
			...{ power: 62, reach: 16, over: y }
		})),
		...STEPS_LIT.map((k) => ({
			...at(STAIRS.x + 0.7, yard + (k + 0.8) * each, STAIRS.z + STAIRS.wide / 2),
			...{ power: 7, reach: 5.5, over: 2.4 }
		}))
	];
}

/** Lamps in the shape the city's light step reads. */
function asThings(lamps: readonly Lamp[]): Things {
	const list = lamps.map(({ x, y, z }) => ({
		...{ kind: 'hung', x, y: y + WIRE, z, heading: 0, extra: 0.1 }
	}));
	const rows = new Float32Array(list.length * PER_THING * 4);
	list.forEach((l, i) => rows.set([l.x, l.y, l.z, l.heading], i * PER_THING * 4));
	return { list, rows } as unknown as Things;
}

/** The shine around the lamps, and the step that throws their light while `lit` says so. */
export function lights(kit: Pick<Kit, 'height' | 'pass'>, lit: () => boolean) {
	const lamps = lampsAt(kit.height);
	const things = asThings(lamps);
	const shine = halos(things);
	let on = false;
	let leave: (() => void) | undefined;
	return {
		shine,
		/** The step costs a copy of the picture, so it joins on the first evening somebody is here. */
		light(): void {
			if (on) return;
			on = true;
			const step = new LampLight(things, lit);
			const { geometry } = (step as unknown as { mesh: Mesh }).mesh;
			const [at, how] = [geometry.getAttribute('at'), geometry.getAttribute('how')];
			lamps.forEach(({ power, reach, over }, i) => {
				how.setXYZ(i, power, how.getY(i), over);
				at.setW(i, reach);
			});
			leave = kit.pass(step);
		},
		dispose(): void {
			leave?.();
			off(shine);
		}
	};
}
