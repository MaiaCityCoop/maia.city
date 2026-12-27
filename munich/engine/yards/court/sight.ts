// Which of the furnished yards one can see at all. From the street that is the one behind an open
// gateway in line with the eye, or one whose rear walls look over a low house; the others lie behind
// their houses and are not drawn, though they are ready.
import type { Walls } from '../../../city/outlines';
import { onWay, type WayIn } from '../plan';
import { isOpen, type Region } from './region';

/** Metres over the ground from which one looks into yards over the roofs. */
const HOVERS = 9;
/** How high things hang on the walls of a yard, how many walls are asked, and metres of a step. */
const [TOP, WALLS, STEP] = [14, 8, 3];

type Eye = { x: number; y: number; z: number };

/** Whether the line of sight through a way, from its other end, may reach the yard. */
function through(way: WayIn, yard: number, { x, z }: Eye): boolean {
	const [t, s] = onWay(way, x, z);
	const off = Math.abs(s) - way.wide / 2;
	// Metres before the mouth that lies away from the yard; less than nothing inside the way.
	const before = way.yard === yard ? -t : t - way.length;
	if (before < -way.length - 1) return false;
	return off < 0.8 + (Math.max(before, 0) * way.wide * 1.3) / way.length;
}

/** Whether a wall of the yard shows over all the roofs between. */
function over({ walls: list }: Region, { x, y, z }: Eye, walls: Walls): boolean {
	const long = [...list].sort((a, b) => b.s.length - a.s.length).slice(0, WALLS);
	return long.some(({ s, h }) => {
		const [tx, tz] = [(s.ax + s.bx) / 2 - x, (s.az + s.bz) / 2 - z];
		const far = Math.hypot(tx, tz);
		const rise = h.base + Math.min(h.eaves, TOP) - y;
		for (let d = STEP / 2; d < far - 1; d += STEP) {
			const roof = walls.roof(x + (tx * d) / far, z + (tz * d) / far);
			if (roof !== null && roof > y + (rise * d) / far) return false;
		}
		return true;
	});
}

/** Whether anything of a yard may be in sight; rather too often yes than a yard that is missing. */
export function sees(region: Region, eye: Eye, above: number, walls?: Walls): boolean {
	if (above > HOVERS || !walls || isOpen(region, eye.x, eye.z)) return true;
	const { id } = region.yard;
	return region.mouths.some(({ way }) => through(way, id, eye)) || over(region, eye, walls);
}
