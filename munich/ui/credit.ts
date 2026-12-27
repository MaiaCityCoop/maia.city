// Who drew the map: the licences of the map (ODbL) and of the timetables (CC BY) ask for this on
// every view.
import { el } from './dom';

export const credit = () =>
	el(
		'p',
		{ className: 'munich-credit' },
		'Map: ',
		el('a', {
			href: 'https://www.openstreetmap.org/copyright',
			textContent: 'OpenStreetMap contributors'
		}),
		', ',
		el('a', { href: 'https://docs.overturemaps.org/attribution/', textContent: 'Overture Maps' }),
		'. Timetables: ',
		el('a', {
			href: 'https://creativecommons.org/licenses/by/4.0/',
			textContent: 'MVG, MVV, DELFI'
		})
	);
