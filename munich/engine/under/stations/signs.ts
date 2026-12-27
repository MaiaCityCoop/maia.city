// The plain signs people need to find their way: the station's name along the tracks, the way out
// over every stair with the lines one reaches there. Drawn by code; no poster and no logo of a
// company, only the letters U and S as they stand over every entrance.
import { carry, FULL } from '../../render/carry';
import { CanvasTexture, LinearMipmapLinearFilter, Mesh, SRGBColorSpace, type Texture } from 'three';
import type { RoomKit, V2 } from '../../rooms/contract';
import { block, joined, Sheet } from '../../rooms/shapes';
import type { Ways } from '../data';
import type { LineName } from '../lines';
import { RISE } from '../places';
import type { Floor, Well } from '../plan';
import { badge, FONT } from '../trains/sheet';
import type { Built } from './plain';
import { shining } from './runs';
import { wellFrame } from './shape';

type Draw = (c: CanvasRenderingContext2D, width: number, height: number) => void;

/** A picture drawn with letters; in the bake and in tests there is nothing to draw on. */
export function lettered(width: number, height: number, draw: Draw): Texture | null {
	if (typeof document === 'undefined') return null;
	const canvas = document.createElement('canvas');
	// A whole sheet of signs is six megabytes on the card; on a phone's small screen half as fine
	// a one reads just as well.
	const share = carry.side < FULL.side && Math.min(width, height) > 512 ? 0.5 : 1;
	[canvas.width, canvas.height] = [width * share, height * share];
	const pen = canvas.getContext('2d')!;
	pen.scale(share, share);
	draw(pen, width, height);
	const picture = new CanvasTexture(canvas);
	picture.colorSpace = SRGBColorSpace;
	picture.minFilter = LinearMipmapLinearFilter;
	picture.anisotropy = 8;
	return picture;
}

export const BLUE = '#0a57a4';
export const GREEN = '#3a8a2f';

/** The white U on blue and the white S on green, as they stand at every way in. */
export function letter(
	c: CanvasRenderingContext2D,
	system: 'u' | 's',
	x: number,
	y: number,
	size: number
) {
	c.fillStyle = system === 'u' ? BLUE : GREEN;
	c.beginPath();
	if (system === 'u') c.rect(x, y, size, size);
	else c.arc(x + size / 2, y + size / 2, size / 2, 0, Math.PI * 2);
	c.fill();
	c.fillStyle = '#ffffff';
	c.font = `bold ${size * 0.82}px ${FONT}`;
	c.textAlign = 'center';
	c.textBaseline = 'middle';
	c.fillText(system.toUpperCase(), x + size / 2, y + size * 0.55);
}

/** Lines that stop on the floors of a station other than this one. */
function linesBeyond(floor: Floor, ways: Ways): LineName[] {
	const keys = ways.floors
		.filter((f) => f.folder === floor.folder && f.name !== floor.name)
		.flatMap((f) => f.halls);
	const tracks = ways.halls
		.filter((h) => keys.includes(h.place))
		.flatMap((h) => h.rails.map((r) => r.track));
	const own = floor.halls.flatMap((k) =>
		ways.halls.find((h) => h.place === k)!.rails.map((r) => r.track)
	);
	const names = (list: string[]) =>
		ways.tracks.filter((t) => list.includes(t.name)).flatMap((t) => t.lines.split(' '));
	const here = names(own);
	return [...new Set(names(tracks))].filter((l) => !here.includes(l)).sort();
}

/** Metres from the track's middle to the wall on one side, or null where there is none near. */
export function wallBeside(b: Built, from: V2, to: V2): number | null {
	const [dx, dz] = [to[0] - from[0], to[1] - from[1]];
	let best: number | null = null;
	for (const { area } of b.floor.cells)
		for (const raw of [area.ring, ...area.holes])
			raw.forEach((p, i) => {
				const [a, c] = [b.turn.at(p), b.turn.at(raw[(i + 1) % raw.length]!)];
				const [ex, ez] = [c[0] - a[0], c[1] - a[1]];
				const det = dx * ez - dz * ex;
				if (Math.abs(det) < 1e-9) return;
				const [ox, oz] = [a[0] - from[0], a[1] - from[1]];
				const [t, u] = [(ox * ez - oz * ex) / det, (ox * dz - oz * dx) / det];
				if (t > 0 && u >= 0 && u <= 1 && (best === null || t < best)) best = t;
			});
	return best;
}

/** A sign from its left to its right corner, as one reads it; `u` tells its part of a picture. */
export function plate(
	sheet: Sheet,
	l: V2,
	r: V2,
	[y0, y1]: V2,
	[u0, u1]: V2 = [0, 1],
	[v0, v1]: V2 = [0, 1]
): void {
	sheet.face(
		[
			[l[0], y0, l[1]],
			[r[0], y0, r[1]],
			[r[0], y1, r[1]],
			[l[0], y1, l[1]]
		],
		[
			[u0, v0],
			[u1, v0],
			[u1, v1],
			[u0, v1]
		]
	);
}

/** Places on the wall behind a track, `every` metres apart, each `long` wide and a hand off it. */
export function behind(b: Built, long: number, every: number, shift = 0): [V2, V2][] {
	const out: [V2, V2][] = [];
	for (const rail of b.rails)
		for (const side of ['left', 'right'] as const) {
			if (rail[side]) continue;
			const line = b.edge(rail, side, 1, 1);
			const middle = b.edge(rail, side, 0, 1);
			const n = Math.floor((line.length - 8) / every);
			for (let i = 0; i <= n; i++) {
				const k = Math.round(line.length / 2 + (i - n / 2) * every + shift);
				const [p, q] = [middle[k], line[k]];
				if (!p || !q) continue;
				const far = wallBeside(b, p, q);
				if (far === null || far > 3.4) continue;
				const [ux, uz] = [q[0] - p[0], q[1] - p[1]];
				const at: V2 = [p[0] + ux * (far - 0.05), p[1] + uz * (far - 0.05)];
				// Seen from the track the wall's left lies to the left of the way to it.
				const half = long / 2;
				out.push([
					[at[0] + uz * half, at[1] - ux * half],
					[at[0] - uz * half, at[1] + ux * half]
				]);
			}
		}
	return out;
}

const NAME = { long: 5.2, high: 0.52, every: 23, foot: 1.72 };

function names(kit: RoomKit, b: Built, ways: Ways): void {
	const hall = ways.halls.find((h) => h.place === b.floor.halls[0]);
	if (!hall) return;
	const sheet = new Sheet();
	const foot = NAME.foot - RISE[hall.system] + 1;
	for (const [l, r] of behind(b, NAME.long, NAME.every))
		plate(sheet, l, r, [foot, foot + NAME.high]);
	const map = lettered(1024, 102, (c, w, h) => {
		c.fillStyle = hall.system === 'u' ? '#12356b' : '#1a4c94';
		c.fillRect(0, 0, w, h);
		c.fillStyle = '#ffffff';
		c.textAlign = 'center';
		c.textBaseline = 'middle';
		c.font = `bold ${h * 0.7}px ${FONT}`;
		c.fillText(hall.title, w / 2, h * 0.54, w - 40);
	});
	kit.add(new Mesh(sheet.geometry(), kit.surface({ colour: [1, 1, 1], rough: 0.35, map })), {
		bakes: false
	});
}

/** One sign over the foot of a stair, hung from the ceiling, lit from inside. */
function exits(kit: RoomKit, b: Built, ways: Ways, wells: readonly Well[]): void {
	const lines = linesBeyond(b.floor, ways);
	const groups: Record<'street' | 'floor', Well[]> = { street: [], floor: [] };
	for (const w of wells) groups[w.to === 'street' ? 'street' : 'floor'].push(w);
	const boxes = [];
	for (const kind of ['street', 'floor'] as const) {
		if (!groups[kind].length) continue;
		const sheet = new Sheet();
		const shown = kind === 'floor' ? lines.slice(0, 8) : [];
		const long = 1.5 + shown.length * 0.36;
		for (const w of groups[kind]) {
			const { at, low } = wellFrame(w, b.turn, b.floor.y);
			const [l, r] = [at(w.opens - 0.35, -long / 2), at(w.opens - 0.35, long / 2)];
			const y = low + 2.3;
			// Whoever comes to the stair looks up along it: left of its way is his left.
			plate(sheet, l, r, [y, y + 0.34], [0, 1], [0.5, 1]);
			// And whoever comes down reads on its back where the trains are.
			plate(
				sheet,
				at(w.opens - 0.27, long / 2),
				at(w.opens - 0.27, -long / 2),
				[y, y + 0.34],
				[0, 1],
				[0, 0.5]
			);
			const [x, z] = at(w.opens - 0.31, 0);
			const g = block([0, 0, 0], [long + 0.04, 0.38, 0.06]);
			g.rotateY(Math.atan2(l[1] - r[1], r[0] - l[0]));
			boxes.push(g.translate(x, y - 0.02, z));
		}
		const map = lettered(Math.round(long * 256), 174, (c, wide, both) => {
			const h = both / 2;
			c.fillStyle = '#10151b';
			c.fillRect(0, 0, wide, both);
			(['u', 's'] as const).forEach((system, i) =>
				letter(c, system, h * (0.3 + i), h * 1.14, h * 0.72)
			);
			c.fillStyle = '#ffffff';
			c.textAlign = 'left';
			c.textBaseline = 'middle';
			c.font = `bold ${h * 0.56}px ${FONT}`;
			c.fillText('\u2191 Ausgang', h * 0.3, h * 0.54);
			c.fillText('\u2191', h * 2.5, h * 1.54);
			shown.forEach((line, i) =>
				badge(c, line, [1.44 * 256 + i * 0.36 * 256, h * 0.2, 0.32 * 256, h * 0.6])
			);
		});
		const glow = 'shine = diffuseColor.rgb * 60.0; diffuseColor.rgb *= 0.25;';
		const lit = shining(kit, { colour: [1, 1, 1], rough: 0.3, map }, glow);
		kit.add(new Mesh(sheet.geometry(), lit), { bakes: false });
	}
	if (boxes.length)
		kit.add(new Mesh(joined(boxes), kit.surface({ colour: [0.05, 0.05, 0.055], rough: 0.4 })), {
			bakes: false
		});
}

export function signs(kit: RoomKit, b: Built, ways: Ways): void {
	if (b.rails.length) names(kit, b, ways);
	exits(kit, b, ways, b.wells.up);
}
