// The brush all goods are painted with: shapes that look round, and chances that fall the same way
// in every visit.
export type Pen = CanvasRenderingContext2D;
export type Hue = readonly [h: number, s: number, l: number];

/** A row of chances 0..1 that is the same for the same start. */
export function chances(seed: number): () => number {
	let state = Math.imul(seed + 1, 2654435761) >>> 0;
	return () => {
		state = (Math.imul(state ^ (state >>> 15), 2246822519) + 0x9e3779b9) >>> 0;
		let v = Math.imul(state ^ (state >>> 13), 3266489917);
		v ^= v >>> 16;
		return (v >>> 0) / 4294967296;
	};
}

export const tone = ([h, s, l]: Hue, lighter = 0) =>
	`hsl(${h} ${s}% ${Math.min(Math.max(l + lighter, 0), 100)}%)`;
export const one = <T>(list: readonly T[], share: number): T =>
	list[Math.min(Math.floor(share * list.length), list.length - 1)]!;

/** Lit from the front left: darker towards both sides, as anything round is. */
export function round(pen: Pen, x0: number, x1: number, hue: Hue, deep = 22): void {
	const g = pen.createLinearGradient(x0, 0, x1, 0);
	g.addColorStop(0, tone(hue, -deep * 0.7));
	g.addColorStop(0.36, tone(hue, deep * 0.35));
	g.addColorStop(0.6, tone(hue));
	g.addColorStop(1, tone(hue, -deep));
	pen.fillStyle = g;
}

/** A closed shape through points, straight or with soft corners. */
export function shape(pen: Pen, points: readonly (readonly [number, number])[], soft = false) {
	pen.beginPath();
	const n = points.length;
	if (!soft) points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
	else
		for (let i = 0; i <= n; i++) {
			const [ax, ay] = points[i % n]!;
			const [bx, by] = points[(i + 1) % n]!;
			const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
			if (i) pen.quadraticCurveTo(ax, ay, mx, my);
			else pen.moveTo(mx, my);
		}
	pen.closePath();
	pen.fill();
}

export function oval(pen: Pen, x: number, y: number, rx: number, ry: number, turn = 0): void {
	pen.beginPath();
	pen.ellipse(x, y, Math.max(rx, 0.1), Math.max(ry, 0.1), turn, 0, Math.PI * 2);
	pen.fill();
}

/** A drum, a bucket, a cake: a side and an oval lid. */
export function drum(
	pen: Pen,
	at: readonly [x: number, foot: number],
	size: readonly [halfTop: number, halfFoot: number, high: number],
	hue: Hue,
	lid: string
): void {
	const [x, y] = at;
	const [t, f, h] = size;
	round(pen, x - t, x + t, hue);
	shape(pen, [
		[x - t, y - h],
		[x + t, y - h],
		[x + f, y],
		[x - f, y]
	]);
	oval(pen, x, y, f, f * 0.16);
	pen.fillStyle = lid;
	oval(pen, x, y - h, t, t * 0.2);
}

/** A small card with a price or a name on it: lines that stand for words. */
export function card(pen: Pen, x: number, y: number, w: number, h: number, ink = '#333') {
	pen.fillStyle = '#efece2';
	pen.fillRect(x, y, w, h);
	pen.fillStyle = ink;
	for (let i = 0; i < 2; i++)
		pen.fillRect(x + w * 0.16, y + h * (0.25 + i * 0.32), w * 0.66, h * 0.13);
}
