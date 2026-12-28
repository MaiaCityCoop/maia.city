// Whoever lets a tram pass is not where the plan has them: the traffic keeps how far they are behind
// it (traffic/folk/wait.ts), and here they are drawn there. Their row of the table gets another
// start and another pace whenever they walk faster or slower, so nothing is sent while they do not.
import type { Person } from '../crowd';
import type { People } from '../table';
import type { Town } from '.';

/** What the traffic tells about the people of a town, party by party. */
export type Behind = {
	who: readonly (readonly Person[])[];
	/** Metres behind the plan, and the pace of now as a share of the planned one. */
	late: Float32Array;
	gait: Float32Array;
	/** The second for which this holds, and the seconds until the next one. */
	second(): number;
	step: number;
};

/** Slower than this share of their pace nobody walks: they come to a stand. */
const SLOW = 0.5;
/** Seconds it takes the legs to come together. */
const EASE = 0.35;
/** A pace that is none; at 0 the table would take them for somebody who has no round at all. */
const STILL = 1e-5;

/** One party that is drawn elsewhere than planned: its pace, metres behind, and how still it stands. */
type Drawn = { v: number; back: number; still: number };

export class Waiters {
	private readonly drawn = new Map<number, Drawn>();
	/** The rows of each party that is in the table. */
	private rows: number[][] = [];
	private of: Behind | undefined;

	constructor(
		private readonly people: People,
		private readonly town: Pick<Town, 'behind'>
	) {}

	/** The traffic may be built after the people, and there may be none. */
	private find(behind: Behind): void {
		const row = new Map(this.people.list.map((p, i) => [p, i]));
		this.of = behind;
		this.rows = behind.who.map((w) => w.flatMap((p) => row.get(p) ?? []));
	}

	update({ dt }: { dt: number }): void {
		const { behind } = this.town;
		if (!behind) return;
		if (behind !== this.of) this.find(behind);
		const { drawn, rows } = this;
		const { late, gait } = behind;
		// After a cut of a film everybody stands or walks at once.
		const most = dt > 0 && dt < 0.5 ? dt / EASE : 1;
		for (let i = 0; i < rows.length; i++)
			if ((late[i] !== 0 || gait[i] !== 1 || drawn.has(i)) && rows[i]!.length)
				this.party(behind, i, most);
		this.people.send();
	}

	private party(behind: Behind, i: number, most: number): void {
		const { drawn, people } = this;
		const pace = behind.who[i]![0]!.loop!.pace;
		const gait = behind.gait[i]!;
		const own = drawn.get(i) ?? { v: pace, back: 0, still: 0 };
		const to = Math.max(1 - gait / SLOW, 0);
		const still = own.still + Math.min(Math.max(to - own.still, -most), most);
		const v = Math.max(gait * pace, STILL);
		// The picture goes from the last known moment to this one while the traffic drives on to the
		// next, so nobody is ever put back when they stop.
		const back = behind.late[i]! - (pace - v) * (behind.step + behind.second());
		if (v === own.v && still === own.still && Math.abs(back - own.back) < 1e-3) return;
		for (const k of this.rows[i]!) people.pace(k, v, back, still);
		if (v === pace && back === 0 && still === 0) drawn.delete(i);
		else drawn.set(i, { v, back, still });
	}
}
