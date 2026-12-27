// What one has found in the city, one short line in the panel; there is none before the first find,
// and none that says how much there would be to find.
import { found, onFound } from '../modules/play/found';
import { el } from './dom';

export function foundRow(signal: AbortSignal): HTMLElement {
	const row = el('p', { className: 'munich-found' });
	const show = () => {
		const list = found().map(({ gift }) => gift);
		row.hidden = !list.length;
		row.textContent = `Found: ${list.join(', ')}`;
	};
	show();
	signal.addEventListener('abort', onFound(show));
	return row;
}
