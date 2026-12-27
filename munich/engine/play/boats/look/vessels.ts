// A boat with everything that belongs to it: its oars or its pedals and tiller, each put where the
// people aboard have them right now.
import { Matrix4 } from 'three';
import type { Doing } from '../crew/poses';
import { bottomOf, type Kind, PLASTIC } from '../lake/boats';
import { CRANK, TILLER } from '../model/pedalboat';
import { oarMatrix } from '../ride/strokes';
import type { Flotilla } from './flotilla';

export type Vessel = { kind: Kind; body: number; extras: [number, number] };

/** An oar at rest: its handle over the gunwale beside the rowlock, its blade on the bow bench. */
function shipped(side: 1 | -1): Matrix4 {
	const [hx, hy, hz] = [side * 0.83, 0.52, -0.62];
	const [bx, by, bz] = [side * 0.08, 0.215, 1.05];
	const d = Math.hypot(hx - bx, hy - by, hz - bz);
	const x = [(hx - bx) / d, (hy - by) / d, (hz - bz) / d] as const;
	const s = Math.hypot(x[0], x[2]);
	const z = [-x[2] / s, 0, x[0] / s] as const;
	const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
	return new Matrix4().set(
		...[x[0], y[0]!, z[0], hx - x[0] * 0.68],
		...[x[1], y[1]!, z[1], hy - x[1] * 0.68],
		...[x[2], y[2]!, z[2], hz - x[2] * 0.68],
		...([0, 0, 0, 1] as const)
	);
}
const SHIPPED = [shipped(1), shipped(-1)] as const;
const local = new Matrix4();
const turn = new Matrix4();
const all = new Matrix4();

export class Vessels {
	constructor(private readonly flotilla: Flotilla) {}

	/** A boat by its number; for a pedal boat that is its place in PLASTIC. */
	add(kind: Kind, no: number, own: number): Vessel {
		const { flotilla } = this;
		if (kind === 'row') {
			const oar = () => flotilla.add('oar', [0, 0, 0], 0, [0, 0, 0], own);
			const body = flotilla.add('row', bottomOf(no), no, [0, 0, 0], own);
			return { kind, body, extras: [oar(), oar()] };
		}
		const { no: painted, deck, hull } = PLASTIC[no % PLASTIC.length]!;
		const body = flotilla.add('pedal', deck, painted, hull, own);
		return { kind, body, extras: [flotilla.add('cranks'), flotilla.add('tiller')] };
	}

	/** Puts a boat into the lake; without anybody at them its oars lie inside. */
	show(v: Vessel, matrix: Matrix4, far: number, doing?: Doing): void {
		const { flotilla } = this;
		flotilla.put(v.body, matrix, far);
		if (v.kind === 'row') {
			flotilla.cover(matrix);
			for (const i of [0, 1] as const) {
				const at = doing ? oarMatrix(doing.arms[i], i, local) : SHIPPED[i];
				flotilla.put(v.extras[i], all.multiplyMatrices(matrix, at), far);
			}
			return;
		}
		// The bar's left pedal is up at the beginning; pedalling ahead turns its top forward.
		local.makeTranslation(0, CRANK.y, CRANK.z).multiply(turn.makeRotationX(doing?.crank ?? 0.6));
		flotilla.put(v.extras[0], all.multiplyMatrices(matrix, local), far);
		local.makeTranslation(0, TILLER.y, TILLER.z);
		local.multiply(turn.makeRotationY((doing?.rudder ?? 0.2) * 0.5));
		flotilla.put(v.extras[1], all.multiplyMatrices(matrix, local), far);
	}

	hide(v: Vessel): void {
		this.flotilla.hide(v.body);
		for (const id of v.extras) this.flotilla.hide(id);
	}
}
