// What one may change on an opened thing: the hour, the season and the weather around it, a few of
// its own numbers, and the seed it grows from. Every row is an ordinary control of the browser, so
// keyboard and screen reader know it already.
import type { Season, Weather } from '../../film/types';
import { choices, el, slider } from '../../ui/dom';
import { bend, type Knob, knobsOf, read, rolled, shownAs } from './knobs';
import type { Opened } from './link';
import type { Numbers } from './thing';

const SEASONS: { value: Season; label: string }[] = [
	{ value: 'spring', label: 'Spring' },
	{ value: 'summer', label: 'Summer' },
	{ value: 'autumn', label: 'Autumn' },
	{ value: 'winter', label: 'Winter' }
];
const WEATHERS: { value: Weather; label: string }[] = [
	{ value: 'clear', label: 'Sun' },
	{ value: 'overcast', label: 'Grey' },
	{ value: 'rain', label: 'Rain' },
	{ value: 'snow', label: 'Snow' },
	{ value: 'fog', label: 'Fog' }
];
/** Sliders one sees at once; the others wait behind a word. */
const FEW = 4;

const clock = (h: number) => {
	const minutes = Math.round(h * 60) % 1440;
	const two = (n: number) => String(n).padStart(2, '0');
	return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
};

/** A die with five eyes, drawn here because the page brings no picture of anybody else's. */
function die(): SVGElement {
	const box = document.createElement('span');
	const eye = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="1.7" fill="currentColor"/>`;
	box.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4.5" fill="none" stroke="currentColor" stroke-width="1.6"/>${[
		[8, 8],
		[16, 8],
		[12, 12],
		[8, 16],
		[16, 16]
	]
		.map(([x, y]) => eye(x!, y!))
		.join('')}</svg>`;
	return box.firstElementChild as SVGElement;
}

/** The hour, the season and the weather around the thing. */
export function worldRows({ world }: Opened, changed: () => void): HTMLElement {
	const range = { min: 0, max: 24, step: 0.05, value: world.hour };
	const hour = slider('Hour', range, clock, (v) => {
		world.hour = v;
		changed();
	});
	const season = choices('Season', SEASONS, world.season, (v) => {
		world.season = v;
		changed();
	});
	const weather = choices('Weather', WEATHERS, world.weather, (v) => {
		world.weather = v;
		changed();
	});
	return el('div', { className: 'library-world' }, hour.row, season, weather);
}

type Put = (path: string, value: string | number) => void;

function numberRow(knob: Knob & { kind: 'number' }, now: number, own: number, put: Put) {
	const { value, at } = bend(knob, own);
	const read = (t: number) => (knob.whole ? Math.round(value(t)) : value(t));
	const range = { min: 0, max: 1, step: 0.001, value: at(now) };
	const { row } = slider(
		knob.name,
		range,
		(t) => shownAs(read(t), knob.whole),
		(t) => put(knob.path, read(t))
	);
	const input = row.querySelector('input')!;
	const say = () =>
		input.setAttribute('aria-valuetext', shownAs(read(Number(input.value)), knob.whole));
	input.addEventListener('input', say);
	say();
	return row;
}

function rowOf(knob: Knob, now: unknown, own: unknown, put: Put): HTMLElement {
	if (knob.kind === 'number') return numberRow(knob, now as number, own as number, put);
	if (knob.kind === 'words') {
		const options = knob.words.map((value) => ({
			value,
			label: value.charAt(0).toUpperCase() + value.slice(1)
		}));
		const row = choices(knob.name, options, now as string, (v) => put(knob.path, v));
		return el('div', { className: 'library-words' }, el('span', { textContent: knob.name }), row);
	}
	const input = el('input', { type: 'color', value: now as string });
	input.oninput = () => put(knob.path, input.value);
	return el('label', { className: 'library-colour' }, knob.name, input);
}

/** The few sliders of a thing, the die, and the way back to how it stands in the city. */
export function growRows(
	numbers: Numbers | null,
	opened: Opened,
	seeded: boolean,
	changed: () => void,
	again: () => void
): HTMLElement {
	const box = el('div', { className: 'library-grow' });
	const knobs = numbers ? knobsOf(numbers.limits, numbers.own) : [];
	const put: Put = (path, value) => {
		opened.set[path] = value;
		changed();
	};
	const rows = knobs.map((k) => {
		const own = read(numbers!.own, k.path);
		return { kind: k.kind, row: rowOf(k, opened.set[k.path] ?? own, own, put) };
	});
	const few = rows.filter(({ kind }) => kind !== 'words').slice(0, FEW);
	const rest = rows.filter((r) => !few.includes(r));
	box.append(...few.map(({ row }) => row));
	const buttons = el('div', { className: 'library-dice' });
	if (seeded) {
		const roll = el('button', { type: 'button' }, die(), 'Another one');
		roll.onclick = () => {
			opened.seed = rolled(opened.seed);
			changed();
		};
		buttons.append(roll);
	}
	if (knobs.length) {
		const back = el('button', { type: 'button', textContent: 'As it was' });
		back.onclick = () => {
			opened.set = {};
			opened.seed = 1;
			again();
		};
		buttons.append(back);
	}
	if (buttons.childElementCount) box.append(buttons);
	if (rest.length) {
		const more = el('details', {}, el('summary', { textContent: `${rest.length} more` }));
		// A tram has a hundred numbers: their rows are only made once somebody asks for them.
		more.addEventListener('toggle', () => more.append(...rest.map(({ row }) => row)), {
			once: true
		});
		box.append(more);
	}
	return box;
}
