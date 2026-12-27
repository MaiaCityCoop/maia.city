// The line of versions along the bottom, from the first broken one to today's, and the line across
// the picture that parts two of them.
import { el } from '../../ui/dom';
import type { Print, Version } from './thing';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July'].concat([
	'August',
	'September',
	'October',
	'November',
	'December'
]);
const partsOf = (at: string) => at.match(/^(\d{4}-(\d\d)-(\d\d))(?:T(\d\d:\d\d))?/) ?? [];

/** '2026-12-26T21:49Z' as people say it; what was written down in words stays as it is. */
export function when(at: string): string {
	const [, , month, day, time] = partsOf(at);
	if (!month) return at;
	return `${Number(day)} ${MONTHS[Number(month) - 1]}${time ? `, ${time}` : ''}`;
}

/** The last one is today's. If the others are all of one day, their hour says enough. */
export function titlesOf(versions: readonly Version[]): string[] {
	const days = new Set(versions.slice(0, -1).map(({ at }) => partsOf(at)[1]));
	return versions.map(({ at, name }, i) => {
		if (i === versions.length - 1) return 'Today';
		return (days.size === 1 && partsOf(at)[4]) || when(at) || name;
	});
}

/** A piece of the large sheet, as wide as whatever holds it. */
export function printOf({ sheet, x, y, wide, high, all }: Print): HTMLElement {
	const piece = el('span', { className: 'library-piece' });
	const along = (at: number, own: number, of: number) => (of > own ? (at / (of - own)) * 100 : 0);
	piece.style.aspectRatio = `${wide} / ${high}`;
	piece.style.backgroundImage = `url("${sheet}")`;
	piece.style.backgroundSize = `${(all[0] / wide) * 100}% ${(all[1] / high) * 100}%`;
	piece.style.backgroundPosition = `${along(x, wide, all[0])}% ${along(y, high, all[1])}%`;
	return piece;
}

export type Strip = {
	row: HTMLElement;
	mark(name: string): void;
	picture(name: string, address: string): Promise<void>;
};
export function strip(versions: readonly Version[], pick: (version: Version) => void): Strip {
	const row = el('ol', { className: 'library-versions' });
	row.setAttribute('aria-label', 'Versions, the oldest first');
	const titles = titlesOf(versions);
	const buttons = new Map(
		versions.map((version, i) => {
			const stand = el('span', { className: 'library-stand' });
			if (version.print) stand.append(printOf(version.print));
			const button = el(
				'button',
				{ type: 'button', title: version.broke ?? version.says },
				stand,
				el('span', { textContent: titles[i] })
			);
			button.onclick = () => pick(version);
			row.append(el('li', {}, button));
			return [version.name, { button, stand }];
		})
	);
	return {
		row,
		mark(name) {
			for (const [of, { button }] of buttons)
				button.setAttribute('aria-pressed', String(of === name));
			// Only the row itself moves: scrollIntoView would push the whole page on a phone.
			const { button } = buttons.get(name) ?? {};
			if (button) row.scrollLeft = button.offsetLeft - (row.clientWidth - button.offsetWidth) / 2;
		},
		async picture(name, address) {
			const image = el('img', { src: address, alt: '' });
			await image.decode().catch(() => {});
			buttons.get(name)?.stand.replaceChildren(image);
		}
	};
}

/**
 * The line one drags across the picture. A slider for the keyboard and for a screen reader. `free`
 * is the share of the width that nothing covers; the line goes from its one end to the other.
 */
export function divider(free: () => number, moved: (share: number) => void) {
	const line = el('div', { className: 'library-line', tabIndex: 0, hidden: true });
	line.setAttribute('role', 'slider');
	line.setAttribute('aria-label', 'Compare: how much of the older version is shown');
	line.setAttribute('aria-valuemin', '0');
	line.setAttribute('aria-valuemax', '100');
	line.append(el('span'));
	let share = 0.5;
	const set = (to: number) => {
		share = Math.min(Math.max(to, 0), 1);
		line.style.left = `${share * free() * 100}%`;
		line.setAttribute('aria-valuenow', String(Math.round(share * 100)));
	};
	const move = (to: number) => {
		set(to);
		moved(share);
	};
	line.onpointerdown = (e) => {
		line.setPointerCapture(e.pointerId);
		e.preventDefault();
		line.focus();
	};
	line.onpointermove = (e) => {
		if (!line.hasPointerCapture(e.pointerId)) return;
		const { left, width } = line.parentElement!.getBoundingClientRect();
		move((e.clientX - left) / width / free());
	};
	line.onkeydown = (e) => {
		const by = { ArrowLeft: -0.02, ArrowRight: 0.02, PageDown: -0.2, PageUp: 0.2 }[e.key];
		if (by) move(share + by);
		else if (e.key === 'Home') move(0);
		else if (e.key === 'End') move(1);
		else return;
		e.preventDefault();
		e.stopPropagation();
	};
	return { line, set };
}
