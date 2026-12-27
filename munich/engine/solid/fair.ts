// The bodies of the Theresienwiese that no ride and no tent answers for: the hall and the block under
// the Bavaria all year, and in autumn the booths between the tents, the tables and fences before
// them, the masts of the lanes and the gate.
import type { Ground } from '../part';
import { type Body, box, post } from '../body';
import { footOf } from '../wiesn/hill/hall';
import { boles } from '../wiesn/hill/yew';
import { gardens } from '../wiesn/layout';
import { BAVARIA, BOOTHS, GATE, HALL, MASTS, toCity, TURN, YEWS } from '../wiesn/site';
import { deepOf, HIGH } from '../wiesn/stalls/booth';

const FAIR = ['autumn'] as const;
/** What stands with its front along a lane is told by where that front looks. */
const along = (turn: number) => turn + TURN + Math.PI / 2;
/** Half a table with its two benches, and half a piece of the low fence (wiesn/stalls/street.ts). */
const TABLE = [1.1, 0.74, 0.77] as const;
const FENCE = [1, 0.12, 1.12] as const;

export function fair({ height }: Ground): Body[] {
	const at = (a: number, b: number): [number, number, number] => {
		const [x, z] = toCity(a, b);
		return [x, height(x, z), z];
	};
	const booths = BOOTHS.map((s): Body => {
		const deep = deepOf(s.kind);
		// The middle of its front lies on the lane, and the rest behind it.
		const [a, b] = [s.a - (Math.cos(s.turn) * deep) / 2, s.b - (Math.sin(s.turn) * deep) / 2];
		return box('booth', at(a, b), [s.long / 2, deep / 2 + 0.1, HIGH], along(s.turn));
	});
	const { tables, fences } = gardens();
	const masts = MASTS.map(([a, b]) => post('mast', ...at(a, b), 0.16, 8));
	const gate = [-1, 1].map((side) =>
		box('gate', at((side * GATE.wide) / 2, GATE.b), [1.25, 0.95, 7.2], TURN)
	);
	const court = at(HALL.a + 4, 0)[1];
	const hall = footOf().map(([a, b]) => toCity(a, b));
	return [
		{ what: 'hall', rings: [hall], low: court - 3, high: court + HALL.top },
		...YEWS.filter((y) => y[2] > 5).map(([a, b, , wide]) =>
			post('trunk', ...at(a, b), boles(wide), 4)
		),
		// The lowest of its three steps is climbed, the block above them is not.
		box('statue', at(BAVARIA.a, BAVARIA.b), [4.3, 3.65, BAVARIA.foot], TURN + Math.PI / 2),
		...[
			...booths,
			...tables.map((t) => box('table', at(t.a, t.b), TABLE, along(t.turn))),
			...fences.map((f) => box('fence', at(f.a, f.b), FENCE, along(f.turn))),
			...masts,
			...gate
		].map((body) => ({ ...body, seasons: FAIR }))
	];
}
