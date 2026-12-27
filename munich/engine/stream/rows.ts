// Gives out rows of a picture that many things share, and takes them back. Rows that lie side by
// side and are free again are one stretch, so a long walk does not leave the picture in splinters.

export class Rows {
	/** Free stretches from the top down: first row and how many. */
	private free: { first: number; many: number }[];
	/** Rows given out right now. */
	used = 0;

	constructor(readonly all: number) {
		this.free = [{ first: 0, many: all }];
	}

	/** The first of so many rows; an error if there is no stretch that long. */
	take(many: number): number {
		// The shortest stretch that is long enough keeps the long ones whole.
		const fits = this.free.filter((it) => it.many >= many).sort((a, b) => a.many - b.many);
		const [best] = fits;
		if (!best) throw new Error(`no ${many} rows left of ${this.all}, ${this.used} are used`);
		const { first } = best;
		best.first += many;
		best.many -= many;
		if (!best.many) this.free.splice(this.free.indexOf(best), 1);
		this.used += many;
		return first;
	}

	give(first: number, many: number): void {
		if (!many) return;
		this.used -= many;
		this.free.push({ first, many });
		this.free.sort((a, b) => a.first - b.first);
		this.free = this.free.reduce<typeof this.free>((out, it) => {
			const last = out.at(-1);
			if (last && last.first + last.many === it.first) last.many += it.many;
			else out.push(it);
			return out;
		}, []);
	}
}
