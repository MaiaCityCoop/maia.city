// The famous rooms one will walk into. Nothing of them can be shown alone yet.
import type { Family } from '../families';
import { NOTHING } from '../slot';

export const rooms: Family<{ cell: number }> = {
	name: 'rooms.hall',
	version: 1,
	about: {
		family: 'rooms',
		grown: 'part',
		from: 'outline, openings, vaults and pillars in metres (engine/rooms/shapes.ts), light worked out by the city’s own bake (bake/rooms/)',
		lacks:
			'the seven rooms are outlines without walls today (`build() {}`), and the contract still allows photographs: `pictures` in engine/rooms/contract.ts',
		waits:
			'engine/rooms needs (1) one of its seven rooms with a build() that builds, and (2) an export `roomAlone(room: Room, light: LightFile): Shown` beside Hall in hall.ts that calls build to its end, hands it its baked light and updates its uniforms, without the city’s door and heights'
	},
	says: 'In: metres between the points light is kept for. Out: one room with its light. Waiting for the first room that is built.',
	own: {},
	limits: { cell: [0.25, 4] },
	most: { calls: 120, triangles: 1_500_000, mb: 120 },
	cost: () => NOTHING
};
