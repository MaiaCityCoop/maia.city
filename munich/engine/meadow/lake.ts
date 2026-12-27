// What the map knows about the green of the Kleinhesseloher See beyond bank and ways: the sown
// strip of wild flowers, bare earth in front of benches, at old trunks and where people queue for
// a boat, no grass in the beer garden and in houses, and lawns the geese keep short. It goes over
// the shore's own answer (lake/shore/green.ts):
//
//   buildMeadow({ green: withMap(greenOf(plan), plan), height })
import { BENCHES, BUILDINGS, GARDEN, HIRE, MEADOWS, TREES } from '../lake/place';
import type { Here, Plan } from '../lake/shore/plan';
import { type GreenAt, REACH } from './contract';
import { byTrunk, off, ringOf, smooth, Spots } from './spots';

/** Feet in front of a bench. */
const byBench = (d: number) => 0.85 * smooth(1.5, 0.3, d);

export function withMap(green: GreenAt, plan: Pick<Plan, 'at'>): GreenAt {
	const here: Here = { bank: 0, way: 0, crowns: 0, hard: 0 };
	const sown = MEADOWS.filter((m) => m.name === 'Wildblumenfläche').map((m) => ringOf(m.rings[0]!));
	const closed = [ringOf(GARDEN), ...BUILDINGS.map((b) => ringOf(b.ring))];
	const benches = new Spots(
		// Feet are in front of a bench, not under it.
		BENCHES.map((b) => [b.x + Math.sin(b.turn) * 0.7, b.z - Math.cos(b.turn) * 0.7, 0] as const),
		2
	);
	const trunks = new Spots(
		TREES.filter((t) => t.kind !== 'bush').map((t) => [t.x, t.z, t.tall * 0.013 + 0.1] as const),
		3
	);
	return (x, z, out) => {
		green(x, z, out);
		if (out.edge < -1) return out;
		for (const ring of closed) out.edge = Math.min(out.edge, off(ring, x, z, REACH) - 0.15);
		if (out.edge < -REACH) return out;
		let strip = 0;
		for (const ring of sown) strip = Math.max(strip, smooth(0.3, -0.3, off(ring, x, z, 1)));
		out.wear = Math.max(
			out.wear,
			benches.most(x, z, byBench),
			trunks.most(x, z, byTrunk),
			// Everybody stands in line in front of the hire's house.
			0.75 * smooth(13, 6, Math.hypot(x - HIRE.house[0], z - HIRE.house[1]))
		);
		// Flowers are sown on the mapped strip and nowhere else.
		out.flowers = strip * (1 - smooth(0.3, 0.6, out.wear));
		// By the water geese graze and people lie: the grass there is as short as a carpet.
		const { bank } = plan.at(x, z, here);
		out.meadow *= (1 - 0.85 * smooth(26, 9, bank)) * (1 - out.flowers);
		return out;
	};
}
