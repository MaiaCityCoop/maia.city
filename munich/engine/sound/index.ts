// The sound of the city in a page. The generators run on the browser's sound thread and never wait
// for a picture; here one only tells them once a frame what is where. Nothing sounds before the
// visitor has touched the page, for browsers forbid it, and `on` turns it off for good.
import type { Quality } from '../part';
import { curve, ROOM_ABOVE } from './bend';
import type { Ears, Extra, Moment } from './ears';
import { type Echo, growEcho, type RoomName } from './echo';
import type { Told } from './mixer';
import { threadText, WORKLET } from './text';

/** Milliseconds of a frame that may go into working out how a room answers, while it is needed. */
const BITE = 0.4;
/** Seconds in which one room turns into the next: when one walks, and when a film cuts. */
const [TURN, CUT] = [0.6, 0.03] as const;
const KEEP = 'munich-sound';
/** The mute button's class: a touch on it is the button's own affair, see button.ts. */
export const BUTTON = 'munich-sound';
const GRADES = ['low', 'medium', 'high'] as const satisfies readonly Quality[];
/** Share of its time the sound thread may work before it gets less to do. */
const LOAD = 0.45;

type Wall = { gain: GainNode; hall: ConvolverNode; room: RoomName | null };

export class Sound {
	private context?: AudioContext;
	private node?: AudioWorkletNode;
	private master?: GainNode;
	private walls: Wall[] = [];
	private now = 0;
	private wanted: boolean;
	private last = Number.NaN;
	private opening?: Promise<void>;
	private over = false;
	/** The most the sound thread has shown it can bear, in steps of GRADES. */
	private bears = 2;
	private readonly rooms = new Map<RoomName, AudioBuffer>();
	private growing: { room: RoomName; steps: Generator<void, Echo> } | null = null;
	/** Milliseconds the last frame cost this thread, and the share of its time the sound thread works. */
	cost = 0;
	load = 0;
	/** Called whenever it falls silent or can be heard again, for whoever shows that. */
	changed: () => void = () => {};

	constructor(readonly ears: Ears) {
		this.wanted = recall() !== 'off';
	}

	/** Whether this browser could play it at all; without https it has no sound thread. */
	get able(): boolean {
		return typeof AudioWorkletNode !== 'undefined';
	}

	/** Whether it can be heard now: not before the first touch, and not during a phone call. */
	get running(): boolean {
		return !!this.node && this.context?.state === 'running';
	}

	/** Whether it is meant to be heard; a visitor's choice is remembered. */
	get on(): boolean {
		return this.wanted;
	}
	set on(on: boolean) {
		this.wanted = on;
		remember(on ? 'on' : 'off');
		const { context, master } = this;
		if (!context || !master) return;
		// Never with a click: a tenth of a second down, and only then the thread sleeps.
		master.gain.setTargetAtTime(on ? 1 : 0, context.currentTime, 0.03);
		if (on) void this.wake();
		else setTimeout(() => this.wanted || void context.suspend(), 250);
	}

	/** Wakes the sound at the first touch or key on an element; gives a function that forgets it. */
	listen(host: HTMLElement): () => void {
		const events = ['pointerdown', 'keydown', 'touchend'] as const;
		const wake = ({ target }: Event) => {
			// The button's click comes a moment after its touch and would turn off what this turned on.
			if ((target as Element | null)?.closest?.(`.${BUTTON}`)) return;
			if (this.wanted) void this.wake();
		};
		for (const e of events) host.addEventListener(e, wake, { passive: true });
		return () => {
			for (const e of events) host.removeEventListener(e, wake);
		};
	}

	/** Must be called from inside a touch, a click or a key. Fails quietly; the next touch may work. */
	async wake(): Promise<void> {
		if (!this.able || this.over) return;
		// On a phone the finger's coming down does not count yet, only its going up: so a second call
		// asks again, also while the first one is still loading the thread.
		if (this.context) {
			if (this.wanted && this.context.state !== 'running')
				await this.context.resume().catch(() => {});
		} else
			this.opening ??= this.open().finally(() => {
				this.opening = undefined;
			});
		await this.opening;
		this.changed();
	}

	private async open(): Promise<void> {
		const url = URL.createObjectURL(new Blob([threadText()], { type: 'text/javascript' }));
		let context: AudioContext | undefined;
		try {
			context = this.context = new AudioContext({ latencyHint: 'balanced' });
			context.onstatechange = () => this.changed();
			// Some browsers forget the touch while the thread's program loads, so this comes first.
			void context.resume().catch(() => {});
			await context.audioWorklet.addModule(url);
			if (!this.over) this.build(context);
		} catch (error) {
			// A city without sound is still a city.
			console.error('the city stays silent:', error);
			void context?.close();
			this.context = this.node = this.master = undefined;
		} finally {
			URL.revokeObjectURL(url);
		}
	}

	private build(context: AudioContext): void {
		const node = new AudioWorkletNode(context, WORKLET, {
			...{ numberOfInputs: 0, numberOfOutputs: 2, outputChannelCount: [2, 1] }
		});
		const [soft, master] = [context.createWaveShaper(), context.createGain()];
		soft.curve = curve() as Float32Array<ArrayBuffer>;
		// The curve is drawn for waves that go higher than full.
		const fit = context.createGain();
		fit.gain.value = 1 / ROOM_ABOVE;
		master.gain.value = this.wanted ? 1 : 0;
		node.connect(fit, 0);
		this.walls = [0, 1].map((): Wall => {
			const [gain, hall] = [context.createGain(), context.createConvolver()];
			hall.normalize = false;
			gain.gain.value = 0;
			node.connect(hall, 1);
			hall.connect(gain).connect(fit);
			return { gain, hall, room: null };
		});
		fit.connect(soft).connect(master).connect(context.destination);
		node.port.onmessage = ({ data }) => this.eased(data as number);
		Object.assign(this, { node, master, now: 0 });
	}

	/** The thread says every few seconds how much of its time it works: a phone gets less to do. */
	private eased(load: number): void {
		this.load = load;
		if (load > LOAD) this.bears = Math.max(this.bears - 1, 0);
	}

	/** Tells the sound thread about a frame. Called with an unmoved second, it lets all fade out. */
	frame(moment: Moment, extra?: Extra): void {
		const { node, context } = this;
		if (!node || !this.wanted || context?.state !== 'running') return;
		if (moment.time === this.last) return;
		const start = performance.now();
		this.last = moment.time;
		const wanted = GRADES.indexOf(moment.quality ?? 'high');
		const quality = GRADES[Math.min(wanted, this.bears)];
		const word = this.ears.hear({ ...moment, quality }, extra);
		node.port.postMessage(word satisfies Told);
		this.echo(word.scene.room, word.scene.cut);
		this.cost = performance.now() - start;
	}

	/** Puts the room around it all: worked out in small bites, then faded in over the last one. */
	private echo(room: RoomName, cut: boolean): void {
		const context = this.context!;
		if (this.walls[this.now]!.room === room) return;
		const ready = this.rooms.get(room);
		if (!ready) {
			if (this.growing?.room !== room)
				this.growing = { room, steps: growEcho(room, context.sampleRate) };
			const until = performance.now() + BITE;
			while (performance.now() < until) {
				const { done, value } = this.growing.steps.next();
				if (!done) continue;
				const buffer = context.createBuffer(2, value.left.length, context.sampleRate);
				buffer.copyToChannel(value.left as Float32Array<ArrayBuffer>, 0);
				buffer.copyToChannel(value.right as Float32Array<ArrayBuffer>, 1);
				this.rooms.set(room, buffer);
				this.growing = null;
				return;
			}
			return;
		}
		const [old, next] = [this.walls[this.now]!, this.walls[1 - this.now]!];
		const t = context.currentTime;
		// The other one may still ring from the room before.
		if (!cut && next.room !== null && next.gain.gain.value > 0.02) return;
		next.hall.buffer = ready;
		next.room = room;
		const slow = (cut ? CUT : TURN) / 3;
		next.gain.gain.setTargetAtTime(1, t, slow);
		old.gain.gain.setTargetAtTime(0, t, slow);
		this.now = 1 - this.now;
	}

	/** Silence at once, as when the film cuts to black. */
	hush(): void {
		this.node?.port.postMessage('stop');
	}

	dispose(): void {
		this.over = true;
		this.changed = () => {};
		this.node?.port.postMessage('end');
		this.node?.disconnect();
		void this.context?.close();
		this.context = this.node = this.master = undefined;
		this.walls = [];
		this.rooms.clear();
	}
}

const recall = (): string | null => {
	try {
		return localStorage.getItem(KEEP);
	} catch {
		return null;
	}
};
const remember = (value: string): void => {
	try {
		localStorage.setItem(KEEP, value);
	} catch {
		// Some browsers forbid it; then it is on again next time.
	}
};
