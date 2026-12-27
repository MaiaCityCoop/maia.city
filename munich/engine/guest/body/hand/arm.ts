// The bare arm behind the hand: it takes over the hand's own edge, corner by corner, so there is no
// seam at the wrist, and runs up into the sleeve.
import { BODY, type Hold, handToBody, handWay, PALM, WRIST } from '../bones';
import type { Clay } from '../clay';
import { ARM, armHold } from '../cloth/coat';
import { soft } from '../cloth/sheet';
import { type Brush, type Rim, withArm } from './form';
import { onSheet } from './sheets';
import { unit, type V3 } from './measure';

/** Close to the wrist the hand has its say, farther up only the arm. */
function ending(y: number): Hold {
	const along = (WRIST[1] - y) * 1000;
	return along > -36 ? withArm([[PALM, 1]], along) : armHold(y);
}

/** `top`: the height of the hanging arm up to which skin is needed. */
export function bareArm(clay: Clay, brush: Brush, rim: Rim, top: number): void {
	const from = rim.map(({ p }) => handToBody(p));
	const start = from.reduce((a, p) => a + p[1], 0) / from.length;
	const middle = [WRIST[0], BODY.shoulder[2]] as const;
	const angle = from.map(([x, , z]) => Math.atan2(z - middle[1], x - middle[0]));
	const rows = Math.max(3, Math.round((top - start) / 0.02));
	const place = (c: number, y: number): V3 => {
		const [w, d] = [ARM(y, 1), ARM(y, 2)];
		const [cos, sin] = [Math.cos(angle[c]!), Math.sin(angle[c]!)];
		const r = (Math.abs(cos / w) ** 2.2 + Math.abs(sin / d) ** 2.2) ** (-1 / 2.2);
		// The first centimetres still have the shape of the hand's edge.
		const own = soft(0.045, 0, y - start);
		const at = from[c]!;
		return [
			middle[0] + r * cos + (at[0] - middle[0] - rAt(c, start, cos, sin)[0]) * own,
			y,
			middle[1] + r * sin + (at[2] - middle[1] - rAt(c, start, cos, sin)[1]) * own
		];
	};
	const rAt = (_c: number, y: number, cos: number, sin: number): [number, number] => {
		const r = (Math.abs(cos / ARM(y, 1)) ** 2.2 + Math.abs(sin / ARM(y, 2)) ** 2.2) ** (-1 / 2.2);
		return [r * cos, r * sin];
	};
	const n = from.length - 1;
	const ids = Array.from({ length: rows + 1 }, (_, r) =>
		from.map((p0, c) => {
			const y = start + ((top - start) * r) / rows;
			const p = r ? place(c, y) : p0;
			const [a, b] = [place((c + 1) % n, y), place((c + n - 1) % n, y)];
			const up = place(c, y + 0.004);
			const down = place(c, y - 0.004);
			const t: V3 = [a[0] - b[0], 0, a[2] - b[2]];
			const s: V3 = [up[0] - down[0], 0.008, up[2] - down[2]];
			const cross = unit([
				t[1] * s[2] - t[2] * s[1],
				t[2] * s[0] - t[0] * s[2],
				t[0] * s[1] - t[1] * s[0]
			]);
			const k = cross[0] * (p[0] - middle[0]) + cross[2] * (p[2] - middle[1]) < 0 ? -1 : 1;
			const nn: V3 = [cross[0] * k, cross[1] * k, cross[2] * k];
			const own = handWay(rim[c]!.n);
			const blend = r ? soft(0.03, 0, y - start) : 1;
			// The painter thinks in the hand's millimetres.
			brush.hand.push((p[2] - WRIST[2]) * 1000, (WRIST[1] - p[1]) * 1000, (p[0] - WRIST[0]) * 1000);
			brush.spot.push(0, 0, 0, -1);
			const facing = unit([
				nn[0] + (own[0] - nn[0]) * blend,
				nn[1] + (own[1] - nn[1]) * blend,
				nn[2] + (own[2] - nn[2]) * blend
			]);
			brush.back.push(soft(-0.35, 0.4, facing[0]));
			return clay.put('skin', {
				p,
				n: facing,
				uv: onSheet('arm', c / n, r / rows),
				hold: ending(y),
				deep: 0.04
			});
		})
	);
	clay.grid(ids);
}
