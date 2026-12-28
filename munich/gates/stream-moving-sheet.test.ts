// Trams, buses and number plates are written on one sheet, and so is what shines in the cockpits of
// whoever drives. It lies on the card once, and is there again for whoever comes back to the city.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { Texture } from 'three';
import { Garage, modelling } from '../engine/move/garage';
import { lighten } from '../engine/render/carry';
import { made } from '../engine/render/queue';
import { busesOn, sheetFor } from '../engine/traffic/look/sheet';
import { paperPage } from '../film/weight/paper';

const back = paperPage();
beforeAll(() => lighten(true, 'pocket'));
afterAll(() => {
	lighten(false);
	back();
});

const garage = () => new Garage(1, made(modelling((name) => name === 'drone')));
const sheetOf = (it: unknown) =>
	(it as { paint: { paper: { value: Texture } } }).paint.paper.value as Texture & {
		image: { width: number; height: number };
	};
/** Sends a sheet to the card, where a phone lets go of its numbers. */
const send = (sheet: Texture) => sheet.onUpdate?.(sheet as never);

test('whoever leaves the city and comes back finds the writing of the cockpits there again', () => {
	const first = garage();
	const { width, height } = sheetOf(first).image;
	expect(width * height).toBeGreaterThan(1e5);
	send(sheetOf(first));
	first.dispose();
	const again = garage();
	expect([sheetOf(again).image.width, sheetOf(again).image.height]).toEqual([width, height]);
	again.dispose();
});

test('the traffic and all garages read from one sheet, and it goes with the last of them', () => {
	const signs = [
		{ line: '17', to: 'Amalienburgstraße' },
		{ line: '18', to: 'Schwanseestraße' }
	];
	const traffic = sheetFor(signs)!;
	const [one, two] = [garage(), garage()];
	expect([sheetOf(one) === traffic, sheetOf(two) === traffic]).toEqual([true, true]);
	// The boards of the trams come first there.
	expect([one.line(0), one.line(3)]).toEqual([2, 5]);
	let gone = 0;
	traffic.addEventListener('dispose', () => gone++);
	one.dispose();
	traffic.dispose();
	expect(gone).toBe(0);
	two.dispose();
	expect(gone).toBe(1);
	// Other trams have a sheet of their own, and the buses stand where the boards say.
	const others = sheetFor([signs[0]!])!;
	expect([others === traffic, busesOn(others)]).toEqual([false, 1]);
	others.dispose();
});
