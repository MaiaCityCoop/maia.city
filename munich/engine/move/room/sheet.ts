// Everything written in the room, on one picture: the screen with the next stops, the line with all
// its stops over the doors, the notices. Drawn by code, and drawn again when the ride moves on.
import {
	CanvasTexture,
	DataTexture,
	LinearMipmapLinearFilter,
	SRGBColorSpace,
	type Texture
} from 'three';
import type { Trip } from '../ride';

const [WIDE, HIGH] = [1024, 512];
const FONT = '"Helvetica Neue", Helvetica, Arial, "Liberation Sans", sans-serif';
/** Stops the screen names besides the next one. */
const MORE = 4;
/** The colour of the line's sign: trams red, buses blue, as on the signs at the stops. */
const TINT = { tram: '#c4122f', bus: '#00586a' } as const;
type Kind = keyof typeof TINT;

export type Told = Pick<Trip, 'line' | 'to' | 'stop' | 'doors'> &
	Partial<Pick<Trip, 'halts' | 'leg'>>;

export class Sheet {
	readonly texture: Texture;
	private readonly g: CanvasRenderingContext2D | null = null;
	private route = '';
	private shown = '';

	constructor() {
		if (typeof document === 'undefined') {
			this.texture = new DataTexture(new Uint8Array(4), 1, 1);
			return;
		}
		const canvas = document.createElement('canvas');
		[canvas.width, canvas.height] = [WIDE, HIGH];
		this.g = canvas.getContext('2d')!;
		this.g.fillStyle = '#101214';
		this.g.fillRect(0, 0, WIDE, HIGH);
		notices(this.g);
		const texture = new CanvasTexture(canvas);
		texture.colorSpace = SRGBColorSpace;
		texture.minFilter = LinearMipmapLinearFilter;
		texture.anisotropy = 8;
		this.texture = texture;
	}

	/** Writes what a ride tells; nothing happens as long as it tells the same. */
	write(kind: Kind, t: Told): void {
		const { g } = this;
		if (!g) return;
		const route = `${kind} ${t.line} ${t.to}`;
		const shown = `${route} ${t.stop} ${t.leg} ${t.doors > 0.05}`;
		if (shown === this.shown) return;
		this.shown = shown;
		if (route !== this.route) {
			this.route = route;
			plan(g, kind, t);
		}
		screen(g, kind, t);
		this.texture.needsUpdate = true;
	}

	dispose(): void {
		this.texture.dispose();
	}
}

function sign(
	g: CanvasRenderingContext2D,
	kind: Kind,
	line: string,
	x: number,
	y: number,
	h: number
): number {
	const w = h * 1.5;
	g.fillStyle = TINT[kind];
	g.fillRect(x, y, w, h);
	g.fillStyle = '#ffffff';
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	g.font = `bold ${h * 0.76}px ${FONT}`;
	g.fillText(line, x + w / 2, y + h * 0.54, w - 8);
	return w;
}

/** The screen: where it goes, the next stop large, those after it on a line of dots. */
function screen(g: CanvasRenderingContext2D, kind: Kind, t: Told): void {
	const high = Math.round(HIGH * 0.62);
	g.fillStyle = '#0d1a33';
	g.fillRect(0, 0, WIDE, high);
	g.fillStyle = '#e9edf2';
	g.fillRect(0, 0, WIDE, 62);
	const w = sign(g, kind, t.line, 14, 9, 44);
	g.fillStyle = '#10141a';
	g.textAlign = 'left';
	g.font = `bold 36px ${FONT}`;
	g.fillText(t.to, 34 + w, 33, 620);
	g.textAlign = 'right';
	g.font = `28px ${FONT}`;
	g.fillStyle = '#3d4652';
	g.fillText(t.doors > 0.05 ? 'Halt' : 'Nächster Halt', WIDE - 18, 33, 260);
	const at = t.leg ?? 0;
	const names = (t.halts ?? []).slice(at, at + 1 + MORE).map((h) => h.name);
	if (!names.length && t.stop) names.push(t.stop);
	const step = 46;
	const [x, y0] = [48, high - 42];
	g.fillStyle = '#7f93b4';
	if (names.length > 1)
		g.fillRect(x - 3, y0 - (names.length - 1) * step - 10, 6, (names.length - 1) * step + 10);
	names.forEach((name, i) => {
		// The next one stands lowest and largest, as one reads on such screens from below.
		const y = y0 - i * step - (i ? 10 : 0);
		g.fillStyle = i ? '#0d1a33' : '#ffc93c';
		g.strokeStyle = i ? '#c9d4e6' : '#ffc93c';
		g.lineWidth = 4;
		g.beginPath();
		g.arc(x, y, i ? 8 : 12, 0, Math.PI * 2);
		g.fill();
		g.stroke();
		g.textAlign = 'left';
		g.fillStyle = i ? '#dfe7f3' : '#ffc93c';
		g.font = `${i ? '' : 'bold '}${i ? 32 : 46}px ${FONT}`;
		g.fillText(name, x + 36, y + 2, WIDE - 130);
	});
}

/** The strip over the door: the line from end to end, a tick and a slanted name for every stop. */
function plan(g: CanvasRenderingContext2D, kind: Kind, t: Told): void {
	const [top, high] = [Math.round(HIGH * 0.64), Math.round(HIGH * 0.26)];
	g.fillStyle = '#f4f4f0';
	g.fillRect(0, top, WIDE, high);
	const w = sign(g, kind, t.line, 12, top + high - 44, 32);
	const names = (t.halts ?? []).map((h) => h.name);
	const [from, to, y] = [36 + w, WIDE - 92, top + high - 28];
	g.fillStyle = TINT[kind];
	g.fillRect(from, y - 4, to - from, 8);
	const gap = (to - from) / Math.max(names.length - 1, 1);
	g.font = `${Math.min(15, gap * 0.62)}px ${FONT}`;
	names.forEach((name, i) => {
		const x = from + gap * i;
		g.fillStyle = '#ffffff';
		g.strokeStyle = '#15181c';
		g.lineWidth = 2.5;
		g.beginPath();
		g.arc(x, y, 5, 0, Math.PI * 2);
		g.fill();
		g.stroke();
		g.fillStyle = '#15181c';
		g.textAlign = 'left';
		g.save();
		g.translate(x, y - 12);
		g.rotate(-Math.PI / 4);
		g.fillText(name, 0, 0, 122);
		g.restore();
	});
}

/** Small stickers: please hold on, press here, and what a ticket costs in a city nobody runs. */
function notices(g: CanvasRenderingContext2D): void {
	const top = HIGH * 0.91;
	const cell = (x0: number, x1: number, fill: string) => {
		g.fillStyle = fill;
		g.fillRect(x0 * WIDE, top, (x1 - x0) * WIDE, HIGH - top);
		return [((x0 + x1) / 2) * WIDE, top + (HIGH - top) / 2] as const;
	};
	g.textAlign = 'center';
	g.textBaseline = 'middle';
	const [x, y] = cell(0, 0.12, '#1553a0');
	g.fillStyle = '#ffffff';
	g.font = `bold 15px ${FONT}`;
	g.fillText('Bitte festhalten', x, y + 1, 112);
	const [u, v] = cell(0.13, 0.25, '#c4150f');
	g.fillStyle = '#ffffff';
	g.fillText('Nothammer', u, v + 1, 112);
	const [p, q] = cell(0.26, 0.5, '#0f5f8c');
	g.fillStyle = '#ffffff';
	g.fillText('Fahrkarten · Tickets', p, q - 8, 230);
	g.fillStyle = '#ffd34d';
	g.fillText('Bitte berühren', p, q + 11, 230);
}
