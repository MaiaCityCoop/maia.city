// What the walker's hands do at a table: the right one round the handle of the glass wherever that
// is, the left one flat on the boards; both flat while there is nothing to drink yet.
import { grasp, type Manner, MANNERS, put } from '../../guest/body/manners';
import { TABLE } from '../inside/measure';
import { MUG } from '../inside/life/mug';
import { glassAt, newGlass } from './gesture';
import { tab } from './tab';

const glass = newGlass();
/** From the wall of the glass to the middle of its handle's bow. */
const BOW = MUG.r + MUG.handle - 0.004;
const UP = 0.1;

/** `Manner` counts to the left, up and ahead: the other way round in two of three. */
const bench: Manner = (d, place, p, time, feet) => {
	const [, up, ahead] = place.at;
	put(feet[0], -0.12, up, ahead + 0.24);
	put(feet[1], 0.12, up, ahead + 0.2);
	d.sits!.feet = feet;
	const board = TABLE.high + 0.001;
	grasp(d.hands[1], 'rest', 71, [0.17, board, 0.43], [0, 1, 0]);
	const mine = tab.cup && p.ride.id === idOf();
	if (!mine || !glassAt(tab, time, glass) || !glass.held) {
		grasp(d.hands[0], 'rest', 72, [-0.19, board, 0.42], [0, 1, 0]);
		return;
	}
	const { foot, tip, handle } = glass;
	const [c, s] = [Math.cos(tip), Math.sin(tip)];
	const right = foot[0] + handle[0] * BOW;
	const y = foot[1] + c * UP;
	const back = foot[2] + s * UP + handle[2] * BOW;
	grasp(d.hands[0], 'hold', 73, [-right, y, -back], [0, c, -s], 0.0095);
};
function idOf(): string {
	const { hall, place } = tab.cup!;
	return `bench ${hall.n} ${place.table} ${place.bench} ${place.seat}`;
}
MANNERS.bench ??= bench;
