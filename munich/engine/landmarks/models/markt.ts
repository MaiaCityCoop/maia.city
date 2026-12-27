// The maypole of the Viktualienmarkt, white and blue, and the Temple of Diana in the Hofgarten.
import type { Clay, V2 } from '../kit/clay';
import type { Way } from '../kit/fort';
import { type Opening, surround, wall } from '../kit/openings';
import { figure, finial, limb, lump } from '../kit/ornament';
import { box, cap, cornice, lathe, moulding, polygon, prism } from '../kit/shapes';
import { BRONZE, COPPER, skin } from '../kit/skins';
import type { Model } from './model';

const WHITE = skin('plain', 0xe9e7df);
const BLUE = skin('plain', 0x2f6db5);
const GREEN = skin('plain', 0x2f5a30);
const STONE = skin('ashlar', 0xa79f8f);
const BOARDS = ([0x8e2f2a, 0xc79a3a, 0x33608f, 0x3f6b3e] as const).map((hex) => skin('plain', hex));
/** Metres; the pole is renewed every few years, so this is its usual height, not a survey. */
const POLE = 33;

/** One blue and one white band wound round a tapering pole. */
function spiral(c: Clay): void {
	const sides = c.detail ? 12 : 5;
	const steps = c.detail ? 90 : 18;
	const at = (i: number, k: number): [number, number, number] => {
		const a = (i / sides) * Math.PI * 2;
		const y = 1 + ((POLE - 1) * k) / steps;
		const r = 0.36 - 0.24 * (k / steps);
		return [Math.cos(a) * r, y, Math.sin(a) * r];
	};
	for (let k = 0; k < steps; k++)
		for (let i = 0; i < sides; i++) {
			const band = Math.floor(((i / sides + k * 0.11) % 1) * 2);
			c.flat([at(i + 1, k), at(i, k), at(i, k + 1), at(i + 1, k + 1)], band ? BLUE : WHITE);
		}
}

function wreath(c: Clay, y: number, r: number): void {
	const n = c.detail ? 16 : 6;
	for (let i = 0; i < n; i++) {
		const at = (k: number): [number, number, number] => {
			const a = (k / n) * Math.PI * 2;
			return [Math.cos(a) * r, y, Math.sin(a) * r];
		};
		limb(c, at(i), at(i + 1), 0.16, GREEN, 1);
	}
	for (let i = 0; i < 4; i++) {
		const a = (i * Math.PI) / 2;
		limb(c, [Math.cos(a) * r, y, Math.sin(a) * r], [0, y + r * 1.1, 0], 0.03, BLUE, 1, 3);
	}
}

function maypole(c: Clay): void {
	prism(c, polygon(8, 1.5, 0), -0.6, 0.45, STONE, { top: STONE });
	box(c, [0, 0.45, 0], [1, 1, 1], STONE);
	spiral(c);
	// The guilds' signs, brewers and butchers and dancers, stand out on both sides in pairs.
	for (let i = 0; i < 7; i++) {
		const y = 6.5 + i * 3.1;
		box(c, [0, y - 0.12, 0], [4.2 - i * 0.22, 0.12, 0.12], WHITE, 'none');
		for (const s of [1, -1]) {
			const x = s * (1.35 - i * 0.05);
			box(c, [x, y, 0], [1.25, 1.35, 0.06], BOARDS[(i + (s > 0 ? 0 : 2)) % 4]!, 'none');
			if (!c.detail) continue;
			box(c, [x, y + 0.1, 0], [1.0, 1.1, 0.09], WHITE, 'none');
			lump(c, [x, y + 0.55, 0], [0.26, 0.4, 0.08], BOARDS[(i + 1) % 4]!, 7);
		}
	}
	wreath(c, 28.6, 1.15);
	wreath(c, 31, 0.7);
	finial(c, [0, POLE - 0.1, 0], 0.22, 0.9);
}

export const maibaum: Model = {
	name: 'Maibaum',
	at: [43.3, 254.5],
	reach: 5,
	make(c, ground) {
		const y = ground(43.3, 254.5);
		c.flood = { ground: y, reach: 26, level: 0.6 };
		c.at(43.3, y, 254.5, -0.25, () => maypole(c));
	}
};

const CREAM = skin('plaster', 0xe3cf9a);
const TRIM = skin('plain', 0xe6dfcc);
const [CX, CZ, R] = [335.6, -616.5, 7.7];
const TURN = Math.PI / 8 - 0.3;

/** Eight arches under a copper roof, and on it the bronze Bavaria of 1623 with her wreath. */
function temple(c: Clay): void {
	const ring = polygon(8, R, TURN);
	const inner = polygon(8, R - 1.1, TURN);
	ring.forEach((a, i) => {
		const b = ring[(i + 1) % 8]!;
		c.along(a, b, 0, (w) => {
			const arch: Opening = { x: w / 2, y: 0, w: 3, h: 5.2, head: 'round' };
			wall(c, [0, -0.6, w, 7.6], [{ ...arch, fill: { through: true, deep: 1.1 } }], CREAM);
			surround(c, arch, 0.35, 0.14, TRIM, false);
			for (const x of [0.35, w - 0.35]) box(c, [x, -0.6, 0.12], [0.6, 7.4, 0.24], TRIM, 'n down');
		});
		const [p, q] = [inner[(i + 1) % 8]!, inner[i]!];
		c.along(p, q, 0, (w) =>
			wall(
				c,
				[0, -0.6, w, 7.6],
				[{ x: w / 2, y: 0, w: 3, h: 5.2, head: 'round', fill: { through: true, deep: 0 } }],
				CREAM
			)
		);
	});
	moulding(c, ring, 6.9, cornice(0.6, 0.9), TRIM);
	cap(c, inner, 7.2, TRIM, true);
	const roof: V2[] = [
		[R + 0.7, 7.7],
		[R - 0.6, 9.2],
		[R - 2.6, 10.8],
		[2.3, 11.8],
		[1.5, 12.1],
		[1.4, 13.1],
		[0.9, 13.6]
	];
	lathe(c, roof, COPPER, { sides: 8, faces: true, phase: TURN });
	figure(c, [0, 13.5, 0], 2.4, BRONZE);
	if (c.detail) limb(c, [0.35, 15, 0], [0.75, 15.9, 0.1], 0.06, BRONZE);
}

export const dianatempel: Model = {
	name: 'Dianatempel',
	at: [CX, CZ],
	reach: 9,
	make(c, ground) {
		const y = ground(CX, CZ);
		c.flood = { ground: y, reach: 18, level: 0.8 };
		c.at(CX, y, CZ, 0, () => {
			temple(c);
			cap(c, polygon(8, R + 0.9, TURN), 0.06, STONE);
		});
	}
};
export const dianaWays: Way[] = [0, 1, 2, 3].map((i) => {
	const a = TURN + ((i + 0.5) * Math.PI) / 4;
	const [dx, dz] = [Math.cos(a) * (R + 0.6), Math.sin(a) * (R + 0.6)];
	return { from: [CX - dx, CZ - dz], to: [CX + dx, CZ + dz], wide: 3 };
});
