// Draws one picture of the dot engine on a canvas: only filled dots, in the brand's tokens.
import { H, W, type Dot, type Frame, type Ink, type Person } from './engine';

const INKS: readonly Ink[] = ['ink', 'ink-lift', 'sun', 'leaf', 'coral', 'pale', 'paper'];
export type Palette = Record<Ink, string>;

/** The colours as brand.css has them now. */
export function palette(el: Element): Palette {
	const css = getComputedStyle(el);
	return Object.fromEntries(INKS.map((i) => [i, css.getPropertyValue(`--${i}`)])) as Palette;
}

function dot(ctx: CanvasRenderingContext2D, colors: Palette, d: Dot) {
	if (d.r <= 0) return;
	ctx.globalAlpha = d.alpha ?? 1;
	ctx.fillStyle = colors[d.ink];
	ctx.beginPath();
	ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
	ctx.fill();
	ctx.globalAlpha = 1;
}

/** A person from above: two small hands that swing with its steps, and the head over them. */
function human(ctx: CanvasRenderingContext2D, colors: Palette, p: Person) {
	const [ux, uy] = [Math.cos(p.face), Math.sin(p.face)];
	const out = p.r * (p.holds ? 0.6 : 1.12) * (1 - p.tuck);
	const pace = Math.min(1, Math.hypot(p.vx, p.vy) / 90);
	const swing = p.holds ? 0 : Math.sin(p.stride / 13) * p.r * 0.75 * pace * (1 - p.tuck);
	const reach = (p.holds ? p.r * 1.05 : p.r * 0.25) * (1 - p.tuck);
	for (const side of [-1, 1]) {
		const ahead = reach + side * swing;
		const x = p.x + ux * ahead - uy * side * out;
		const y = p.y + uy * ahead + ux * side * out;
		dot(ctx, colors, { x, y, r: p.r * 0.36, ink: p.ink });
	}
	if (p.holds) {
		const d = p.r * 1.45;
		dot(ctx, colors, { x: p.x + ux * d, y: p.y + uy * d, r: p.r * 0.55, ink: p.holds });
	}
	dot(ctx, colors, { x: p.x, y: p.y, r: p.r * 0.86 + p.r * 0.14 * p.tuck, ink: p.ink });
}

/** The picture on a canvas of w by h device pixels, filled edge to edge around its centre. */
export function draw(
	ctx: CanvasRenderingContext2D,
	frame: Frame,
	colors: Palette,
	[w, h]: [number, number]
) {
	const scale = Math.max(w / W, h / H);
	ctx.setTransform(1, 0, 0, 1, 0, 0);
	ctx.clearRect(0, 0, w, h);
	ctx.setTransform(scale, 0, 0, scale, (w - W * scale) / 2, (h - H * scale) / 2);
	for (const d of frame.under) dot(ctx, colors, d);
	for (const p of frame.people) human(ctx, colors, p);
	for (const d of frame.over) dot(ctx, colors, d);
}
