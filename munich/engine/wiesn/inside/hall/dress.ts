// What makes a hall this one's: shields with bows, flags and rings of fir on the columns, letters
// of the blocks, the name over the doors, ways out, extinguishers, a banner before the band.
import { Color } from 'three';
import { ceilingAt } from '../hull';
import { GALLERY, type Hall } from '../plan';
import { Loam, type V3 } from './clay';
import { garland, hanging } from './green';
import { bulb } from './hanging';
import { letterSign, nameOf, shieldOf, signPane, wayOut } from './signs';
import { at, type Stock } from './stock';

/** The dress of one column, in its own metres: shields to both sides of the nave's edge. */
function column(h: Hall, n: number, fine: 0 | 1 | 2): Loam {
	const c = new Loam();
	const { look, tent, nave } = h;
	const wide = look.frame === 'steel' ? 0.14 : 0.19;
	const top = Math.min(ceilingAt(tent, look, nave * 1.002) - 1.1, 6.2);
	const kind = look.drape === 'hops' ? 'hops' : 'fir';
	const ring = (y: number, r: number, thick: number) => {
		const line = Array.from({ length: 11 }, (_, i): V3 => {
			const a = (i / 10) * Math.PI * 2;
			return [Math.cos(a) * r, y, Math.sin(a) * r];
		});
		garland(c, kind, line, thick, fine);
		for (let k = 0; k < 10; k++) {
			const a = (k / 10) * Math.PI * 2;
			bulb(c, [Math.cos(a) * (r + thick), y - thick * 0.9, Math.sin(a) * (r + thick)], 0.028);
		}
	};
	ring(top, 0.52, 0.12);
	ring(top - 0.75, 0.4, 0.09);
	for (const s of [-1, 1]) {
		const z = s * (wide + 0.02);
		const face = s > 0 ? 0 : Math.PI;
		signPane(c, shieldOf(n * 2 + (s > 0 ? 0 : 1)), [0, 3.55, z + s * 0.02], 0.92, face, 0.12);
		// A bow of ribbon under it.
		for (const u of [-1, 1]) {
			c.of(look.paint, 'ribbon');
			c.quad(
				[0, 3.02, z + s * 0.05],
				[u * 0.24, 3.1, z + s * 0.07],
				[u * 0.24, 2.9, z + s * 0.07],
				[0, 2.98, z + s * 0.05]
			);
			c.quad(
				[u * 0.02, 3, z + s * 0.05],
				[u * 0.09, 3, z + s * 0.05],
				[u * 0.17, 2.52, z + s * 0.06],
				[u * 0.07, 2.5, z + s * 0.06]
			);
		}
		// A flag above, hung by its upper edge.
		c.of(look.kind === 'hops' ? 0xd8a91e : look.paint, 'lozenge').pane(
			[-0.3, 4.2, z],
			[0.3, 4.2, z],
			[0.3, 5, z],
			[-0.3, 5, z],
			[0, 0],
			[0.6, 0.8]
		);
		c.tri([-0.3, 4.2, z], [0, 3.98, z], [0.3, 4.2, z]);
	}
	// Towards the aisles a green board with the letter of the block.
	for (const s of [-1, 1])
		signPane(c, letterSign(n), [s * (wide + 0.03), 2.3, 0], 0.42, (s * Math.PI) / 2, 0.25);
	return c;
}

/** Signs on the walls, and what the fire brigade asks for. */
function walls(h: Hall): Loam {
	const c = new Loam();
	const { room, doors, half, nave, look } = h;
	const z = room.z1 - 0.09;
	const out = Math.PI;
	signPane(c, nameOf(h.tent.name), [0, 7.35, z], 0.95, out, 0.5);
	c.of(look.wood, 'timber').box(
		[0, 7.35, z + 0.03],
		[0.95 * nameOf(h.tent.name).shape + 0.3, 1.2, 0.05]
	);
	front(h, c, z);
	signPane(c, nameOf('Pfiat euch'), [0, 5.05, z - 0.05], 0.36, out, 0.3);
	for (const d of doors) {
		signPane(c, wayOut(), [d.x + (d.x ? 0 : 2.2), d.high + 0.42, z - 0.12], 0.3, out, 0, 0.75);
		for (const s of [-1, 1]) {
			const x = d.x + s * (d.wide / 2 + 0.55);
			extinguisher(c, [x, 0.62, z - 0.06]);
		}
	}
	const back = h.room.z0 + 0.06;
	for (const s of [-1, 1]) {
		const x = s * (nave + 4.2);
		signPane(c, wayOut(), [x, 2.32, back + 0.03], 0.24, 0, 0, 0.75);
		signPane(c, nameOf('Balkon'), [s * (nave + 1.5), GALLERY.y + 1.6, back - 5.6], 0.32, 0, 0.3);
		extinguisher(c, [s * (nave + 5.2), 0.62, back + 0.08]);
		// Beside the front stairs: the cloakroom.
		signPane(
			c,
			nameOf('Garderobe'),
			[s * (half - 1.9), 2.3, h.stairs[0]!.foot + 1.02],
			0.3,
			0,
			0.3
		);
	}
	return c;
}
/** The wall over the doors: long flags, garlands from nail to nail, a wreath with a shield. */
function front(h: Hall, c: Loam, z: number): void {
	const { look, nave, doors } = h;
	const kind = look.drape === 'hops' ? 'hops' : 'fir';
	const flags = [0.36, 0.5, 0.86].flatMap((t) => [-t * nave, t * nave]);
	flags.forEach((x, i) => {
		const long = i < 4 ? 2.6 : 1.9;
		const top = Math.min(i < 4 ? 9.5 : 8.6, ceilingAt(h.tent, look, Math.abs(x) + 0.6) - 0.35);
		const [a, b] = [x + 0.42, x - 0.42];
		c.of(0x6b4a28, 'timber').beam([a + 0.08, top, z - 0.06], [b - 0.08, top, z - 0.06], 0.05, 0.05);
		c.of(i % 4 < 2 ? look.paint : 0xc9962a, 'lozenge').pane(
			[a, top - long, z - 0.05],
			[b, top - long, z - 0.05],
			[b, top, z - 0.05],
			[a, top, z - 0.05],
			[0, 0],
			[0.84, long]
		);
		c.tri([a, top - long, z - 0.05], [x, top - long - 0.34, z - 0.05], [b, top - long, z - 0.05]);
	});
	const nails = [-0.94, -0.62, -0.31, 0, 0.31, 0.62, 0.94].map((t) => t * nave);
	for (let i = 1; i < nails.length; i++)
		garland(
			c,
			kind,
			hanging([nails[i - 1]!, 5.25, z - 0.12], [nails[i]!, 5.25, z - 0.12], 0.5, 10),
			0.12,
			1
		);
	for (const x of nails) {
		c.of(look.paint, 'ribbon');
		for (const u of [-1, 1])
			c.quad(
				[x, 5.2, z - 0.26],
				[x + u * 0.3, 5.34, z - 0.28],
				[x + u * 0.3, 5.06, z - 0.28],
				[x, 5.14, z - 0.26]
			);
	}
	const [, small] = doors;
	for (const s of [-1, 1]) {
		const x = s * (Math.abs(small!.x) + 3.6);
		const ring = Array.from({ length: 15 }, (_, i): V3 => {
			const a = (i / 14) * Math.PI * 2;
			return [x + Math.cos(a) * 0.85, 2.35 + Math.sin(a) * 0.85, z - 0.08];
		});
		garland(c, kind, ring, 0.15, 1);
		signPane(c, shieldOf(s > 0 ? 2 : 5), [x, 2.35, z - 0.05], 1.4, Math.PI, 0.2);
	}
}
function extinguisher(c: Loam, [x, y, z]: V3): void {
	c.of(0xb81c16).turned(
		[x, y, z],
		[
			[0.02, 0],
			[0.078, 0.02],
			[0.08, 0.4],
			[0.03, 0.48]
		],
		12
	);
	c.of(0x18181a).box([x, y + 0.52, z], [0.09, 0.06, 0.05]);
	c.tube(
		[
			[x + 0.03, y + 0.5, z],
			[x + 0.11, y + 0.42, z],
			[x + 0.09, y + 0.16, z]
		],
		0.012,
		5
	);
	c.of(0xc4201a).box([x, y + 0.95, z + 0.05], [0.2, 0.2, 0.01]);
}

/** A curved banner over the nave before the bandstand, painted with a greeting. */
function banner(h: Hall): Loam {
	const c = new Loam();
	const { tent, look } = h;
	const s = nameOf('Griaß Gott beinand');
	const high = 0.95;
	const long = high * s.shape;
	const n = 16;
	const y = ceilingAt(tent, look, 0) - 3.4;
	const point = (t: number, up: number): V3 => {
		const u = t * 2 - 1;
		return [(u * long) / 2, y + up - u * u * 1.5, 0.25 * u * u];
	};
	for (let i = 0; i < n; i++) {
		const [a, b] = [i / n, (i + 1) / n];
		c.of(0x660000, 'sign').pane(
			point(a, 0),
			point(b, 0),
			point(b, high),
			point(a, high),
			[s.u + s.w * a, s.v],
			[s.w / n, s.h]
		);
		const behind = ([x, y, z]: V3): V3 => [x, y, z - 0.03];
		c.of(0xe9dcb8).quad(
			behind(point(b, 0)),
			behind(point(a, 0)),
			behind(point(a, high)),
			behind(point(b, high))
		);
		for (const e of [0, high]) c.of(0xc9973a, 'brass').beam(point(a, e), point(b, e), 0.05, 0.06);
	}
	for (const t of [0.12, 0.88]) {
		const p = point(t, high);
		c.of(0x25231f, 'steel').tube([p, [p[0], ceilingAt(tent, look, p[0]), p[2]]], 0.01, 3);
	}
	return c;
}

/** A flag on a pole that leans out from the rail of a balcony, towards -x. */
function flag(h: Hall, n: number): Loam {
	const c = new Loam();
	const [foot, tip]: V3[] = [
		[0.05, 0, 0],
		[-1.15, 1.5, 0]
	];
	c.of(0xd9c9a2, 'timber').beam(foot!, tip!, 0.035, 0.035);
	c.of(0xc9973a, 'brass').turned(
		[tip![0], tip![1], 0],
		[
			[0.03, 0],
			[0.045, 0.05],
			[0.01, 0.12]
		],
		8
	);
	const hue = [h.look.paint, 0xd9a92c, 0x2f6fa8][n]!;
	const long = 1.35;
	const strips = 6;
	// The cloth hangs from the pole in soft folds.
	const at2 = (i: number, down: number): V3 => {
		const t = i / strips;
		return [-0.32 - 0.78 * t, 0.46 + 0.98 * t - down, 0.05 * Math.sin(i * 2.1) * (0.4 + down)];
	};
	c.of(hue, n === 1 ? 'flag' : 'lozenge');
	for (let i = 0; i < strips; i++)
		for (let k = 0; k < 2; k++) {
			const [a, b] = [(k * long) / 2, ((k + 1) * long) / 2];
			c.pane(at2(i, b), at2(i + 1, b), at2(i + 1, a), at2(i, a), [i * 0.13, -b], [0.13, long / 2]);
		}
	return c;
}

export function* dress(h: Hall, stock: Stock): Generator<void> {
	const { ribs, room, nave, band } = h;
	const kinds = [0, 1, 2, 3].map((n) =>
		stock.kind(
			{ shape: column(h, n, 2), until: 10 },
			{ shape: column(h, n, 1), until: 28 },
			{ shape: column(h, n, 0), until: 1e6 }
		)
	);
	yield;
	const inner = ribs.filter((z) => z < room.z1 - 1 && z > room.z0 + 0.5);
	inner.forEach((z, i) => {
		for (const s of [-1, 1])
			stock.put(kinds[(i + (s > 0 ? 2 : 0)) % 4]!, at(s * nave, 0, z), new Color(1, 1, 1));
	});
	const flags = [0, 1, 2].map((n) => stock.kind({ shape: flag(h, n), until: 70 }));
	const [low] = h.balconies;
	inner.forEach((z, i) => {
		if (z > low!.z1 - 1 || z < low!.z0 + 1) return;
		for (const s of [-1, 1])
			stock.put(
				flags[(i + (s > 0 ? 1 : 0)) % 3]!,
				at(s * h.edge, GALLERY.y + GALLERY.rail - 0.1, z - 1.2, s > 0 ? 0 : Math.PI)
			);
	});
	stock.set(walls(h));
	yield;
	const before = band.z + band.pit + 4;
	if (before < room.z1 - 8)
		stock.put(stock.kind({ shape: banner(h), until: 1e6 }), at(0, 0, before));
}
