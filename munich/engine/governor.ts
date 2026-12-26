// Holds 60 frames a second by giving up sharpness first: it lowers the drawing resolution while
// frames come late and tries a step up again after a calm while, waiting longer after each miss.
const LATE = 1000 / 57;
/** A verdict takes this many frames or this long, so a very slow card is heard soon too. */
const WINDOW = 40;
const LONGEST = 1500;

export class Governor {
	ratio: number;
	/** Measured, or null until there is a measurement. */
	fps: number | null = null;
	private frames: number[] = [];
	private calm = 0;
	private patience = 4;

	constructor(
		private readonly most: number,
		private readonly least = 0.55
	) {
		this.ratio = most;
	}

	/** Forgets what it was measuring: the tab was hidden, so the last gap says nothing. */
	pause(): void {
		this.frames = [];
	}

	/** Takes one frame's time in milliseconds; true when the resolution should change. */
	frame(ms: number): boolean {
		this.frames.push(ms);
		const sum = this.frames.reduce((a, b) => a + b, 0);
		if (this.frames.length < WINDOW && sum < LONGEST) return false;
		const mean = sum / this.frames.length;
		this.frames = [];
		this.fps = 1000 / mean;
		if (mean > LATE && this.ratio > this.least) {
			if (this.calm < 3) this.patience = Math.min(this.patience * 2, 60);
			this.calm = 0;
			this.ratio = Math.max(this.least, this.ratio * Math.max(0.75, Math.sqrt(LATE / mean)));
			return true;
		}
		if (mean <= LATE && this.ratio < this.most && ++this.calm > this.patience) {
			this.calm = 0;
			this.ratio = Math.min(this.most, this.ratio * 1.12);
			return true;
		}
		return false;
	}
}
