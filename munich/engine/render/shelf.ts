// One table on the graphics card for all models that people are put together from. The city, the
// river, the fair and its tents dress their people from the same bodies and clothes; when each had
// a table of its own, the same eighteen megabytes lay on the card four times.
import { DataTexture } from 'three';

type Numbers = Float32Array<ArrayBuffer>;
type Lay = (data: Numbers, width: number, rows: number) => DataTexture;
/** A model folded up: smaller, and it knows another one that has the same numbers. */
interface Folds {
	readonly length: number;
	readonly mark: number;
	lay(out: Float32Array, at: number): void;
	same(other: this): boolean;
}
type Model<F extends Folds> = Float32Array | F;

export class Shelf<F extends Folds = Folds> {
	private readonly places = new Map<Model<F>, number>();
	/** What is folded, by its mark. */
	private readonly marks = new Map<number, F[]>();
	private length = 0;
	private laid = 0;
	private users = 0;
	private sheet?: DataTexture;
	private readonly later: (() => () => void)[] = [];

	/** `width` in texels of four numbers; `lay` makes the texture. */
	constructor(
		private readonly width: number,
		private readonly lay: Lay
	) {}

	/** Where a model's numbers begin. One that lies here already is not laid down again, and neither
	 * is another with the same numbers: a part that is built anew makes its models anew, and each
	 * time the table would have grown by all of them. */
	put(model: Model<F>): number {
		const known = this.places.get(model) ?? this.twin(model);
		if (known !== undefined) return known;
		const at = this.length;
		this.places.set(model, at);
		this.length += model.length;
		return at;
	}

	private twin(model: Model<F>): number | undefined {
		if (!('mark' in model)) return;
		const alike = this.marks.get(model.mark);
		if (!alike) return void this.marks.set(model.mark, [model]);
		const twin = alike.find((other) => other.same(model));
		if (twin) return this.places.get(twin);
		alike.push(model);
	}

	/** Somebody will put things here later, and says beforehand how: `opens` lays them down, and what
	 * it gives back takes them away. Laid behind a table that is on the card already, a few things
	 * more would have all of it made and sent once more. */
	expects(opens: () => () => void): void {
		this.later.push(opens);
	}

	/** Lets all of them lay down what they have, before the table is asked for. Whoever calls this
	 * calls what it returns once, when they go themselves. */
	fill(): () => void {
		const gives = this.later.map((opens) => opens());
		return () => {
			for (const give of gives) give();
		};
	}

	/** The table with everything on the shelf. It is the same one for everybody: what comes later
	 * goes behind the rest, so whoever has it already finds their own where it was. Whoever asked
	 * for it calls its dispose() once; it goes when the last of them has. */
	texture(): DataTexture {
		this.users++;
		if (this.sheet && this.laid === this.length) return this.sheet;
		const rows = Math.max(Math.ceil(this.length / (this.width * 4)), 1);
		const data = new Float32Array(rows * this.width * 4);
		for (const [model, at] of this.places)
			if ('lay' in model) model.lay(data, at);
			else data.set(model, at);
		this.laid = this.length;
		const { sheet } = this;
		if (!sheet) return (this.sheet = this.first(data, rows));
		// The card cannot make a picture longer: it gets a new one in the old one's place.
		DataTexture.prototype.dispose.call(sheet);
		sheet.image = { data, width: this.width, height: rows };
		sheet.needsUpdate = true;
		return sheet;
	}

	private first(data: Numbers, rows: number): DataTexture {
		const sheet = this.lay(data, this.width, rows);
		// The models themselves stay in the page, so the table need not lie there as well.
		sheet.onUpdate = () => {
			const { width, height } = sheet.image;
			sheet.image = { data: null, width, height };
		};
		sheet.dispose = () => {
			if (--this.users > 0) return;
			DataTexture.prototype.dispose.call(sheet);
			if (this.sheet === sheet) this.sheet = undefined;
		};
		return sheet;
	}
}
