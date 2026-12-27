// The same camera with its picture turned upright. The opening angle follows the narrow side: what
// the wide picture sees from its lower to its upper edge, the upright one sees from left to right.
// So whatever the shot looks at stays in the middle and is exactly as many pixels large; what the
// upright picture loses at its sides it wins above and below.
import type { Lens } from '../lens';
import type { Moving } from '../../engine/lens/moving';
import type { Key } from '../types';
import type { Shape, V3 } from './types';

const RAD = Math.PI / 180;
/** What film/path.ts takes when a key names no angle. */
const FOV = 42;

/** Degrees from the lower to the upper edge of a picture whose narrow side sees `fov`. */
export const uprightFov = (fov: number, [wide, high]: Shape) =>
	(2 * Math.atan((Math.tan((fov / 2) * RAD) * high) / wide)) / RAD;

/** A shot's keys upright; a subject that is not what the camera looks at is brought to the middle. */
export const turned = (keys: readonly Key[], shape: Shape, subject?: V3): Key[] =>
	keys.map(({ eye, look, fov = FOV }) => ({
		...{ eye, look: subject ?? look },
		fov: uprightFov(fov, shape)
	}));

const each = <T extends number>(value: Moving<T>, by: number): Moving<number> =>
	typeof value === 'number' ? value * by : value.map(([at, v]) => [at, v * by] as const);

/**
 * A lens upright. The film behind it is taller by the shape, so the same angle across the narrow
 * side is a shorter lens, and the same blur a stop opened by the same share.
 */
export function lensOf(lens: Lens, [wide, high]: Shape): Lens {
	const by = wide / high;
	return {
		...lens,
		...(lens.mm === undefined ? {} : { mm: each(lens.mm, by) }),
		...(lens.stop === undefined ? {} : { stop: each(lens.stop, by) })
	};
}
