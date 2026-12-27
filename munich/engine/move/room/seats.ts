// The seats of a tram or a bus: a shell for everybody with a cushion of blue cloth, on an arm from
// the wall, two abreast or alone, some of them turned to each other over the wheels.
import type { P3 } from '../../under/form';
import { seat } from '../../under/trains/seat';
import type { Seat } from '../ride';
import { AXLES, RAIL } from './shell';
import { bent, type Plan, S, tube } from './stuff';

/** Metres from the window seat to the one beside it, as in move/fellows.ts. */
const BESIDE = 0.45;
const WIDE = 0.43;
/** From where somebody sits to the plane of the back behind them. */
const REST = 0.21;

/** The hard shell behind the cloth, seen by whoever sits in the next row. */
const SHELL: readonly (readonly [up: number, ahead: number, half: number])[] = [
	[0.34, 0.4, 0.2],
	[0.335, 0.2, 0.21],
	[0.35, 0, 0.215],
	[0.41, -0.07, 0.218],
	[0.55, -0.1, 0.22],
	[0.85, -0.128, 0.22],
	[1.03, -0.142, 0.22],
	[1.1, -0.144, 0.216],
	[1.135, -0.141, 0.202],
	[1.158, -0.128, 0.178],
	[1.166, -0.108, 0.158],
	[1.16, -0.085, 0.146]
];

const cushion = () => seat(WIDE, S.cloth, S.shell);
/** The shoulders of a back are round: how much narrower it is on each side at this height. */
const shoulder = (up: number): number => {
	const over = Math.min(Math.max((up - 1.07) / 0.085, 0), 1);
	return 0.075 * (1 - Math.sqrt(1 - over * over));
};

export function seats(p: Plan): void {
	const cloth = cushion();
	const list = p.cabin.seats.filter((s) => s.sit);
	list.forEach((s, i) => {
		const side = Math.sign(s.at[0]) as 1 | -1;
		const way = s.back ? -1 : 1;
		const middles = [s.at[0]];
		if (!s.single) middles.push(s.at[0] - side * BESIDE);
		for (const x of middles) {
			const z = s.at[2] - way * REST;
			const put = ([a, b, c]: P3): P3 => {
				const across = (a - WIDE / 2) * (1 - shoulder(b) / (WIDE / 2));
				return [x + way * across, p.up + b, z + way * c];
			};
			p.body.add(cloth, put, ([a, b, c]) => [way * a, b, way * c]);
			backOf(p, x, z, way);
		}
		// The bench at the back of a bus stands on its own step (bus.ts).
		if (!p.bus || s.at[2] > p.back + 0.6) mount(p, s, side, way, i % 2 === 0);
	});
	wheels(p);
}

/** Its rim lies flat at the top, where it closes over the cloth. */
const edge = (up: number): number => 1 - Math.min(Math.max((up - 1.05) / 0.1, 0), 1);

function backOf({ body: f, up }: Plan, x: number, z: number, way: number): void {
	const at = (h: number, ahead: number, across: number): P3 => [
		x + across,
		up + h,
		z + way * ahead
	];
	f.of(S.shell).grid(
		SHELL.map(([h, ahead, half]) =>
			[-1, -0.86, -0.4, 0.4, 0.86, 1].map((t) =>
				// Its edges turn forward around the cushion.
				at(h, ahead + (Math.abs(t) > 0.95 ? 0.03 * edge(h) : 0.006 * Math.abs(t)), half * t)
			)
		),
		true
	);
}

/** The arm from the wall, the grip on the corner by the aisle, and now and then a pole above it. */
function mount(p: Plan, s: Seat, side: 1 | -1, way: number, pole: boolean): void {
	const { body: f, up, top, wall } = p;
	const z = s.at[2] - way * REST;
	const inner = s.at[0] - side * ((s.single ? 0 : BESIDE) + WIDE / 2);
	f.of(S.box);
	for (const off of [0.1, 0.3])
		f.bar(
			[
				[side * (wall - 0.01), up + 0.3, z + way * off],
				[inner + side * 0.06, up + 0.335, z + way * off]
			],
			0.022,
			8
		);
	f.box(
		[side * (wall - 0.03), up + 0.2, z + way * 0.04],
		[side * (wall - 0.002), up + 0.4, z + way * 0.36]
	);
	const x = inner - side * 0.004;
	const back = z - way * 0.12;
	f.of(S.pole);
	if (pole) {
		// It stands on the arm of the seat, and runs to the rail if that is over it or to the ceiling.
		const under = Math.abs(Math.abs(x) - RAIL.out) < 0.08;
		const end: P3 = under ? [side * RAIL.out, top - RAIL.down, back] : [x, top - 0.012, back];
		tube(f, [[x, up + 0.34, back], [x, up + 1.5, back], end]);
		const [r, h] = under ? [0.022, 0.022] : [0.034, 0.012];
		f.of(under ? S.grip : S.steel).box(
			[end[0] - r, end[1] - h, back - r],
			[end[0] + r, end[1] + h, back + r]
		);
		if (s.single || side > 0) stop(p, x, up + 1.28, back, -side);
	} else {
		const over: P3[] = [
			[x + side * 0.07, up + 0.9, back],
			[x, up + 0.94, back],
			[x, up + 1.225, back],
			[x + side * 0.3, up + 1.225, back],
			[x + side * 0.3, up + 1.14, back]
		];
		tube(f, bent(over, 0.06), 0.0135);
	}
}

/** The box with the button that asks for a stop: `faces` tells which way it looks across the car. */
export function stop({ body: f }: Plan, x: number, y: number, z: number, faces: number): void {
	const e = faces;
	f.of(S.pole).box([x - 0.024, y - 0.06, z - 0.03], [x + 0.024, y + 0.06, z + 0.03]);
	f.of(S.red);
	const ring = Array.from({ length: 13 }, (_, i): P3 => {
		const a = (i / 12) * Math.PI * 2;
		return [x + e * 0.0245, y - 0.012 + Math.cos(a) * 0.019, z + Math.sin(a) * 0.019];
	});
	const m: P3 = [x + e * 0.031, y - 0.012, z];
	for (let i = 0; i < 12; i++) f.tri(m, ring[i]!, ring[i + 1]!);
}

/** Three upright sides of a box: the one towards the aisle and both ends; the wheel has the fourth. */
function cup(f: Plan['body'], [x0, x1]: Two, [y0, y1]: Two, [z0, z1]: Two): void {
	const wall = (a: readonly [number, number], b: readonly [number, number]) =>
		f.quad([a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]);
	wall([x0, z0], [x0, z1]);
	for (const z of [z0, z1]) wall([x0, z], [x1, z]);
}
type Two = readonly [number, number];

/** The housings over the wheels: in a tram under the seats that look at each other. */
function wheels({ body: f, up, wall, cabin, bus }: Plan): void {
	const at = bus ? AXLES : [0.925, -0.925].map((z) => ({ z, half: 0.29, high: 0.31, inner: 0 }));
	for (const { z, half, high, inner } of at)
		for (const s of [1, -1]) {
			const single = cabin.seats.some((q) => q.sit && q.single && Math.sign(q.at[0]) === s);
			f.of(S.box);
			const [x0, x1] = [s * (inner || (single ? 0.52 : 0.34)), s * (wall - 0.01)];
			const round = 0.05;
			cup(f, [x0, x1], [up, up + high - round], [z - half, z + half]);
			const lid = [
				[0, -round],
				[round * 0.3, -round * 0.3],
				[round, 0]
			] as const;
			f.grid(
				[...lid, [Math.abs(x1 - x0), 0] as const].map(([a, b]) =>
					[-half, half].map((d): P3 => [x0 + s * a, up + high + b, z + d])
				),
				true
			);
			for (const d of [-half, half])
				f.quad(
					[x0 + s * round, up + high, z + d],
					[x1, up + high, z + d],
					[x1, up + high - round, z + d],
					[x0, up + high - round, z + d]
				);
			if (!bus) continue;
			// The street looks into the arch from the other side: there it is black.
			const [in_, out] = [half - 0.008, up + high - 0.012];
			f.of(S.outerDark);
			cup(f, [x0 + s * 0.012, x1 + s * 0.02], [up - 0.1, out], [z - in_, z + in_]);
			f.box([x0 + s * 0.012, out - 0.004, z - in_], [x1 + s * 0.02, out, z + in_]);
		}
}
