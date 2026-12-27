// Checks on the worlds and the places they are tried at: a lens that says it is open is open, and
// what it is focused on really stands in the street.
import { expect } from 'bun:test';
import type { V3 } from '../../../film/lens';
import { softest, WORLDS, type WorldOf } from '../../../film/worldof';
import { farBlur } from '../optics';
import { VIEWS } from '../views';
import type { Standing } from './near';

type City = {
	things: Standing[];
	named: (x: number, z: number, within: number) => string[];
	height: (x: number, z: number) => number;
};

/** Pixels of a picture 1080 lines high that a far lamp spreads over, at least, in an open lens. */
const OPEN = 2.5;

export function openWorlds(): void {
	for (const w of Object.values<WorldOf>(WORLDS)) {
		const { mm, stop, focus } = w.take.lens!;
		if (stop === undefined) {
			// Where everything shall be sharp nobody is told that something is in focus.
			expect(`${w.name} ${focus}`).toBe(`${w.name} undefined`);
			continue;
		}
		expect(`${w.name} ${typeof focus}`).toBe(`${w.name} number`);
		const wide = farBlur(mm as number, stop as number, focus as number) * 1080;
		expect(`${w.name} ${wide > OPEN}`).toBe(`${w.name} true`);
	}
}

export function focusedOn({ things, named, height }: City): void {
	for (const [name, { shot }] of Object.entries(VIEWS)) {
		const { stop, focus } = shot.take.lens!;
		if (stop === undefined) continue;
		expect(`${name} ${softest(shot, { height }) > OPEN}`).toBe(`${name} true`);
		const first = Array.isArray(focus) && Array.isArray(focus[0]) ? focus[0][1] : focus;
		// The pane is the glass itself.
		if (typeof first === 'number') {
			expect(first).toBe(shot.take.glass!.pane!);
			continue;
		}
		const [x, , z] = (first as { at: V3 }).at;
		const nearest = Math.min(...things.map((t) => Math.hypot(t.x - x, t.z - z)));
		expect(`${name} ${nearest < 0.5}`).toBe(`${name} true`);
		const [ex, , ez] = shot.keys[0]!.eye;
		if (name !== 'leaves') expect(named(ex, ez, 40)).toContain(shot.place);
	}
}
