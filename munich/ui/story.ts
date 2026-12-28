// Maia's series, played live: the engine films every shot anew and the subtitles tell it.
import type { City } from '../engine/city';
import { reflect } from '../engine/governor';
import { film, mixesOf } from '../film/screen';
import { SERIES } from '../film/series';
import { Subtitles } from '../film/subtitles';
import type { Episode } from '../film/types';
import { el, everyFrame } from './dom';
import type { Stay } from './stay';

/** Seconds the title stands before an episode, and the open question after it. */
const CARD = 3.5;
const length = (e: Episode) => e.shots.reduce((n, s) => n + s.lasts, 0);
const minutes = (s: number) =>
	`${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/** The shot running at a second of an episode, and how far into it. */
function shotAt(e: Episode, seconds: number) {
	let left = seconds;
	for (const shot of e.shots) {
		if (left < shot.lasts) return { shot, at: left };
		left -= shot.lasts;
	}
	const shot = e.shots.at(-1)!;
	return { shot, at: shot.lasts };
}

class Player {
	private episode = 0;
	private at = -CARD;
	private ready = false;
	private playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
	private layer = el('div', { className: 'munich-film' });
	private title = el('div', { className: 'munich-title' });
	private place = el('p', { className: 'munich-place' });
	private subtitles = new Subtitles(this.layer);
	private line = el('input', { type: 'range', min: '0', step: '0.1', value: '0' });
	private button = el('button', { type: 'button' });
	private list = SERIES.map((e, i) => {
		const name = `${i + 1}. ${e.title} (${minutes(length(e))})`;
		const b = el('button', { type: 'button', textContent: name });
		b.onclick = () => this.start(i, true);
		return b;
	});
	private bar = el(
		'section',
		{ className: 'munich-panel munich-player' },
		el('div', { className: 'munich-transport' }, this.button, this.line),
		el('div', { className: 'munich-choices' }, ...this.list)
	);

	constructor(
		private city: City,
		host: HTMLElement
	) {
		this.line.setAttribute('aria-label', 'Position in the episode');
		this.line.oninput = () => {
			this.at = Number(this.line.value);
		};
		this.button.onclick = () => this.toggle();
		this.layer.append(this.title, this.place);
		host.append(this.layer, this.bar);
		this.start(0, this.playing);
	}

	private start(episode: number, playing: boolean): void {
		this.episode = episode;
		this.at = -CARD;
		this.line.max = String(length(SERIES[episode]!));
		this.list.forEach((b, k) => b.setAttribute('aria-pressed', String(k === episode)));
		this.play(playing);
		void this.prepare(episode);
	}

	private async prepare(episode: number): Promise<void> {
		this.ready = false;
		this.card(SERIES[episode]!);
		await this.city.prepare(SERIES[episode]!.shots.flatMap(mixesOf));
		if (this.episode === episode) this.ready = true;
	}

	private play(playing: boolean): void {
		this.playing = playing;
		this.button.textContent = playing ? 'Pause' : 'Play';
	}

	private toggle(): void {
		if (this.at >= length(SERIES[this.episode]!) + CARD) this.at = -CARD;
		this.play(!this.playing);
	}

	/** The title before the episode, the open question after it, nothing in between. */
	private card(e: Episode): boolean {
		const text =
			this.at < 0
				? [`Episode ${this.episode + 1}: ${e.title}`, e.hook]
				: this.at > length(e)
					? ['To be continued', e.cliffhanger]
					: null;
		this.title.style.opacity = text ? '1' : '0';
		if (text && this.title.dataset.of !== text[0]) {
			this.title.dataset.of = text[0];
			this.title.replaceChildren(
				el('h2', { textContent: text[0]! }),
				el('p', { textContent: text[1]! })
			);
		}
		return text !== null;
	}

	frame(dt: number): void {
		// The title stands until every version the episode shows is loaded.
		if (!this.ready) return;
		if (this.playing) this.at += dt;
		if (this.at > length(SERIES[this.episode]!) + CARD) {
			if (SERIES[this.episode + 1]) this.start(this.episode + 1, true);
			else this.play(false);
		}
		const e = SERIES[this.episode]!;
		const { shot, at } = shotAt(e, Math.max(this.at, 0));
		const card = this.card(e);
		this.place.textContent = card ? '' : `${shot.place}, ${shot.world.season}`;
		if (document.activeElement !== this.line) this.line.value = String(Math.max(this.at, 0));
		this.subtitles.show(shot, card ? -1 : at);
		film(this.city, shot, at, Math.max(this.at, 0), this.playing ? dt : 0);
	}

	dispose(): void {
		this.layer.remove();
		this.bar.remove();
	}
}

/** Plays the series in a host element until the returned function is called. */
export function story(
	city: City,
	_canvas: HTMLCanvasElement,
	host: HTMLElement,
	stay: Stay
): () => void {
	const player = new Player(city, host);
	const governor = stay.governor();
	const size = () => {
		city.quality = governor.quality;
		reflect(governor.mirrors);
		city.size(host.clientWidth, host.clientHeight, governor.ratio, governor.screen);
	};
	const watch = new ResizeObserver(size);
	watch.observe(host);
	const stop = everyFrame(
		stay.steady((dt, ms) => {
			if (governor.frame(ms)) size();
			player.frame(dt);
		}),
		() => governor.pause()
	);
	return () => {
		stop();
		reflect(true);
		watch.disconnect();
		player.dispose();
	};
}
