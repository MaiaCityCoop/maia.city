// The city may raise its bridges before the river's file is open. How deep a pier goes and how high
// an arch may spring is known only then, so whoever asked the water too early is made once more.
import { still, waterAt } from '../water/surface';

/** Under the outer Ludwigsbrücke, where there has been water for seven hundred years. */
const RIVER = [845, 636] as const;
const answer = still();
const wet = () => waterAt(RIVER[0], RIVER[1], 0, answer) !== null;

/** Call what this returns every frame: it runs `make` the first time the river answers. */
export function whenWet(make: () => void): () => void {
	let done = wet();
	return () => {
		if (done || !wet()) return;
		done = true;
		make();
	};
}
