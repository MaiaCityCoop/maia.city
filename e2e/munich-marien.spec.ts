import { test } from '@playwright/test';
import { visit } from './whole-city';

// Recording every frame of a 3D page would take longer than drawing it.
test.use({ trace: 'off' });

test('the whole city is built, and one can move in it to the Marienplatz', ({ browser }, info) =>
	visit(browser, info, 'Marienplatz'));
