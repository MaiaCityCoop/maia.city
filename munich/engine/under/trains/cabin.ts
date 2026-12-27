// The inside of a carriage: lining, lamps, seats and poles.
import type { Form, Stuff } from '../form';
import { wideAt, zones } from './body';
import type { Make } from './makes';

const LAMP: Stuff = { colour: [1, 0.97, 0.9], rough: 0.4, glow: 1, inside: 1 };

/** What passengers sit and stand between. */
export function room(m: Make, body: Form): void {
	const back = -m.long / 2;
	const front = m.long / 2 - m.cab;
	const half = 1.34;
	const top = m.ceiling;
	body
		.of(m.ground)
		.quad(
			[half, m.floor, back],
			[-half, m.floor, back],
			[-half, m.floor, front],
			[half, m.floor, front]
		);
	body.of(m.inner);
	body.quad([-0.62, top, back], [0.62, top, back], [0.62, top, front], [-0.62, top, front]);
	for (const s of [-1, 1]) {
		body
			.of(m.inner)
			.quad(
				[s * 0.76, top, back],
				[s * 1.24, top - 0.24, back],
				[s * 1.24, top - 0.24, front],
				[s * 0.76, top, front]
			);
		body
			.of(LAMP)
			.quad(
				[s * 0.62, top + 0.01, back],
				[s * 0.76, top, back],
				[s * 0.76, top, front],
				[s * 0.62, top + 0.01, front]
			);
		body.of(m.pole).bar(
			[
				[s * 0.6, top - 0.28, back + 0.4],
				[s * 0.6, top - 0.28, front - 0.3]
			],
			0.017
		);
	}
	// Inner lining around the panes.
	const [low, high] = m.glass;
	for (const { from, to, kind } of zones(m)) {
		const lining = (y0: number, y1: number) => {
			for (const s of [-1, 1]) {
				const x = (y: number) => s * (wideAt(m.profile, y) - 0.09);
				body
					.of(m.inner)
					.quad([x(y0), y0, from], [x(y0), y0, to], [x(y1), y1, to], [x(y1), y1, from]);
			}
		};
		if (from >= front) continue;
		lining(m.floor, low);
		lining(high, top - 0.2);
		if (kind === 'wall') lining(low, high);
	}
	if (m.cab)
		body
			.of(m.inner)
			.quad(
				[-half, m.floor, front],
				[half, m.floor, front],
				[half, top, front],
				[-half, top, front]
			);
	seats(m, body, front);
}

/** Pairs of seats face each other under every pane; poles stand beside the doors. */
function seats(m: Make, body: Form, front: number): void {
	for (const { from, to, kind } of zones(m)) {
		if (kind !== 'window' || to > front || to - from < 1.1) continue;
		const middle = (from + to) / 2;
		const reach = Math.min((to - from) / 2 + 0.1, 1.02);
		for (const s of [-1, 1])
			for (const dir of [-1, 1]) {
				const z = middle + dir * reach;
				const [x0, x1] = s > 0 ? [0.38, 1.3] : [-1.3, -0.38];
				const y = m.floor;
				body.of(m.seat);
				body.box(
					[x0, y + 0.36, Math.min(z, z - dir * 0.46)],
					[x1, y + 0.46, Math.max(z, z - dir * 0.46)]
				);
				body.box(
					[x0, y + 0.42, Math.min(z, z + dir * 0.07)],
					[x1, y + 1.08, Math.max(z, z + dir * 0.07)]
				);
				body.of(m.pole).bar(
					[
						[s * 0.4, y + 0.5, z],
						[s * 0.4, y + 1.22, z]
					],
					0.014
				);
			}
	}
	for (const d of m.doors)
		for (const s of [-1, 1])
			for (const e of [-1, 1]) {
				const z = d + e * (m.wide / 2 + 0.12);
				if (z > front) continue;
				body.of(m.pole).bar(
					[
						[s * 0.98, m.floor, z],
						[s * 0.94, m.ceiling - 0.05, z]
					],
					0.018
				);
			}
}
