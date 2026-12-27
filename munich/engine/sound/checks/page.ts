// What a page does with the sound, held against a stand-in for the browser: that a button which says
// something is true, that a refusal is not the end, and that a phone call is not either.
import { expect, test } from 'bun:test';
import { soundButton } from '../button';
import type { Ears, Moment } from '../ears';
import { Sound } from '../index';
import { SCENES } from '../scenes';
import { threadText } from '../text';

type State = 'suspended' | 'running' | 'interrupted' | 'closed';
type Any = Record<string, unknown>;

/** As much of a browser as the sound touches; `refuse` makes it forbid a new context. */
class Page {
	refuse = false;
	/** True while a finger only comes down, which some browsers do not count as a touch yet. */
	static deaf = false;
	readonly made: Context[] = [];
	readonly kept: Record<string, string> = {};
	private readonly before: Any = {};

	open(): void {
		const page = this;
		const parts: Any = {
			document: { createElement: () => new Thing() },
			localStorage: {
				getItem: (k: string) => page.kept[k] ?? null,
				setItem: (k: string, v: string) => void (page.kept[k] = v)
			},
			AudioContext: class extends Context {
				constructor() {
					super();
					if (page.refuse) throw new Error('no device');
					page.made.push(this);
				}
			},
			AudioWorkletNode: Node
		};
		for (const [name, part] of Object.entries(parts)) {
			this.before[name] = (globalThis as Any)[name];
			(globalThis as Any)[name] = part;
		}
	}

	close(): void {
		for (const [name, part] of Object.entries(this.before))
			if (part === undefined) delete (globalThis as Any)[name];
			else (globalThis as Any)[name] = part;
	}
}
class Thing extends EventTarget {
	textContent = '';
	className = '';
	hidden = false;
	onclick?: () => unknown;
	readonly attributes: Record<string, string> = {};
	setAttribute(name: string, value: string) {
		this.attributes[name] = value;
	}
	/** Like a real one: whether it or something around it is such an element. */
	closest(what: string) {
		return what === `.${this.className}` ? this : null;
	}
}
const knob = () => ({ value: 0, setTargetAtTime() {} });
class Node {
	port = { onmessage: null as ((e: { data: unknown }) => void) | null, postMessage() {} };
	gain = knob();
	connect(to: unknown) {
		return to;
	}
	disconnect() {}
}
class Context {
	state: State = 'suspended';
	onstatechange?: () => void;
	readonly currentTime = 0;
	readonly sampleRate = 48000;
	readonly audioWorklet = { addModule: async () => {} };
	turn(state: State) {
		this.state = state;
		this.onstatechange?.();
	}
	async resume() {
		// A browser that does not count the touch neither refuses nor answers.
		if (Page.deaf) return new Promise<void>(() => {});
		this.turn('running');
	}
	async suspend() {
		this.turn('suspended');
	}
	async close() {
		this.turn('closed');
	}
	createWaveShaper = () => new Node();
	createGain = () => new Node();
	createConvolver = () => new Node();
}

const rest = (ms = 5) => new Promise((done) => setTimeout(done, ms));
/** A finger on something: what bubbles up to the page, then the click of the same touch. */
async function touch(host: Thing, on: Thing) {
	const down = new Event('pointerdown');
	Object.defineProperty(down, 'target', { value: on });
	host.dispatchEvent(down);
	await rest();
	await on.onclick?.();
	await rest();
}
/** A page that has just opened, with the sound's button on it. */
async function on(use: (page: Page, sound: Sound, host: Thing, button: Thing) => Promise<void>) {
	const page = new Page();
	page.open();
	try {
		const sound = new Sound({} as Ears);
		const button = soundButton(sound) as unknown as Thing;
		const host = new Thing();
		sound.listen(host as unknown as HTMLElement);
		await use(page, sound, host, button);
	} finally {
		page.close();
	}
}

test('a fresh page asks for a tap, and one tap on the button turns the sound on', () =>
	on(async (page, sound, host, button) => {
		expect(button.textContent).toBe('Tap for sound');
		expect(button.attributes['aria-pressed']).toBe('false');
		await touch(host, button);
		expect([sound.on, sound.running]).toEqual([true, true]);
		expect(button.textContent).toBe('Sound on');
		expect(page.kept['munich-sound']).not.toBe('off');
		// The next one turns it off, and one more on again.
		await touch(host, button);
		expect([sound.on, button.textContent]).toEqual([false, 'Sound off']);
		await rest(300);
		expect(sound.running).toBe(false);
		await touch(host, button);
		expect([sound.on, sound.running, button.textContent]).toEqual([true, true, 'Sound on']);
	}));

test('a touch anywhere else wakes it too, and the button says so', () =>
	on(async (_page, sound, host, button) => {
		await touch(host, new Thing());
		expect(sound.running).toBe(true);
		expect(button.textContent).toBe('Sound on');
	}));

test('a browser that refuses once is asked again at the next touch', () =>
	on(async (page, sound, host, button) => {
		const { error } = console;
		console.error = () => {};
		page.refuse = true;
		await sound.wake();
		expect(button.textContent).toBe('Tap for sound');
		page.refuse = false;
		await touch(host, new Thing());
		console.error = error;
		expect(page.made).toHaveLength(1);
		expect(sound.running).toBe(true);
	}));

test('on a phone, where only the finger going up counts, one touch is still enough', () =>
	on(async (_page, sound, host, button) => {
		Page.deaf = true;
		host.dispatchEvent(new Event('pointerdown'));
		await rest();
		expect([sound.running, button.textContent]).toEqual([false, 'Tap for sound']);
		Page.deaf = false;
		host.dispatchEvent(new Event('touchend'));
		await rest();
		expect([sound.running, button.textContent]).toEqual([true, 'Sound on']);
	}));

test('after a phone call the next touch brings it back', () =>
	on(async (page, sound, host, button) => {
		await touch(host, button);
		page.made[0]!.turn('interrupted');
		expect(button.textContent).toBe('Tap for sound');
		await touch(host, new Thing());
		expect(sound.running).toBe(true);
		expect(button.textContent).toBe('Sound on');
	}));

test('where a browser has no sound thread there is no button that promises one', () =>
	on(async () => {
		delete (globalThis as Any).AudioWorkletNode;
		const button = soundButton(new Sound({} as Ears)) as unknown as Thing;
		expect(button.hidden).toBe(true);
	}));

test('the sound thread says how much of its time it works, and a slow one gets less to do', () =>
	on(async (_page, sound, host, button) => {
		type Thread = { process(_: unknown, out: Float32Array[][]): boolean; port: Node['port'] };
		let made: (new () => Thread) | undefined;
		const said: number[] = [];
		class Processor {
			port = { onmessage: null, postMessage: (load: number) => void said.push(load) };
		}
		new Function('AudioWorkletProcessor', 'sampleRate', 'registerProcessor', threadText())(
			...[Processor, 8000, (_: string, thread: new () => Thread) => (made = thread)]
		);
		const thread = new made!();
		const [ears, walls] = [[0, 1].map(() => new Float32Array(128)), [new Float32Array(128)]];
		for (let i = 0; i < 400; i++) {
			if (i % 20 === 0) thread.port.onmessage!({ data: SCENES.jetty!.at(i * 0.016) });
			expect(thread.process([], [ears, walls])).toBe(true);
		}
		expect(ears[0]!.some((x) => x !== 0)).toBe(true);
		expect(said).toHaveLength(2);
		for (const load of said) expect(load >= 0 && load < 20).toBe(true);
		await touch(host, button);
		const heard: unknown[] = [];
		const { ears: own } = sound as unknown as { ears: { hear?: (moment: Any) => unknown } };
		own.hear = (moment) => {
			heard.push(moment.quality);
			return { scene: { room: null, cut: false } };
		};
		const { node } = sound as unknown as { node: Node };
		const frame = (time: number) => sound.frame({ time, quality: 'high' } as unknown as Moment);
		frame(1);
		node.port.onmessage!({ data: 0.2 });
		frame(2);
		node.port.onmessage!({ data: 0.7 });
		frame(3);
		expect(heard).toEqual(['high', 'high', 'medium']);
	}));
