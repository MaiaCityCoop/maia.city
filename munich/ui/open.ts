// Opens one of the two views on a host element: a canvas, a loading line, then the city.
import { City, type Files } from '../engine/city';
import { inHand } from '../engine/governor';
import { credit } from './credit';
import { el } from './dom';
import { explore } from './explore';
import { growing, opensAt } from './growing';
import { Stay } from './stay';
import { story } from './story';
import { readies } from './visit';

export type ViewName = 'explore' | 'story';
/** Runs until the returned function is called. */
type View = (city: City, canvas: HTMLCanvasElement, host: HTMLElement, stay: Stay) => () => void;
const VIEWS: Record<ViewName, View> = { explore, story };

/** Fingers and keys do nothing until everything stands; so nobody has to find that out. */
const WAITS = 'You can move as soon as the whole city stands';

export type Stage = { show: (view: ViewName) => void; close: () => void };

/** The line that says what is being built. */
function loading(first: ViewName): { part: HTMLElement; status: HTMLElement } {
	const part = el('span', { textContent: 'Unfolding the map' });
	const status = el('p', { className: 'munich-status' }, part);
	status.setAttribute('role', 'status');
	if (first === 'explore') status.append(el('small', { textContent: WAITS }));
	return { part, status };
}

/** A room with nothing in it but the card. */
function empty(host: HTMLElement, stay: Stay, canvas: HTMLElement, status: HTMLElement): Stage {
	canvas.hidden = true;
	status.remove();
	const close = () => {
		stay.dispose();
		host.replaceChildren();
	};
	return { show: () => {}, close };
}

export function open(host: HTMLElement, files: Files, first: ViewName): Stage {
	host.classList.add('munich');
	const canvas = el('canvas', { tabIndex: 0 });
	canvas.setAttribute('aria-label', 'Munich in 3D');
	const { part, status } = loading(first);
	let wanted = first;
	let leave: (() => void) | undefined;
	let closed = false;
	let city: City | undefined;
	/** Draws the city while it is being built; until then nobody can move through it. */
	let grows: (() => void) | undefined;
	const rest = () => {
		grows?.();
		leave?.();
		grows = leave = undefined;
		status.remove();
	};
	const stay = new Stay(canvas, rest);
	for (const textContent of [stay.greeting(), stay.past()])
		if (textContent) status.append(el('small', { textContent }));
	host.append(canvas, credit(), status, stay.notice.card);
	// After even the smallest city was too much nothing is loaded; the card says what one can do.
	if (stay.weight === 'none') return empty(host, stay, canvas, status);
	const enter = () => {
		if (!city || closed || stay.away) return;
		leave?.();
		leave = undefined;
		// An episode begins with its title, and that stands until the whole city does.
		status.style.opacity = wanted === 'story' ? '0' : '1';
		if (grows && wanted === 'explore') return;
		leave = VIEWS[wanted](city, canvas, host, stay);
	};
	const start = async () => {
		try {
			const built = new City(canvas, inHand());
			built.begins = opensAt();
			built.size(host.clientWidth, host.clientHeight);
			const tell = (name: string) => {
				part.textContent = `Building ${name}`;
				stay.builds(name);
			};
			await built.open(stay.files(files), tell, () => {
				if (closed || stay.away) throw new Error('nobody looks on any more');
				city = built;
				grows = growing(built, host, stay);
				enter();
			});
			if (wanted === 'explore' && !closed && !stay.away) {
				tell('the way into the street');
				await readies(built, opensAt());
			}
			grows?.();
			grows = undefined;
			if (closed) return;
			stay.stands();
			if (!leave) enter();
		} catch (error) {
			rest();
			if (!closed && !stay.away) stay.fail(error);
		}
		status.remove();
	};
	void start();
	return {
		show(view) {
			wanted = view;
			enter();
		},
		close() {
			closed = true;
			rest();
			stay.dispose();
			city?.arrival.end();
			city?.renderer.dispose();
			host.replaceChildren();
		}
	};
}
