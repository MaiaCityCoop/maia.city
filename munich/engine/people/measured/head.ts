// The measured head with its ears and neck, down to the collar: skin, the wet edge and the lashes
// of the lids, the balls of the eyes, and the dark between the lips.
import { headHold } from '../models/grow/holds';
import { FACE_MARK, type Fine, MARKS, PAINT } from '../models/paint';
import { type Hold, Shape, unit, type V3 } from '../models/shape';
import { B } from '../motion/bones';
import { gradeOf, type Kind, type Skin } from './contract';
import { eyesOf, formOf, type PeopleFile, skinOf, yokeOf } from './file';
import { settle } from './hair-scalp';
import { awake, balls, closing, lashes, onBalls, wetRims } from './lids';
import { hollow, JAW_SHARE, sealed } from './mouth';
import { put } from './skin';
import type { Head } from './who';

const OWN: Hold = [B.head, 0, 0];

/**
 * Clothes are cut over a grown man and a grown woman. A child, or somebody old, whose chest comes
 * further forward than theirs goes back under the cloth from the throat down.
 */
function fitting(file: PeopleFile, kind: Kind): (p: V3) => V3 {
	const cut = kind.startsWith('woman') ? 'woman' : 'man';
	if (kind === cut) return tucked;
	const [own, cloth] = [formOf(file, kind, {}).trunk, formOf(file, cut, {}).trunk];
	const [ownTop, clothTop] = [yokeOf(file, kind), yokeOf(file, cut)];
	/** How much higher its shoulders are than those the cloth lies on. */
	const above = (x: number, z: number) => {
		const [a, b] = [ownTop(x, z), clothTop(x, z)];
		return b > 1.25 ? Math.max(a - b, 0) : 0;
	};
	return ([x, y, z]) => {
		const t = Math.min(Math.max((1.515 - y) / 0.05, 0), 1);
		if (!t) return tucked([x, y, z]);
		const [ax, az] = own.axis(y);
		const round = Math.atan2(x - ax, z - az);
		const k = 1 + t * Math.min(cloth.reach(round, y) / own.reach(round, y) - 1, 0);
		const [nx, nz] = [ax + (x - ax) * k, az + (z - az) * k];
		const out = Math.min(Math.max((Math.hypot(x, z - 0.012) - 0.055) / 0.03, 0), 1);
		return tucked([nx, y - t * out * (above(nx, nz) + 0.004), nz]);
	};
}

/** Under a collar the skin keeps clear of the cloth, and on the shoulders it sinks under its edge. */
function tucked([x, y, z]: V3): V3 {
	const t = Math.min(Math.max((1.475 - y) / 0.045, 0), 1) + Math.max((1.45 - y) / 0.03, 0);
	const far = Math.hypot(x, z - 0.012) || 1;
	const k = 1 - (0.008 * t) / far;
	const out = Math.min(Math.max((Math.abs(x) - 0.062) / 0.026, 0), 1);
	return [x * k, y < 1.53 ? y - 0.016 * out * out : y, 0.012 + (z - 0.012) * k];
}

/** Down to the ring in which a neck goes into a collar, lower in front than at the nape. */
const collar = ([x, y, z]: V3) =>
	Math.min(
		y - 1.39,
		y > 1.54
			? 1
			: 0.094 - 0.6 * Math.max(1.47 - y, 0) - Math.hypot(x, (z > 0.014 ? 1.15 : 0.6) * (z - 0.014))
	);

/** What stands in the place of the jaw where a point lies in a nostril, which goes along with none. */
export const NOSTRIL = 0.36;
/** There is no light under the wings of a nose: how high they are says the lip of the same face. */
function nostrils({ points, fields }: Skin): (i: number) => boolean {
	const high = (i: number) => points[i * 3 + 1]!;
	const lip = fields.lip.reduce((top, v, i) => (v > 0.5 ? Math.max(top, high(i)) : top), 0);
	return (i) => {
		const [x, over] = [Math.abs(points[i * 3]!), high(i) - lip];
		const isNear = x > 0.004 && x < 0.016 && over > 0.0125 && over < 0.027;
		return isNear && points[i * 3 + 2]! < -0.088 && fields.shade[i]! < 0.74;
	};
}

/** What the skin tells the shader of its place (heads.glsl.ts moves by it, look/face.glsl.ts paints). */
function toldOf(skin: Skin, shut: Float32Array) {
	const { points, fields } = skin;
	const isNostril = nostrils(skin);
	return (i: number): readonly [number, number] => {
		// Lips, lids, brows and ears are never near each other, so they share one number, and so do the
		// hair and the jaw, which are a hand apart.
		const low = points[i * 3 + 1]! < 1.63 && fields.scalp[i]! < 0.05;
		return [
			Math.max(fields.lip[i]!, fields.brow[i]!, shut[i]!, fields.ear[i]!),
			isNostril(i) ? NOSTRIL : low ? fields.jaw[i]! * JAW_SHARE : fields.scalp[i]!
		];
	};
}

/**
 * Few corners stand round the eyes and lips of the coarser nets. One that lies in the dark behind a
 * lid or a lip, and looks inward, would smear its shade over half a cheek: there it looks ahead.
 */
function plainly({ points, normals, fields }: Skin, coarsest: boolean): void {
	const { shade, ear, lash, lip, jaw } = fields;
	for (const [i, seen] of shade.entries()) {
		if (coarsest && ear[i]! < 0.5) shade[i] = Math.max(seen, 0.82);
		const isRim = lip[i]! > 0.2 && seen < 0.76;
		if (isRim && !coarsest) shade[i] = Math.max(seen, 0.62);
		// Nor may the lower edge of a lip, which looks down, run on to the chin.
		const hangs = lip[i]! > 0.2 && jaw[i]! > 0.45 && normals[i * 3 + 1]! < -0.4;
		if (hangs) lip[i] = 0.2;
		if (isRim || hangs || lash[i]! > 0.5)
			normals.set(unit([Math.sign(points[i * 3]!) * 0.35, 0.05, -1]), i * 3);
	}
}

export function headFrom(file: PeopleFile, head: Head, fine: Fine): Shape {
	const { kind } = head;
	const shares = { ...head.shares, blink: awake(file, head) };
	// Under the hair every head is the same skull, or no cut would fit it.
	const skin = settle(file, skinOf(file, 'head', kind, shares, gradeOf(fine)));
	const close = fine === 'closest';
	const eyes = eyesOf(file, kind);
	onBalls(skin, eyes);
	sealed(skin, close);
	const { fields } = skin;
	if (!close) plainly(skin, !fine);
	const code =
		FACE_MARK.measured +
		(kind.startsWith('man') || kind.startsWith('boy') ? FACE_MARK.man : 0) +
		(kind.endsWith('old') ? FACE_MARK.old : 0) +
		(/boy|girl/.test(kind) ? FACE_MARK.child : 0) +
		(fine ? FACE_MARK.eyes : 0);
	const s = new Shape().with(PAINT.skin, OWN).marked(code / MARKS);
	const shut = closing(file, skin, eyes);
	put(s, skin, {
		bent: fitting(file, kind),
		wanted: collar,
		hold: headHold,
		mark: (i) =>
			code + (shut[i]! > 0 ? FACE_MARK.lid : 0) + (fields.ear[i]! > 0.98 ? FACE_MARK.ear : 0),
		told: toldOf(skin, shut)
	});
	hollow(s, skin, code, close);
	// From some ten metres on eyes are painted on closed lids.
	if (!fine) return s;
	balls(s, skin, eyes, close);
	wetRims(s, skin, eyes, code, shut);
	// Every net has the lids of the finest one, or lashes would grow beside them.
	const best = close ? skin : skinOf(file, 'head', kind, shares, 'closest');
	onBalls(best, eyes);
	const long = /man|boy/.test(kind) && !kind.startsWith('woman') ? 0.0058 : 0.0078;
	const size = { code, long, steps: close ? 8 : 4 };
	lashes(s, best, eyes, size, close ? shut : closing(file, best, eyes));
	return s;
}
