// The buildings everyone knows, each alone on level ground.
import { Clay } from '../../engine/landmarks/kit/clay';
import { MODELS } from '../../engine/landmarks/models';
import type { Family } from '../families';
import { ask } from './alone';
import { LIMITS, type Monument, stood, wrong } from './monuments';

export const landmarks: Family<Monument> = {
	name: 'landmarks.model',
	version: 1,
	about: {
		family: 'landmarks',
		grown: 'all',
		from: 'walls, vaults, tracery, domes and statues moulded in metres by one function each (engine/landmarks/models/), skins drawn by the shader (kit/skins.ts)',
		lacks:
			'their measures stand inside those functions, so a slider reaches only detail, floodlight and flowers; a landmark is what it is, and every seed gives the same',
		alike: true
	},
	says: 'In: how fine, floodlight, flowers. Out: one body in one material. In the city both models stand in one place and only one is drawn.',
	own: Object.fromEntries(MODELS.map(({ name }) => [name, { fine: 1, flood: 1, bloom: 1 }])),
	limits: LIMITS,
	wrong,
	most: { calls: 1, triangles: 90_000, mb: 25 },
	cost: (row, key) => ask(landmarks.show!(row, 1, key)),
	show(row, _seed, key) {
		const model = MODELS.find(({ name }) => name === key)!;
		const clay = new Clay(row.fine as 0 | 1);
		model.make(clay, () => 0);
		const [x, z] = model.at;
		return stood(clay.geometry().translate(-x, 0, -z), row);
	}
};
