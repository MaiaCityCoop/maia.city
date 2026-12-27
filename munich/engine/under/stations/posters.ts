// Billboards on the walls behind the tracks, four motifs drawn for this city and copied from
// nowhere. They stand between the signs with the station's name, so a wait has something to read.
import { Mesh } from 'three';
import type { RoomKit } from '../../rooms/contract';
import { block, joined, Sheet } from '../../rooms/shapes';
import type { Ways } from '../data';
import { FONT } from '../trains/sheet';
import type { Built } from './plain';
import { behind, lettered, plate } from './signs';

/** The usual large format, 3.56 by 2.52 metres, and pixels of one motif. */
const [LONG, HIGH] = [3.56, 2.52];
const [WIDE, TALL] = [512, 362];
const FOOT = 0.42;
/** As the names: every 23 metres, but half-way between two of them. */
const EVERY = 23;

type Paint = CanvasRenderingContext2D;

const words = (c: Paint, text: string, x: number, y: number, size: number, ink: string) => {
	c.fillStyle = ink;
	c.textAlign = 'left';
	c.textBaseline = 'alphabetic';
	c.font = `bold ${size}px ${FONT}`;
	c.fillText(text, x, y);
};

/** The river in the evening, with the mountains one sees when the south wind blows. */
function river(c: Paint): void {
	const sky = c.createLinearGradient(0, 0, 0, TALL);
	sky.addColorStop(0, '#27406b');
	sky.addColorStop(0.45, '#d98a62');
	sky.addColorStop(0.6, '#f0c48e');
	c.fillStyle = sky;
	c.fillRect(0, 0, WIDE, TALL);
	for (const [y, tall, ink] of [
		[205, 46, '#7d7f9b'],
		[222, 26, '#4f5a72']
	] as const) {
		c.fillStyle = ink;
		c.beginPath();
		c.moveTo(0, TALL);
		for (let x = 0; x <= WIDE; x += 8)
			c.lineTo(x, y - tall * Math.abs(Math.sin(x * 0.019 + tall) * Math.sin(x * 0.047)));
		c.lineTo(WIDE, TALL);
		c.fill();
	}
	c.fillStyle = '#d9a37c';
	c.beginPath();
	c.moveTo(250, 226);
	c.bezierCurveTo(300, 270, 120, 290, 60, TALL);
	c.lineTo(400, TALL);
	c.bezierCurveTo(330, 300, 330, 262, 262, 226);
	c.fill();
	words(c, 'Heute Abend: Isar.', 28, 62, 40, '#fff4e4');
}

/** Tulips on a market stall, seen from above. */
function market(c: Paint): void {
	c.fillStyle = '#f3efe4';
	c.fillRect(0, 0, WIDE, TALL);
	const inks = ['#d8402f', '#f0b429', '#e77fa0', '#f6f0e0', '#8c2f55'];
	for (let i = 0; i < 90; i++) {
		const [x, y] = [((i * 137.5) % 520) - 4, 120 + ((i * 71.3) % 250)];
		c.fillStyle = '#4c7a3a';
		c.beginPath();
		c.ellipse(x + 9, y + 8, 20, 6, i, 0, Math.PI * 2);
		c.fill();
		c.fillStyle = inks[i % inks.length]!;
		for (let k = 0; k < 3; k++) {
			c.beginPath();
			c.ellipse(x, y, 13, 6, i + (k * Math.PI) / 3, 0, Math.PI * 2);
			c.fill();
		}
	}
	c.fillStyle = '#f3efe4';
	c.fillRect(0, 0, WIDE, 96);
	words(c, 'Um sechs sind sie noch nass.', 26, 62, 33, '#23402c');
}

/** Only a question. */
function question(c: Paint): void {
	c.fillStyle = '#f2c200';
	c.fillRect(0, 0, WIDE, TALL);
	words(c, 'Wen hast du', 34, 120, 62, '#16181c');
	words(c, 'heute gegrüßt?', 34, 192, 62, '#16181c');
	c.fillStyle = '#16181c';
	c.fillRect(34, 300, 92, 10);
}

/** A concert as circles that overlap. */
function concert(c: Paint): void {
	c.fillStyle = '#12233f';
	c.fillRect(0, 0, WIDE, TALL);
	c.globalAlpha = 0.72;
	['#e4572e', '#f3a712', '#a8c686', '#669bbc', '#f0ead6'].forEach((ink, i) => {
		c.fillStyle = ink;
		c.beginPath();
		c.arc(150 + i * 74, 150 + Math.sin(i * 1.9) * 44, 72 - i * 7, 0, Math.PI * 2);
		c.fill();
	});
	c.globalAlpha = 1;
	words(c, 'Zwölf Geigen, ein Hof, kein Dach', 28, 318, 28, '#f0ead6');
}

const MOTIFS = [river, question, market, concert];

export function posters(kit: RoomKit, b: Built, ways: Ways): void {
	const hall = ways.halls.find((h) => h.place === b.floor.halls[0]);
	const high = Math.min(...b.floor.cells.filter((c) => c.kind === 'hall').map((c) => c.high));
	const places = behind(b, LONG, EVERY, EVERY / 2);
	if (!hall || !places.length) return;
	// Every station begins with another motif.
	const first = hall.title.length;
	const top = Math.min(FOOT + HIGH, high - 0.2);
	const [sheet, frames] = [new Sheet(), []] as [Sheet, ReturnType<typeof block>[]];
	places.forEach(([l, r], i) => {
		const k = (first + i * 3) % MOTIFS.length;
		plate(sheet, l, r, [FOOT, top], [k / MOTIFS.length, (k + 1) / MOTIFS.length]);
		const turn = Math.atan2(l[1] - r[1], r[0] - l[0]);
		const [x, z] = [(l[0] + r[0]) / 2, (l[1] + r[1]) / 2];
		for (const y of [FOOT - 0.03, top + 0.03])
			frames.push(
				block([0, -0.03, 0], [LONG + 0.12, 0.06, 0.07])
					.rotateY(turn)
					.translate(x, y, z)
			);
		for (const [px, pz] of [l, r])
			frames.push(
				block([0, 0, 0], [0.06, top - FOOT, 0.07])
					.rotateY(turn)
					.translate(px, FOOT, pz)
			);
	});
	const map = lettered(WIDE * MOTIFS.length, TALL, (c) =>
		MOTIFS.forEach((paint, k) => {
			c.save();
			c.translate(k * WIDE, 0);
			c.beginPath();
			c.rect(0, 0, WIDE, TALL);
			c.clip();
			paint(c);
			c.restore();
		})
	);
	kit.add(
		new Mesh(sheet.geometry(), kit.surface({ colour: [0.86, 0.86, 0.86], rough: 0.5, map })),
		{
			bakes: false
		}
	);
	kit.add(
		new Mesh(joined(frames), kit.surface({ colour: [0.42, 0.42, 0.42], rough: 0.4, metal: 0.8 })),
		{ bakes: false }
	);
}
