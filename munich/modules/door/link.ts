// The city's end of the line to one module. It never waits: steps are sent when they are due,
// answers are taken when they come, and a module that stays silent, breaks the rules again and
// again or fails is ended together with its worker.
import { MOST } from './contract';
import type { Done, Open, Over, Play } from './player';

/** What carries the messages: a Worker, or something like it in a gate. */
export type Line = {
	postMessage(word: Open | Play, give: Transferable[]): void;
	terminate(): void;
	onmessage: ((e: { data: Done | Over }) => void) | null;
	onerror: ((e: { message?: string }) => void) | null;
};

/** Steps that may be under way; with more the game waits for its module. */
const AWAY = 12;
/** Most steps sent for one picture: after a pause a game goes on, it does not catch up. */
const BURST = 4;
/** Milliseconds one picture counts at most, so that a tab that slept accuses nobody. */
const FRAME = 100;
/** Seconds within which rule breaks add up. */
const WHILE = 10;

export class Link {
	/** Answers in their order, for whoever draws them. */
	readonly answers: Done[] = [];
	state: 'opening' | 'runs' | 'over' = 'opening';
	/** Why it is over. */
	why = '';
	/** Every reason the porter gave, for whoever builds a game. */
	readonly told = new Set<string>();
	/** Step that is sent next, and the last one answered. */
	next = 0;
	done = -1;
	/** It has given all it had, and its worker is gone. */
	rests = false;
	get over(): boolean {
		return this.state === 'over';
	}
	/** Milliseconds the module took for its last step. */
	took = 0;
	private waited = 0;
	private rest = 0;
	private broken: { step: number; many: number }[] = [];

	constructor(
		private readonly line: Line,
		private readonly steps: number,
		/** One answer is all it is asked for: whatever only grows needs no worker after that. */
		private readonly once = false
	) {
		line.onmessage = ({ data }) => this.hear(data);
		line.onerror = (e) => this.end(e.message || 'its worker failed');
	}

	open(word: Open): void {
		this.line.postMessage(word, []);
	}

	private hear(data: Done | Over): void {
		if (this.state === 'over') return;
		if (!(data instanceof Object) || !('over' in data || data.out instanceof Float64Array))
			return void this.end('an answer nobody can read');
		if ('over' in data) return void this.end(String(data.over));
		this.waited = 0;
		this.state = 'runs';
		this.done = data.step;
		this.took = data.took;
		for (const why of data.told) this.told.add(why);
		if (data.broken && !this.bears(data)) return;
		this.answers.push(data);
		if (this.once) this.home();
	}

	/** Sends its worker home; what it has given stays. */
	private home(): void {
		this.rests = true;
		this.line.onmessage = this.line.onerror = null;
		this.line.terminate();
	}

	/** Counts what an answer broke; whoever does it again and again is out. */
	private bears({ step, broken }: Done): boolean {
		this.broken = this.broken.filter((b) => b.step > step - WHILE * this.steps);
		this.broken.push({ step, many: broken });
		const many = this.broken.reduce((sum, b) => sum + b.many, 0);
		if (many > MOST.broken) this.end(`it breaks the rules: ${[...this.told].join(', ')}`);
		return many <= MOST.broken;
	}

	/** One picture later: sends what is due. `ask` writes the message of a step. */
	frame(dt: number, ask: (step: number) => Float64Array): void {
		if (this.state === 'over' || this.rests) return;
		const away = this.next - 1 - this.done;
		if (this.state === 'opening' || away > 0) this.waited += Math.min(dt * 1000, FRAME);
		const silent = this.waited > (this.state === 'opening' ? MOST.ready : MOST.late);
		if (silent) this.end('it does not answer');
		if (this.state !== 'runs') return;
		this.rest = Math.min(this.rest + dt * this.steps, BURST);
		const due = Math.min(Math.floor(this.rest + 1e-9), AWAY - away);
		if (due <= 0) return;
		this.rest -= due;
		const words: number[] = [];
		const from = this.next;
		for (let i = 0; i < due; i++) {
			const message = ask(this.next++);
			words.push(message.length, ...message);
		}
		const inputs = Float64Array.from(words);
		this.line.postMessage({ from, inputs }, [inputs.buffer]);
	}

	/** How far the next step is on its way, 0 to 1: pictures between two steps are mixed by it. */
	get share(): number {
		return Math.min(this.rest, 1);
	}

	/** Ends it at once, whatever it is doing. */
	end(why = 'nobody is here any more'): void {
		if (this.state === 'over') return;
		this.state = 'over';
		this.why = why;
		if (!this.rests) this.home();
		this.answers.length = 0;
	}
}
