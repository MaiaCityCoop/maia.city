// The scoreboard over the west curve: a cabin clad in corrugated sheet on two posts, plates with
// numbers hung in its openings, a clock in its middle, and beside it the minute of the game.
import {
	CanvasTexture,
	DataTexture,
	Mesh,
	type MeshStandardMaterial,
	PlaneGeometry,
	type Texture
} from 'three';
import type { Score } from '../hooks';
import { at } from '../plan/edge';
import { crest, standOf } from '../plan/places';
import { deepAt } from '../plan/rows';
import { BOARD, TEAMS } from '../plan/things';
import type { Form, V3 } from './form';
import { crate, front } from './front';

const west = standOf('west');
const spot = at(west.edge, BOARD.s, deepAt(west, BOARD.s) + 0.9);
/** Where the face hangs: its middle, and the way it looks. */
export const BOARD_AT = {
	x: spot.x,
	y: crest(west, BOARD.s).y + BOARD.over + BOARD.high / 2,
	z: spot.z,
	face: spot.face
} as const;

export function cabin(f: Form): void {
	const { x, y, z, face } = BOARD_AT;
	const p = front(x, z, face);
	const [w, h, t] = [BOARD.wide / 2, BOARD.high / 2, BOARD.thick];
	f.of('sheet', 0xb9c2c6, 0.6, 0.8);
	const q = (a: number, b: number, o: number): V3 => p(a, y + b, o);
	f.quad(q(w, -h, -t), q(-w, -h, -t), q(-w, h, -t), q(w, h, -t));
	f.of('steel', 0x3f76a8, 0.5, 0.7);
	crate(f, p, [-w - 0.08, w + 0.08], [y + h, y + h + 0.12], [-t - 0.1, 0.25], '');
	crate(f, p, [-w - 0.08, w + 0.08], [y - h - 0.12, y - h], [-t - 0.05, 0.12], '');
	for (const side of [-1, 1]) {
		crate(f, p, [side * w - 0.06, side * w + 0.06], [y - h, y + h], [-t, 0.08], '');
		crate(f, p, [side * w * 0.7 - 0.09, side * w * 0.7 + 0.09], [0, y - h], [-t - 0.02, -t + 0.16]);
		f.bar(
			p(side * w * 0.7, y - h - 0.1, -t),
			p(side * w * 0.7, y - h - 2.6, -t - 1.5),
			[1, 0, 0],
			0.08,
			0.08
		);
	}
	// A plank to stand on for whoever hangs the numbers.
	f.of('wood', 0x7d6a52, 0.85);
	crate(f, p, [-w, w], [y - h - 0.32, y - h - 0.27], [-t - 0.95, -t], '');
}

const [W, H] = [1024, 488];

/**
 * What the clock in its middle shows: the hour somebody set, and the seconds that have gone by since,
 * counted as the match counts them (match/clock.ts), so that hands and minute go together.
 */
export const wallClock = (hour: number, time: number): number =>
	hour + (((time % 3600) + 3600) % 3600) / 3600;

export class Board {
	readonly mesh: Mesh;
	private readonly pen?: CanvasRenderingContext2D;
	private readonly texture: Texture;
	private shown = '';

	constructor(private readonly material: MeshStandardMaterial) {
		if (typeof document === 'undefined') this.texture = new DataTexture(new Uint8Array(4), 1, 1);
		else {
			const canvas = document.createElement('canvas');
			[canvas.width, canvas.height] = [W, H];
			this.pen = canvas.getContext('2d')!;
			this.texture = new CanvasTexture(canvas);
			this.texture.anisotropy = 8;
		}
		this.texture.colorSpace = 'srgb';
		material.map = material.emissiveMap = this.texture;
		material.emissive.setRGB(1, 1, 1);
		this.mesh = new Mesh(new PlaneGeometry(BOARD.wide, BOARD.high), material);
		const { x, y, z, face } = BOARD_AT;
		this.mesh.position.set(x, y, z);
		// A plane looks along +z, a heading of 0 along -z.
		this.mesh.rotation.y = Math.PI - face;
		this.mesh.updateMatrix();
		this.mesh.matrixAutoUpdate = false;
		this.mesh.name = 'scoreboard';
	}

	/** Paints the board anew when something on it has changed. */
	show(score: Score, hour: number, night: number): void {
		this.material.emissiveIntensity = 0.75 * night;
		const minute = Math.floor((hour * 60) % 60);
		const text = `${score.home}:${score.guest} ${score.minute === null ? '' : Math.floor(score.minute)} ${Math.floor(hour)}:${minute}`;
		if (text === this.shown || !this.pen) return;
		this.shown = text;
		paint(this.pen, score, hour);
		this.texture.needsUpdate = true;
	}

	dispose(): void {
		this.mesh.geometry.dispose();
		this.texture.dispose();
		this.material.dispose();
	}
}

const FONT = 'Arial, "Liberation Sans", Helvetica, sans-serif';

function paint(pen: CanvasRenderingContext2D, score: Score, hour: number): void {
	pen.fillStyle = '#d3d8d8';
	pen.fillRect(0, 0, W, H);
	pen.fillStyle = '#bcc3c5';
	for (let x = 0; x < W; x += 32) pen.fillRect(x, 0, 11, H);
	const word = (text: string, x: number, y: number, size: number, ink: string, room = 330) => {
		pen.font = `800 ${size}px ${FONT}`;
		pen.textAlign = 'center';
		pen.textBaseline = 'middle';
		pen.fillStyle = ink;
		pen.fillText(text, x, y, room);
	};
	word(TEAMS.home, 190, 74, 92, '#14406b');
	word(TEAMS.guest, W - 190, 74, 92, '#8f1518');
	const plate = (x: number, y: number, w: number, h: number, text: string, size: number) => {
		pen.fillStyle = '#0e1113';
		pen.fillRect(x - w / 2 - 7, y - h / 2 - 7, w + 14, h + 14);
		pen.fillStyle = '#f2f1ea';
		pen.fillRect(x - w / 2, y - h / 2, w, h);
		word(text, x, y + size * 0.05, size, '#15181a', w - 10);
	};
	plate(190, 268, 184, 246, String(score.home), 250);
	plate(W - 190, 268, 184, 246, String(score.guest), 250);
	dial(pen, W / 2, 212, 138, hour);
	const { minute } = score;
	const text = score.text ?? (minute === null ? '' : `${Math.floor(minute)}. MIN`);
	plate(W / 2, 424, 268, 78, text, 62);
}

function dial(pen: CanvasRenderingContext2D, x: number, y: number, r: number, hour: number): void {
	pen.save();
	pen.translate(x, y);
	const disc = (q: number, ink: string) => {
		pen.fillStyle = ink;
		pen.beginPath();
		pen.arc(0, 0, q, 0, Math.PI * 2);
		pen.fill();
	};
	disc(r + 8, '#22272b');
	disc(r, '#f5f4ee');
	const hand = (turn: number, from: number, to: number, wide: number) => {
		pen.save();
		pen.rotate(turn * Math.PI * 2);
		pen.fillStyle = '#16181a';
		pen.fillRect(-wide / 2, -to, wide, to - from);
		pen.restore();
	};
	for (let i = 0; i < 60; i++) hand(i / 60, r * (i % 5 ? 0.91 : 0.78), r * 0.97, i % 5 ? 3 : 10);
	hand(hour / 12, -16, r * 0.58, 15);
	hand((hour * 60) / 60, -20, r * 0.86, 10);
	disc(9, '#16181a');
	pen.restore();
}
