// Trams and underground trains. The motor's hum is made of whole multiples of the wheel's turns, so
// it climbs with the speed; the wheels hiss on the rails and knock at joints, axle after axle; and
// a train below is first a trembling in the ground and only then a sound.
import type { Pen, Tools } from '../tools';
import type { Voice } from './case';

/** Hertz of the motor's field for each metre a second, the axles, metres between joints. */
type Make = { field: number; set: number[]; every: number; chime: number; deep: number };

/** Wheels that knock at the joints of the rails, axle after axle. */
export function tracks(k: Tools) {
	const { chance, clear, ping, puff, ink } = k;
	const axles = (sections: number, apart: number, bogie: number) =>
		Array.from(
			{ length: sections * 2 },
			(_, i) => (i >> 1) * apart + apart / 2 + (i & 1 ? bogie / 2 : -bogie / 2)
		);
	const knock = (pen: Pen, moment: number, seed: number, h: number) => {
		clear();
		ping(66 + 14 * chance(seed, 101), 0.03, 1.1);
		ping(142, 0.018, 0.7);
		ping(470 + 90 * chance(seed, 102), 0.012, 0.6);
		ping(1120 + 160 * chance(seed, 103), 0.013, 0.55 * chance(seed, 104));
		ping(2350 + 300 * chance(seed, 105), 0.008, 0.4 * chance(seed, 106));
		puff([600, 5000], 0.0005, 0.005, 0.3, seed);
		ink(pen, moment, h);
	};
	/** Every axle that passes a joint while the train runs from `s0` to `s1`. */
	const joints = (
		pen: Pen,
		at: number,
		n: number,
		way: readonly number[],
		set: number[],
		every: number,
		h: number
	) => {
		const [s0, s1] = way as [number, number];
		if (s1 <= s0 || s1 - s0 > 2) return;
		for (const [a, back] of set.entries()) {
			const j = Math.ceil((s0 - back) / every - 0.6);
			for (let i = j; i <= j + 1; i++) {
				const place = (i + 0.7 * (chance(i, 107) - 0.5)) * every + back;
				if (place < s0 || place >= s1) continue;
				const deep = 0.25 + chance(i, 108) ** 2;
				knock(pen, at + Math.floor(((place - s0) / (s1 - s0)) * n), i * 16 + a, h * deep);
			}
		}
	};
	return { axles, joints };
}

/** What a train says: its doors, its warning, its gong. */
export function signals(k: Tools) {
	const { chance, clear, ping, puff, ink, rate } = k;
	const doorsOpen = (pen: Pen, at: number, id: number) => {
		clear();
		puff([1100, 7000], 0.012, 0.07, 0.24, id);
		puff([260, 620], 0.12, 0.3, 0.13, id + 1, 0.08);
		ping(88, 0.03, 0.14, 0.95);
		ping(205, 0.02, 0.13, 0.95);
		for (const late of [0, 0.06, 0.15]) ink(pen, at + Math.floor(late * rate), 0.34);
	};
	const doorsShut = (pen: Pen, at: number, id: number, hz: number) => {
		clear();
		for (const when of [0, 0.24, 0.48])
			for (const [part, h] of [
				[1, 0.2],
				[2, 0.07],
				[3, 0.05]
			] as const)
				for (let i = 0; i < 4; i++)
					ping(hz * part, 0.011, h * (0.8 + 0.3 * chance(id + i, 111)), when + i * 0.016);
		puff([240, 600], 0.1, 0.3, 0.14, id + 2, 0.45);
		for (const when of [1.16, 1.23]) {
			ping(74, 0.03, 0.16, when);
			ping(190, 0.02, 0.15, when);
			puff([400, 3000], 0.002, 0.015, 0.1, id + 3, when);
		}
		for (const late of [0, 0.03, 0.11]) ink(pen, at + Math.floor(late * rate), 0.34);
	};
	/** The driver's foot on the gong: a bowl of bronze, struck twice. */
	const gong = (pen: Pen, at: number, id: number) => {
		clear();
		const hz = 830 + 120 * chance(id, 109);
		for (const [when, h] of [
			[0, 1],
			[0.27, 0.85]
		] as const) {
			for (const [part, long, g] of [
				[1, 0.27, 0.5],
				[1.006, 0.25, 0.4],
				[2.36, 0.2, 0.5],
				[2.38, 0.18, 0.3],
				[4.21, 0.11, 0.35],
				[6.5, 0.06, 0.25]
			] as const)
				ping(hz * part, long, 0.3 * g * h, when);
			puff([2000, 9000], 0.0003, 0.002, 0.15 * h, id, when);
		}
		ink(pen, at, 0.9);
	};
	return { doorsOpen, doorsShut, gong };
}

/** The hum of the motors: whole multiples of their field, which turns with the wheels. */
export function fields(k: Tools) {
	const { chance, wander, tone, rate } = k;
	/** Parts of the hum: multiples of the motor's field, and how strong each is. */
	const HUM = [
		[1, 0.5],
		[2, 1],
		[3, 0.45],
		[6, 0.6],
		[9.52, 0.42],
		[12, 0.2]
	] as const;
	/**
	 * Adds it to the sheet. The field has `turned` so many times and turns `step` more with each
	 * sample; it trembles around where the way puts it, instead of straying from there.
	 */
	const hum = (
		id: number,
		[at, n]: readonly [number, number],
		[turned, step]: readonly [number, number],
		height: number
	) => {
		const t = at / rate;
		const own = chance(id, 110);
		const shake = (0.0015 * step * rate) / 23;
		const angle = (i: number) =>
			6.2832 * (turned + step * i + own + shake * wander((t + i / rate) * 23, id));
		for (let i = 0; i < n; i += 64) {
			const to = Math.min(i + 64, n);
			const [a, b] = [angle(i), angle(to)];
			for (const [m, [part, h]] of HUM.entries()) {
				const high = 0.16 * h * height * (0.65 + 0.5 * wander(t * 1.7, id + m));
				tone(i, to, a * part, b * part, high);
				// Two motors whose wheels are not worn alike beat against each other.
				tone(i, to, a * part * 1.0041 + 2, b * part * 1.0041 + 2, 0.7 * high);
			}
		}
	};
	return { hum };
}

/** The hum, the hiss of the wheels, brakes and bends, and the ground that trembles. */
export function running(k: Tools & ReturnType<typeof fields>) {
	const { white, wander, filter, hum, rate } = k;
	const newRunning = (id: number, make: Make) => {
		const f = {
			wheel: filter(760, 0.45),
			steel: filter(2200, 0.6),
			fan: filter(480, 0.5),
			groan: filter(420, 1.2),
			squeal: filter(6000, 0.5),
			earth: filter(41, 1.6),
			floor: filter(63, 2.2),
			push: filter(210, 0.6)
		};
		let turn = Number.NaN;
		/**
		 * The motor's field turns with the wheels, so how far it has turned follows from the way along
		 * the rails: whoever begins to listen later hears the same wave. Pictures come unevenly, so
		 * the way only corrects, and by a hundredth at most, what the speed says.
		 */
		const pulled = (p: Float64Array, n: number, step: number) => {
			const from = make.field * p[9]! - step * n;
			if (!(Math.abs(from - turn) < 2000)) turn = from;
			return step + Math.min(Math.max((from - turn) / (0.5 * rate), -0.01 * step), 0.01 * step);
		};
		/** The hum, the wheels and all that goes on for as long as the train is there. */
		const running = (at: number, n: number, p: Float64Array, v: number) => {
			const wave = k.sheet.wave;
			const t = at / rate;
			const step = pulled(p, n, (make.field * v) / rate);
			const pull = Math.min(Math.abs(p[1]!), 1.3);
			const roll = (v / 8.3) ** 1.35;
			const loud = Math.min(v / 1.5, 1) * (0.1 + 0.3 * pull) * (1.1 - 0.5 * Math.min(v / 16, 1));
			const curve =
				Math.max(p[3]!, 0) * Math.min(v / 3, 1) * Math.max(wander(t * 1.4, id + 9) + 0.35, 0);
			const groans = p[1]! < -0.25 && v < 2.6 ? (1 - v / 2.6) * Math.min(v / 0.25, 1) * 0.5 : 0;
			const turned = turn;
			for (let i = 0; i < n; i++) {
				const s = t + i / rate;
				const x = white(at + i, 320 + (id % 83));
				turn += step;
				let y =
					roll * (f.wheel.run(x).band * 1.75 + f.steel.run(x).band * 0.95) +
					0.11 * f.fan.run(x).band;
				if (groans) {
					// It sticks and slips 150 times a second, and 45 times more in every metre.
					const slip = 150 * s + (45 * turn) / make.field + 3.3 * wander(s * 5, id + 2);
					y += groans * f.groan.run(2 * (slip - Math.floor(slip)) - 1 + 0.5 * x).band;
				}
				if (curve > 0.01) {
					const w = 6.2832 * (2350 * s + 45 * wander(s * 3.1, id + 4)) + 0.8 * wander(s * 700, id);
					y +=
						curve * 0.45 * (Math.sin(w) + 0.5 * Math.sin(w * 1.53) + 0.25 * f.squeal.run(x).band);
				}
				if (make.deep) {
					const far = make.deep * (v / 15) ** 1.2;
					const heavy = 0.6 + 0.7 * Math.abs(wander(turn / make.field / 7, id + 6));
					y +=
						far *
						heavy *
						(14 * f.earth.run(x).band + 9 * f.floor.run(x).band + 2.4 * f.push.run(x).band);
				}
				wave[i] = y;
			}
			hum(id, [at, n], [turned, step], loud);
		};
		return running;
	};
	return { newRunning };
}

export function rail(
	k: Tools & ReturnType<typeof tracks> & ReturnType<typeof signals> & ReturnType<typeof running>
) {
	const { chance, clear, ink, axles, joints, doorsOpen, doorsShut, gong, newRunning } = k;
	const TRAM = axles(4, 9.2, 1.85);
	const TRAIN = axles(6, 18.4, 2.1);
	const newTrain = (id: number, make: Make): Voice => {
		const running = newRunning(id, make);
		return {
			play(pen, at, n, p) {
				const v = Math.max((p[0]! + p[5]!) / 2, 0);
				clear();
				k.sheet.long = n;
				running(at, n, p, v);
				ink(pen, at);
				joints(pen, at, n, [p[4]!, p[9]!], make.set, make.every, 1.1 * (v / 8.3) ** 1.1);
				const [was, now] = [p[2]!, p[7]!];
				if (was < 0.5 && now >= 0.5) doorsOpen(pen, at, id);
				if (was > 0.985 && now <= 0.985) doorsShut(pen, at, id, make.chime);
				if (was > 0.02 && now <= 0.02 && make.set === TRAM && chance(Math.round(p[4]!), id) < 0.6)
					gong(pen, at, id);
			}
		};
	};
	const tram = (id: number) =>
		newTrain(id, { field: 31.4, set: TRAM, every: 21, chime: 2050, deep: 0 });
	const train = (id: number) =>
		newTrain(id, { field: 22.5, set: TRAIN, every: 34, chime: 1480, deep: 1 });
	return { rail: { tram, train } };
}
