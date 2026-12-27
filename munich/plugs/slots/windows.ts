// The window every house shares: a hole with its reveal, wood, cloth and a room behind the panes.
// It is drawn by the shader (engine/facades/glsl/window.ts), so its measures are dials in a text.
import { WINDOW } from '../../engine/facades/glsl/window';
import type { Family } from '../families';
import { ask } from './alone';
import { readDials, swapped, turnDials } from './dials';
import { faces, home, plotOf } from './house';

const DIALS = {
	/** Metres: half the middle post, half the transom, and the frame around both. */
	post: 'style < 1.5 ? band(abs(q.x), -1.0, ',
	beam: 'band(abs(q.y - h.y * 0.36), -1.0, ',
	frame: 'max(1.0 - hole(q, h - ',
	/** Share of the old windows without thin bars. */
	plain: 'if (style < 0.5 && d.y > ',
	/** How much of the room a net hides, and folds of the cloth in radians a metre. */
	nets: 'if (d.x < 0.66) return ',
	folds: 'sin(q.x * ',
	/** Share of rooms with light in the evening, at home and at work. */
	homes: 'float home = ',
	desks: 'float desk = ',
	/** How fast a room gets dark behind the pane, per metre. */
	gloom: 'exp(-z * '
} as const;
type Window = Record<keyof typeof DIALS, number>;

export const windows: Family<Window> = {
	name: 'facades.window',
	version: 1,
	about: {
		family: 'windows',
		grown: 'all',
		from: 'post, transom, frame, thin bars, nets, folds, lit rooms and their gloom (engine/facades/glsl/window.ts); size, sill and depth stand with the houses',
		lacks:
			'the numbers are written into the GLSL text, so the library turns them there; as uniforms a slider would act without a new program'
	},
	says: 'In: metres and shares. Out: the opening, the wood and the room behind every pane of the city. Shown on a plain house; its rooms are lit after dark.',
	own: { casement: readDials(WINDOW, DIALS) },
	limits: {
		post: [0, 0.2],
		beam: [0, 0.2],
		frame: [0.01, 0.2],
		plain: [0, 1],
		nets: [0, 1],
		folds: [0, 200],
		homes: [0, 1],
		desks: [0, 1],
		gloom: [0, 3]
	},
	most: { calls: 2, triangles: 12_000, mb: 3 },
	cost: (row, key) => ask(windows.show!(row, 1, key)),
	show(row, seed) {
		const skin = faces(swapped(WINDOW, turnDials(WINDOW, DIALS, row)));
		return home({ ...plotOf('plain', seed), shops: false, storeys: 2 }, seed, skin, row);
	}
};
