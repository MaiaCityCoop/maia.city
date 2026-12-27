// Boards over the platforms with the next trains, counted down by the same timetable that moves
// them; and the letters and names over the ways in from the street.
import {
	CanvasTexture,
	Group,
	LinearMipmapLinearFilter,
	Mesh,
	ShaderMaterial,
	SRGBColorSpace,
	type Texture,
	type Vector3
} from 'three';
import type { V2, V3 } from '../rooms/contract';
import { Sheet } from '../rooms/shapes';
import type { DarkUniforms } from './dark';
import type { Ways } from './data';
import type { Rail } from './plan';
import { type Station, stationAt } from './lines';
import { FOLDERS, type Folder, RISE } from './places';
import { spot } from './line';
import { letter, lettered } from './stations/signs';
import { type Departure, departures, type Trains } from './trains';
import { badge, FONT } from './trains/sheet';

const SHEET = 1024;
const ROW = 128;

/** Where a sign lies on the atlas: left, foot, right, head. */
export function signUv(what: Folder | 'u' | 's'): [number, number, number, number] {
	const k = 1 / SHEET;
	if (what === 'u' || what === 's') {
		const x = what === 'u' ? 0 : 256;
		return [x * k, 0, (x + 256) * k, 256 * k];
	}
	const top = SHEET - FOLDERS.indexOf(what) * ROW;
	return [0, (top - ROW) * k, 1, top * k];
}

/**
 * A station's plate as it hangs over a way in: U, S or both, its name, and every line that calls
 * there by the timetable, in two rows where there are many.
 */
export function nameplate(
	c: CanvasRenderingContext2D,
	{ title, u, s }: Station,
	[x, y, w, h]: [number, number, number, number]
): void {
	c.fillStyle = '#0d2f5c';
	c.fillRect(x, y, w, h);
	const letters = [...(u.length ? (['u'] as const) : []), ...(s.length ? (['s'] as const) : [])];
	const tall = h * 0.6;
	letters.forEach((one, k) => letter(c, one, x + h * 0.18 + k * h * 0.69, y + h * 0.2, tall));
	const lines = [...u, ...s];
	const rows = lines.length > 5 ? 2 : 1;
	const across = Math.ceil(lines.length / rows);
	const [wide, high] = rows > 1 ? [h * 0.45, h * 0.32] : [h * 0.5, h * 0.36];
	const step = wide + h * 0.06;
	const right = x + w - h * 0.16;
	lines.forEach((line, i) => {
		const row = Math.floor(i / across);
		const top = y + h / 2 - (rows * (high + h * 0.08) - h * 0.08) / 2 + row * (high + h * 0.08);
		badge(c, line, [right - (across - (i % across)) * step, top, wide, high]);
	});
	const from = x + h * 0.31 + letters.length * h * 0.69;
	const room = right - across * step - h * 0.12 - from;
	c.fillStyle = '#ffffff';
	c.textAlign = 'left';
	c.textBaseline = 'middle';
	// A long name is written smaller, not narrower.
	c.font = `bold ${h * 0.48}px ${FONT}`;
	const size = Math.min(1, room / c.measureText(title).width) * h * 0.48;
	c.font = `bold ${size}px ${FONT}`;
	c.fillText(title, from, y + h * 0.52);
}

/** The timetable's station over one of the five that one can walk into. */
export const stationOf = ({ plans, times }: Ways, folder: Folder): Station =>
	stationAt(times, ...plans.find((p) => p.folder === folder)!.centre);

/** One picture with the names of the five stations and both letters. */
export const signAtlas = (ways: Ways): Texture | null =>
	lettered(SHEET, SHEET, (c) => {
		c.fillStyle = '#0d2f5c';
		c.fillRect(0, 0, SHEET, SHEET);
		FOLDERS.forEach((folder, i) => nameplate(c, stationOf(ways, folder), [0, i * ROW, SHEET, ROW]));
		// The letters fill the faces of their cubes.
		for (const [s, x] of [
			['u', 0],
			['s', 256]
		] as const) {
			c.fillStyle = s === 'u' ? '#0a57a4' : '#ffffff';
			c.fillRect(x, SHEET - 256, 256, 256);
			letter(
				c,
				s,
				x + (s === 'u' ? 0 : 14),
				SHEET - 256 + (s === 'u' ? 0 : 14),
				s === 'u' ? 256 : 228
			);
		}
	});

const [WIDE, HIGH] = [640, 176];
/** Metres of a board, and where along the platform it hangs. */
const LONG = 1.9;
const TALL = LONG * (HIGH / WIDE);
const PLACES = [-34, 26];

type Board = {
	/** The tracks whose trains stop at this edge: two pairs of lines share one in the south. */
	tracks: string[];
	place: string;
	at: V3;
	canvas: CanvasRenderingContext2D | null;
	picture: CanvasTexture | null;
	mesh: Mesh;
	/** What it says now, so that it is only painted when a word has changed. */
	says: string;
	asked: number;
};

const FRAGMENT = /* glsl */ `
uniform sampler2D tBoard;
uniform float uLux;
varying vec2 vUv;
void main() {
	vec3 c = texture2D(tBoard, vUv).rgb;
	gl_FragColor = vec4(c * uLux * 190.0 + vec3(0.6) * uLux, 1.0);
}`;

export class Boards {
	readonly object = new Group();
	private readonly boards: Board[] = [];
	private readonly owned: { dispose(): void }[] = [];

	constructor(
		private readonly ways: Ways,
		private readonly trains: Trains,
		u: DarkUniforms
	) {
		this.object.name = 'boards';
		for (const hall of ways.halls)
			for (const rail of hall.rails) {
				const twin = this.boards.find((b) => b.place === hall.place && this.shares(b, rail));
				if (twin) {
					twin.tracks.push(rail.track);
					continue;
				}
				const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
				if (canvas) [canvas.width, canvas.height] = [WIDE, HIGH];
				const picture = canvas && new CanvasTexture(canvas);
				if (picture) {
					picture.colorSpace = SRGBColorSpace;
					picture.minFilter = LinearMipmapLinearFilter;
					picture.anisotropy = 4;
				}
				const face = new ShaderMaterial({
					uniforms: { tBoard: { value: picture }, uLux: u.uLux },
					vertexShader:
						'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
					fragmentShader: FRAGMENT,
					toneMapped: false
				});
				const { geometry, at } = this.hang(hall.system, rail.track, rail.at, rail.left ? -1 : 1);
				const mesh = new Mesh(geometry, face);
				mesh.visible = false;
				mesh.matrixAutoUpdate = false;
				this.object.add(mesh);
				this.owned.push(geometry, face);
				const c = canvas?.getContext('2d') ?? null;
				this.boards.push({
					...{
						tracks: [rail.track],
						place: hall.place,
						at,
						canvas: c,
						picture,
						mesh,
						says: '',
						asked: -1
					}
				});
			}
	}

	/** Whether a rail is the one a board hangs over already: a hand apart, bends included. */
	private shares({ at }: Board, { track, at: middle }: Rail): boolean {
		const { x, z } = this.ways.tracks.find((t) => t.name === track)!.line.read(middle, spot());
		return Math.hypot(x - at[0], z - at[2]) < 2.5;
	}

	/** Two boards with a face on both sides, square to the track, over the platform's edge. */
	private hang(system: 'u' | 's', track: string, middle: number, side: number) {
		const { line } = this.ways.tracks.find((t) => t.name === track)!;
		const at = spot();
		const sheet = new Sheet();
		const y0 = RISE[system] + 2.42;
		for (const s of PLACES) {
			const { x, y, z, dx, dz } = line.read(middle + s, at);
			const k = 1 / Math.hypot(dx, dz);
			const [ax, az] = [dx * k, dz * k];
			const near = side * 2.5;
			const far = side * (2.5 + LONG);
			const p = (right: number, on: number): V2 => [
				x - az * right + ax * on,
				z + ax * right + az * on
			];
			const [a, b] = [Math.min(near, far), Math.max(near, far)];
			// Read by whoever looks along the track: his left is left of it.
			for (const [l, r] of [
				[p(a, -0.07), p(b, -0.07)],
				[p(b, 0.07), p(a, 0.07)]
			] as [V2, V2][])
				sheet.face(
					[
						[l[0], y + y0, l[1]],
						[r[0], y + y0, r[1]],
						[r[0], y + y0 + TALL, r[1]],
						[l[0], y + y0 + TALL, l[1]]
					],
					[
						[0, 0],
						[1, 0],
						[1, 1],
						[0, 1]
					]
				);
		}
		const { x, y, z } = line.read(middle, at);
		return { geometry: sheet.geometry(), at: [x, y, z] as V3 };
	}

	show(eye: Vector3, time: number, hour: number, on: boolean): void {
		for (const board of this.boards) {
			const [x, y, z] = board.at;
			const seen = on && Math.hypot(eye.x - x, eye.z - z) < 160 && Math.abs(eye.y - y) < 9;
			board.mesh.visible = seen;
			// Looked up twice a second; a film that jumps back is served as well.
			if (!seen || Math.abs(time - board.asked) < 0.5) continue;
			board.asked = time;
			this.write(board, departures(this.trains, board.tracks, board.place, time, hour, 3));
		}
	}

	private write(board: Board, list: readonly Departure[]): void {
		const { canvas: c, picture } = board;
		const says = list.map((d) => `${d.line}${d.to}${wait(d.seconds)}`).join();
		if (!c || !picture || says === board.says) return;
		board.says = says;
		c.fillStyle = '#04070c';
		c.fillRect(0, 0, WIDE, HIGH);
		if (!list.length) {
			c.fillStyle = '#e8eef4';
			c.font = `bold 34px ${FONT}`;
			c.textAlign = 'left';
			c.fillText('Betriebsschluss', 24, 60);
		}
		list.forEach(({ line, to, seconds }, i) => {
			const y = 10 + i * 54;
			badge(c, line, [14, y + 3, 72, 44]);
			c.fillStyle = '#e8eef4';
			c.textAlign = 'left';
			c.font = `bold 34px ${FONT}`;
			c.fillText(to, 98, y + 27, 420);
			c.textAlign = 'right';
			c.fillText(wait(seconds), WIDE - 16, y + 27);
		});
		picture.needsUpdate = true;
	}

	dispose(): void {
		for (const it of this.owned) it.dispose();
		for (const { picture } of this.boards) picture?.dispose();
	}
}

const wait = (seconds: number): string =>
	seconds < 40 ? '0' : String(Math.max(Math.round(seconds / 60), 1));
