// Sends what a view measured (trace.ts) to engine.report, once a minute and when the view is left.
// A mark in the tab says that a view is open; one that is still there when the page starts anew
// was left by a page that the browser closed, which could not say so itself.
import * as z from 'zod';
import type { Manifest, Trace } from '../../../api/shared';
import { op } from '../data.svelte';
import { type About, deviceOf, type Picture, Recorder } from './trace';

const MARK = 'engine-open';
const EVERY_SECONDS = 60;
/** Less than this says nothing about a device. */
const LEAST_SECONDS = 5;
const Mark = z.object({ id: z.string(), about: z.custom<About>((v) => !!v), second: z.number() });

const send = (id: string, trace: Trace) =>
	// A run that is not reported is no reason to disturb whoever watches.
	void op('engine.report', { id, trace }).catch(() => {});

function killedBefore() {
	const kept = sessionStorage.getItem(MARK);
	sessionStorage.removeItem(MARK);
	if (!kept) return;
	const mark = Mark.safeParse(JSON.parse(kept));
	if (!mark.success) return;
	const { id, about, second } = mark.data;
	send(id, { ...new Recorder().take(about, 'killed'), worst: [{ second, ms: 0 }] });
}
let asked = false;

let chip: Promise<string> | null = null;
/** The graphics chip's family, as far as the browser says. */
const gpuName = () =>
	(chip ??= (async () => {
		const info = (await navigator.gpu?.requestAdapter())?.info;
		return [info?.vendor, info?.architecture].filter(Boolean).join(' ').slice(0, 80);
	})());

export class Reporter {
	#recorder = new Recorder();
	#id: string;
	#about: About;
	#second = 0;
	#failed = new Set<string>();

	/** `went`: how it goes with sound and clips by now, if the view has any. */
	constructor(
		manifest: Manifest,
		size: () => [number, number],
		private went: () => Pick<About, 'sound' | 'clips'> = () => ({})
	) {
		if (!asked) killedBefore();
		asked = true;
		const { innerWidth: w, innerHeight: h, devicePixelRatio: dense } = window;
		this.#id = manifest.docs[manifest.root].id;
		this.#about = {
			docs: Object.fromEntries(Object.values(manifest.docs).map((d) => [d.id, d.version])),
			device: { ...deviceOf(navigator), gpu: '', screen: `${w}x${h}@${dense}` },
			size: size()
		};
		this.size = size;
		void gpuName().then((gpu) => (this.#about.device.gpu = gpu));
		this.mark();
	}
	private size: () => [number, number];

	mark() {
		const mark = { id: this.#id, about: this.#about, second: this.#second };
		sessionStorage.setItem(MARK, JSON.stringify(mark));
	}
	loaded(ms: number, made?: Record<string, number>) {
		this.#recorder.load = ms;
		// As it is now: the kernel's own count goes on while the film plays.
		this.#recorder.loading = made && { ...made };
	}
	picture(picture: Picture): number {
		const ms = this.#recorder.picture(picture);
		// The mark follows once a second: where it was when the browser closed it.
		if (Math.floor(picture.second) !== Math.floor(this.#second)) {
			this.#second = picture.second;
			const { sound, clips } = this.went();
			this.#about.sound = sound ?? this.#about.sound;
			this.#about.clips = clips ?? this.#about.clips;
			this.mark();
		}
		if (this.#recorder.seconds >= EVERY_SECONDS) this.#send();
		return ms;
	}
	still() {
		this.#recorder.still();
	}
	gpu(ms: number) {
		this.#recorder.gpu(ms);
	}
	passes(took: Record<string, number>) {
		this.#recorder.passes(took);
	}
	/** Once for each: what is broken says so with every picture. */
	failed(error: string) {
		if (this.#failed.has(error)) return;
		this.#failed.add(error);
		this.#send('error', error);
	}
	/** The view is closed or hidden: what a browser does to a hidden page is not our crash. */
	left() {
		sessionStorage.removeItem(MARK);
		this.#recorder.still();
		if (this.#recorder.seconds >= LEAST_SECONDS) this.#send();
	}
	#send(ended?: Trace['ended'], error?: string) {
		send(this.#id, this.#recorder.take({ ...this.#about, size: this.size() }, ended, error));
	}
}
