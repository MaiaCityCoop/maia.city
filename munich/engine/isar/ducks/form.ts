// A mallard at rest on the water: its line of floating is at 0, it looks to +z. The drake with
// bottle green head, white ring and chestnut breast; the duck in browns with darker feathers.
import { coat, type Coat, Form, type V3 } from '../things/form';

const [GREEN, RING, CHESTNUT] = [coat(0x14402c, 0.45), coat(0xe4e2d8), coat(0x4a2a1c)];
const [FLANK, BACK, RUMP, TAIL] = [coat(0xb1aea4), coat(0x6b6055), coat(0x15161a), coat(0xd8d5cb)];
const BROWNS = [coat(0x775d41), coat(0x654c33), coat(0x826849), coat(0x5b442e)] as const;
const [CROWN, CHEEK] = [coat(0x4d3b29), coat(0x9b8262)];
const [YELLOW, ORANGE, EYE] = [coat(0xb7a63a, 0.5), coat(0xa86a35, 0.55), coat(0x08080a, 0.3)];

/** Half width, half height and middle of the body at a place from tail (0) to breast (1). */
function girth(t: number): { w: number; h: number; y: number } {
	const r = Math.sin(Math.PI * t ** 0.86) ** 0.62;
	const tail = Math.max(1 - t / 0.3, 0) ** 2;
	return { w: 0.012 + 0.098 * r, h: 0.006 + 0.082 * r, y: 0.03 + 0.055 * tail + 0.012 * t };
}

function plumage(drake: boolean, u: number, t: number): Coat {
	// Around the body: 0.25 is the keel, 0.75 the back.
	const back = Math.abs(u - 0.75) < 0.17;
	if (!drake)
		return BROWNS[
			(Math.floor(u * 14) * 3 + Math.floor(t * 9) * 5 + Math.floor(u * 5)) % BROWNS.length
		]!;
	if (t < 0.12) return TAIL;
	if (t < 0.25) return RUMP;
	if (t > 0.76) return CHESTNUT;
	return back ? BACK : FLANK;
}

export function duck(drake: boolean): Form {
	const f = new Form();
	const body = (u: number, v: number): V3 => {
		const a = -u * Math.PI * 2;
		const { w, h, y } = girth(Math.min(Math.max(v, 0.001), 0.999));
		return [Math.cos(a) * w, y + Math.sin(a) * h, -0.25 + 0.46 * v];
	};
	f.skin(14, 9, body, (u, v) => plumage(drake, u, v));
	// Neck and head are one bulge of a tube that leans forward.
	const neck = (u: number, v: number): V3 => {
		const a = -u * Math.PI * 2;
		const head = Math.sin(Math.min(Math.max((v - 0.5) / 0.5, 0), 1) * Math.PI) ** 0.7;
		const r = (0.036 - 0.02 * Math.min(v * 1.7, 1)) * (v > 0.5 ? 2 - 2 * v : 1) + 0.031 * head;
		const [y, z] = [0.06 + 0.185 * v, 0.132 + 0.052 * v];
		return [Math.cos(a) * r, y, z - Math.sin(a) * r * (1 + 0.4 * head)];
	};
	f.skin(
		10,
		9,
		(u, v) => neck(1 - u, Math.min(Math.max(v, 0), 0.9999)),
		(u, v) => {
			if (drake) return v < 0.22 ? CHESTNUT : v < 0.34 ? RING : GREEN;
			return v > 0.85 ? CROWN : v > 0.5 ? CHEEK : BROWNS[Math.floor(u * 10) % 2]!;
		}
	);
	const bill = drake ? YELLOW : ORANGE;
	f.box([0, 0.193, 0.232], [0.022, 0.014, 0.05], bill);
	f.box([0, 0.19, 0.258], [0.028, 0.008, 0.032], bill);
	for (const x of [-0.031, 0.031]) f.box([x, 0.215, 0.192], [0.004, 0.008, 0.008], EYE);
	return f;
}
