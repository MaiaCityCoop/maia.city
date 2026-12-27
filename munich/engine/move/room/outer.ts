// The windows as the street sees them. The painted panes of a tram or a bus close by give way to the
// room behind them (traffic/look/faces.ts), so here is the glass that still mirrors the houses.
import type { P3 } from '../../under/form';
import { SILL, spans, TOP } from './shell';
import { type Plan, S } from './stuff';

export function outer(p: Plan): void {
	const { glass, body, up, pane, cabin } = p;
	const [y0, y1] = [up + SILL, up + TOP];
	// Where the side is still straight, before it rounds into a face.
	const straight = cabin.length / 2 - (p.bus ? 0.35 : 1.35);
	const [from, to] = [Math.min(p.back, -straight), Math.max(p.front, straight)];
	for (const side of [1, -1] as const) {
		// The painted glass went on up to the roof and down to the paint: a band keeps that shut.
		const at = (y: number, z: number): P3 => [side * (pane - 0.004), y, z];
		const band = (low: number, high: number, a: number, b: number) =>
			body.quad(at(low, a), at(low, b), at(high, b), at(high, a));
		body.of(S.outerDark);
		band(y1 - 0.02, p.bus ? 2.56 : 2.52, from, to);
		for (const [a, b] of spans(p, side)) {
			band(p.bus ? 1.07 : 0.97, y0 + 0.012, a, b);
			// One dark band from door to door, as such cars have it: the posts are behind the glass.
			for (const z of [a, ...p.posts.filter((q) => q > a + 0.3 && q < b - 0.3), b])
				band(y0, y1, Math.max(z - 0.048, a), Math.min(z + 0.048, b));
			glass
				.of(S.window)
				.quad(
					[side * pane, y0, a],
					[side * pane, y0, b],
					[side * pane, y1, b],
					[side * pane, y1, a]
				);
		}
	}
}
