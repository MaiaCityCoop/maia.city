// Green grows where the map is green, and exactly one owner answers for each place.
import { test } from 'bun:test';
import { hold } from './faults';
import { greens } from './green';

test('grass grows on lawns, once, and nowhere else', () => {
	const { twice, paved, trodden, none } = greens();
	hold('grass grown twice', twice, '');
	hold('grass on paving, roads or water', paved, '');
	hold('grass on gravel people walk on', trodden, '');
	hold('lawns nobody grows', none, '');
}, 90_000);
