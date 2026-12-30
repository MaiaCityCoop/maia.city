// Saves the film in view as a video file, drawn by the same kernel on a canvas of its own: 4K, all
// of the look's passes, and every picture waited for.
import type { Manifest } from '../../../api/shared';
import { action } from '../data.svelte';
import type { Clock } from './clock.svelte';
import type { Timetable } from './cut';
import { type FilmData, momentAt } from './film';
import { clipAt, shareOf } from './clips';
import { Filmed } from './filmed';
import { gathered } from './heard';
import { mixed, RATE } from './mix';
import { Programs } from './programs';
import { type Form, formOf, recorder } from './recorder';
import { lit, pictures, remains, saved, RATE as PICTURES } from './save';
import { opened, said } from './sayings';
import { dataOf } from './scene';
import { drawnOver, opensFor, put } from './shows';
import type { Screen } from './stage';
import { Pace } from './pace';
import { Paper } from './paper';
import { fontOf, write } from './written';

async function soundOf({ cues, seconds }: Timetable): Promise<AudioBuffer | null> {
	if (!cues.length) return null;
	const all = new Map<string, AudioBuffer>();
	await gathered(
		cues.map((c) => c.sound),
		all
	);
	const { file } = await mixed(cues, seconds, all);
	return new OfflineAudioContext(2, 1, RATE).decodeAudioData(await file.arrayBuffer());
}

/** What draws a film's seconds on `paper`, words and all. */
async function drawing(m: Manifest, cut: Timetable, paper: HTMLCanvasElement) {
	const pen = paper.getContext('2d', { alpha: false });
	if (!pen) throw new Error('No room for a picture this large');
	const film = dataOf<FilmData>(m.docs[m.root]);
	const size = [paper.width, paper.height] as const;
	const canvas = document.createElement('canvas');
	const stage = await opensFor(film)(canvas, () => {});
	const screen: Screen = stage;
	const programs = new Programs();
	const filmed = new Filmed();
	let ink: Awaited<ReturnType<typeof drawnOver>> = null;
	const close = () => {
		filmed.close();
		ink?.close();
		stage.close();
		programs.close();
	};
	try {
		stage.exact = size;
		await put(stage, m, film, Promise.resolve(cut));
		ink = await drawnOver(m, film, cut.rows, size);
		stage.pace = Pace.whole();
		const open = await opened(m, film.says);
		const family = getComputedStyle(document.body).fontFamily;
		const small = new OffscreenCanvas(16, 9).getContext('2d', { willReadFrequently: true });
		const looks = lit(PICTURES);
		let first = PICTURES;
		const draw = async (second: number) => {
			const now = momentAt(film, cut, second);
			const asked = { second, world: now.second, words: cut.words, size, covered: 0 };
			const clip = clipAt(cut.clips, second);
			// In a drawn film a clip hides nothing: it is a part of the drawing.
			const share = clip && film.world ? shareOf(clip, second) : 0;
			const [moved, says, over, inked] = await Promise.all([
				share < 1 ? stage.at(now.second) : null,
				said(programs, open, asked),
				clip && filmed.at(clip, second),
				ink?.at(second)
			]);
			await Promise.all(says.map((s) => document.fonts.load(fontOf(s, size[1], family), s.text)));
			return async () => {
				if (stage instanceof Paper)
					stage.clip = !over ? null : () => ({ picture: over, size: [over.width, over.height] });
				const drawn = moved && screen.draw(moved, now);
				if (!drawn && share < 1) throw new Error('The film was changed');
				// At once: what is on that canvas is only there until the browser shows it.
				if (drawn) pen.drawImage(canvas, 0, 0, ...size);
				if (over && film.world) {
					pen.globalAlpha = share;
					pen.drawImage(over, 0, 0, ...size);
					pen.globalAlpha = 1;
				}
				over?.close();
				const lies = inked?.();
				if (lies) pen.drawImage(lies, 0, 0, ...size);
				if (small && first-- > 0) {
					small.drawImage(paper, 0, 0, 16, 9);
					looks(small.getImageData(0, 0, 16, 9).data);
				}
				for (const s of says) write(pen, s, size, family);
				await drawn?.gpu;
			};
		};
		return { draw, close };
	} catch (e) {
		close();
		throw e;
	}
}

export class Saving {
	/** What this browser can record; undefined until it is known, null if nothing. */
	form = $state<Form | null>();
	done = $state(0);
	all = $state(0);
	left = $state<number | null>(null);
	file = $state<{ url: string; name: string } | null>(null);
	#clock: Clock;
	#stopping: AbortController | null = null;
	readonly #saving = action(async (m: Manifest, cut: Timetable) => {
		const form = await formOf(dataOf<FilmData>(m.docs[m.root]).shape);
		if (!form) throw new Error('This browser cannot save a film of this shape');
		return this.#save(m, cut, form);
	});
	readonly error = $derived(this.#saving.error);

	constructor(clock: Clock) {
		this.#clock = clock;
		void formOf().then(
			(form) => (this.form = form),
			() => (this.form = null)
		);
		$effect(() => () => {
			this.stop();
			this.#forget();
		});
	}
	get busy() {
		return this.#saving.busy;
	}
	start(m: Manifest, cut: Timetable) {
		if (this.busy || !this.form) return;
		// One picture at a time gets the GPU: the film in view stands.
		this.#clock.playing = false;
		this.#forget();
		void this.#saving.run(m, cut);
	}
	stop() {
		this.#stopping?.abort();
	}
	#forget() {
		if (this.file) URL.revokeObjectURL(this.file.url);
		this.file = null;
	}

	async #save(m: Manifest, cut: Timetable, form: Form) {
		const stopping = new AbortController();
		this.#stopping = stopping;
		[this.done, this.all, this.left] = [0, pictures(cut.seconds), null];
		// A screen that goes dark would end it. Where that cannot be asked for, it goes on without.
		const awake = await navigator.wakeLock?.request('screen').catch(() => null);
		const paper = document.createElement('canvas');
		[paper.width, paper.height] = form.size;
		let drawn: Awaited<ReturnType<typeof drawing>> | undefined;
		try {
			const sound = await soundOf(cut);
			drawn = await drawing(m, cut, paper);
			const kept = await recorder(paper, form, sound);
			const began = performance.now();
			const tell = (done: number) => {
				this.done = done;
				this.left = remains({ done, all: this.all }, performance.now() - began);
			};
			const { draw } = drawn;
			const { signal } = stopping;
			const file = await saved({ seconds: cut.seconds, draw, kept, tell, signal });
			if (!file) return;
			const name = `${m.docs[m.root].title}.mp4`;
			this.file = { url: URL.createObjectURL(file), name };
		} finally {
			drawn?.close();
			void awake?.release();
			// The browser frees a canvas this large late unless it is told.
			paper.width = 0;
		}
	}
}
