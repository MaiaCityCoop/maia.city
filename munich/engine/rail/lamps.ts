// The lamps on the platforms of the Ostbahnhof: a row under every roof, along its middle.
import type { Pt } from '../../city/geo';
import { hung, type Lit } from '../hacker/life/lamps';

/** The middle line of every roof over a platform there, from end to end, and how high its underside
 * is: the platforms slope, the roofs do not. */
export const ROOFS: readonly (readonly [Pt, Pt, number])[] = [
	[[2255.5, 1036], [2148, 1143.5], 11.08],
	[[2242.5, 1023], [2135, 1130.5], 11.26],
	[[2308, 1035.5], [2165.5, 1177], 10.83],
	[[2300.1, 1022.3], [2158, 1163.5], 10.92],
	[[2327, 1055.5], [2227.5, 1154.5], 10.77],
	[[2317, 1089], [2275, 1131], 10.82]
];
/** Metres from one lamp to the next, from the end of a roof to its first, and below the roof. */
const [APART, RIM, LOW] = [12, 4, 0.15];

export const stationLamps = (): Lit[] =>
	ROOFS.flatMap(([a, b, high]) => {
		const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
		const n = Math.round((long - 2 * RIM) / APART);
		return Array.from({ length: n + 1 }, (_, i) => {
			const t = (RIM + ((long - 2 * RIM) * i) / n) / long;
			const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
			return hung([x, high - LOW, z]);
		});
	});
