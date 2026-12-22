// The canvas math the flow view needs, kept from Svelte Flow's ideas (@xyflow/system, MIT)
// and nothing more: one viewport transform shared by the node layer and the edge layer, a bezier
// between two handles, fit view, zoom around a point, and the part of the graph the screen shows
// (the minimap's rectangle). Pure functions, tested by gates/flow-canvas.test.ts.

/** The viewport: the graph is drawn at translate(x, y) scale(zoom). */
export type View = { x: number; y: number; zoom: number };
export type Rect = { x: number; y: number; w: number; h: number };

export const ZOOM = { min: 0.2, max: 2 } as const;

const clampZoom = (z: number) => Math.min(ZOOM.max, Math.max(ZOOM.min, z));
const round = (n: number) => Math.round(n * 100) / 100;

/**
 * How far a control point pulls out of its handle (Svelte Flow's calculateControlOffset): half the
 * distance going forward; going backward, a loop that grows with the square root of the distance.
 */
const pull = (d: number) => (d >= 0 ? 0.5 * d : 0.25 * 25 * Math.sqrt(-d));

/**
 * A cubic bezier from a source handle (right side) to a target handle (left side), and its
 * midpoint (t = 0.5), where the label sits.
 */
export function bezier(sx: number, sy: number, tx: number, ty: number) {
	const c = pull(tx - sx);
	const [c1x, c2x] = [sx + c, tx - c];
	const mid: [number, number] = [
		round(0.125 * sx + 0.375 * c1x + 0.375 * c2x + 0.125 * tx),
		round(0.5 * sy + 0.5 * ty)
	];
	const p = (x: number, y: number) => `${round(x)},${round(y)}`;
	return { path: `M${p(sx, sy)} C${p(c1x, sy)} ${p(c2x, ty)} ${p(tx, ty)}`, mid };
}

/** The view that fits a rectangle of the graph into a screen of width by height, with padding. */
export function fitView(b: Rect, width: number, height: number, padding = 24): View {
	const zoom = clampZoom(
		Math.min((width - 2 * padding) / Math.max(b.w, 1), (height - 2 * padding) / Math.max(b.h, 1))
	);
	return {
		x: round((width - b.w * zoom) / 2 - b.x * zoom),
		y: round((height - b.h * zoom) / 2 - b.y * zoom),
		zoom
	};
}

/** Zoom by factor around a screen point (px, py): the graph point under it stays under it. */
export function zoomAt(v: View, px: number, py: number, factor: number): View {
	const zoom = clampZoom(v.zoom * factor);
	const k = zoom / v.zoom;
	return { x: px - (px - v.x) * k, y: py - (py - v.y) * k, zoom };
}

/** The rectangle of the graph a screen of width by height shows. */
export function visible(v: View, width: number, height: number): Rect {
	return { x: -v.x / v.zoom, y: -v.y / v.zoom, w: width / v.zoom, h: height / v.zoom };
}

/**
 * A story's loop back, from under its source to under its target: a curve that dips below
 * both, its label at the lowest point.
 */
export function loop(sx: number, sy: number, tx: number, ty: number, dip = 28) {
	const p = (x: number, y: number) => `${round(x)},${round(y)}`;
	const low = Math.max(sy, ty) + dip;
	const mid: [number, number] = [round((sx + tx) / 2), round((0.25 * (sy + ty)) / 2 + 0.75 * low)];
	return { path: `M${p(sx, sy)} C${p(sx, low)} ${p(tx, low)} ${p(tx, ty)}`, mid };
}
