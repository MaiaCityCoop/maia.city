// Opens one of the two views on a host element: a canvas, a loading line, then the city.
import { City, type Files } from '../engine/city';
import { el } from './dom';
import { explore } from './explore';
import { story } from './story';

const VIEWS = { explore, story };

/** The map's licence (ODbL) asks for this on every view of it. */
const credit = () =>
	el(
		'p',
		{ className: 'munich-credit' },
		'Map: ',
		el('a', {
			href: 'https://www.openstreetmap.org/copyright',
			textContent: 'OpenStreetMap contributors'
		}),
		', ',
		el('a', { href: 'https://docs.overturemaps.org/attribution/', textContent: 'Overture Maps' })
	);

export type ViewName = keyof typeof VIEWS;

export type Stage = { show: (view: ViewName) => void; close: () => void };

export function open(host: HTMLElement, files: Files, first: ViewName): Stage {
	host.classList.add('munich');
	const canvas = el('canvas', { tabIndex: 0 });
	canvas.setAttribute('aria-label', 'Munich in 3D');
	const status = el('p', { className: 'munich-status', textContent: 'Unfolding the map' });
	status.setAttribute('role', 'status');
	host.append(canvas, credit(), status);
	let wanted = first;
	let leave: (() => void) | undefined;
	let closed = false;
	let city: City | undefined;
	const enter = () => {
		if (!city || closed) return;
		leave?.();
		leave = VIEWS[wanted](city, canvas, host);
	};
	const start = async () => {
		try {
			const built = new City(canvas);
			built.size(host.clientWidth, host.clientHeight);
			await built.open(files, (part) => {
				status.textContent = `Building ${part}`;
			});
			city = built;
			status.remove();
			enter();
		} catch (error) {
			const why = error instanceof Error ? error.message : String(error);
			status.textContent = `The city could not be opened: ${why}`;
		}
	};
	void start();
	return {
		show(view) {
			wanted = view;
			enter();
		},
		close() {
			closed = true;
			leave?.();
			city?.renderer.dispose();
			host.replaceChildren();
		}
	};
}
