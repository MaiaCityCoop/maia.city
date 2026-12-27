// What hangs under the ceiling: lamps in two rows down the nave and one in every bay beside it, a
// great wreath over the band and smaller ones along the ridge, garlands from column to column.
import { ceilingAt } from './hull';
import { GALLERY, type Hall, type Hung } from './measure';

export function hang({ tent, look, ribs, nave, edge, band, room, balconies }: Hall): Hung[] {
	const out: Hung[] = [];
	const under = (x: number) => ceilingAt(tent, look, x);
	const inside = ribs.filter((z) => z < room.z1 - 1 && z > room.z0 + 0.5);
	const [low, mid] = [balconies[0]!, (edge + 1.2 + nave) / 2];
	// Under a sky hang stars; elsewhere wheels, lanterns and globes, or wreaths with lamps in them.
	const stars = look.lamp === 'star';
	inside.forEach((z, i) => {
		const next = inside[i + 1];
		if (look.bulbs) out.push({ kind: 'bulbs', at: [0, under(0) - 0.35, z], half: nave });
		for (const side of [-1, 1]) {
			const x = side * nave;
			const y = under(x * 1.01) - 0.35;
			const row = side * nave * 0.52;
			if (stars)
				out.push({ kind: 'star', at: [row * (i % 2 ? 1.3 : 0.7), under(row) - 1.2, z], r: 0.8 });
			else if (i % 2 && look.drape === 'hops')
				out.push({ kind: 'wreath', at: [row, under(row) - 1.9, z], r: 1.4 });
			else if (i % 2) out.push({ kind: 'lamp', at: [row, under(row) - 1.7, z] });
			out.push({ kind: 'small', at: [side * mid, under(mid) - 0.8, z] });
			if (z < low.z1 && z > low.z0) {
				const gang = side * (edge + 2.45 + GALLERY.gang / 2);
				out.push({ kind: 'small', at: [gang, GALLERY.y - GALLERY.thick - 0.35, z] });
				out.push({ kind: 'small', at: [gang, under(gang) - 0.25, z] });
			}
			if (next !== undefined)
				out.push({ kind: 'rope', at: [x, y, z], to: [x, y, next], sag: 0.55 });
			// From the columns up to the middle of the ridge.
			if (!look.bulbs)
				out.push({ kind: 'rope', at: [x, y, z], to: [0, under(0) - 0.5, z], sag: 0.7 });
		}
		if (i % 2 === 0 && Math.abs(z - band.z) > 5)
			out.push({ kind: stars ? 'star' : 'wreath', at: [0, under(0) - 1.9, z], r: 1.2 });
	});
	if (band.over === 'open') return out;
	const over = Math.max(under(0) - 2.4, band.y + 3.6);
	out.push({ kind: 'wreath', at: [0, over, band.z], r: Math.min(band.r * 0.62, 2.6) });
	return out;
}
