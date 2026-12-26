// The narration on screen. The story page and the capture tool use the same element, so a clip
// looks like the live film.
import type { Cue, Shot } from './types';

const FADE = 0.4;

export const cueAt = (shot: Shot, seconds: number): Cue | undefined =>
	shot.cues.find((c) => seconds >= c.at && seconds < c.at + c.lasts);

export class Subtitles {
	private line = document.createElement('p');

	constructor(host: HTMLElement) {
		this.line.className = 'munich-subtitle';
		this.line.setAttribute('aria-live', 'polite');
		host.append(this.line);
	}

	show(shot: Shot, seconds: number): void {
		const cue = cueAt(shot, seconds);
		if (!cue) {
			this.line.style.opacity = '0';
			return;
		}
		if (this.line.textContent !== cue.text) this.line.textContent = cue.text;
		const edge = Math.min(seconds - cue.at, cue.at + cue.lasts - seconds) / FADE;
		this.line.style.opacity = String(Math.min(Math.max(edge, 0), 1));
	}
}
