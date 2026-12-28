// The way to the Oktoberfest leads through the year as well.
import { isOpen, runsAt } from '../../engine/wiesn/fest';
import type { World } from '../../film/types';

/** The fair stands in autumn and is open from ten: whoever wants to go there gets both. */
export function opensFair(world: World, season: HTMLElement, hour: (v: number) => void): void {
	if (!isOpen(world.season))
		for (const b of season.querySelectorAll('button')) if (b.textContent === 'Autumn') b.click();
	if (runsAt(world.hour) && world.hour < 22.5) return;
	world.hour = 18.5;
	hour(world.hour);
}
