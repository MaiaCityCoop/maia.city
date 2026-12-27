// Cars, buses and bicycles. In a town one hears tyres, not motors: from 30 km/h on the road's grain
// under the rubber is louder than any engine, on wet roads by far, and on setts everything drums.
import type { Under } from '../rows';
import type { Pen, Tools } from '../tools';
import type { Voice } from './case';

/** Where a motor is in its turn, and how fast it turns. */
export function cranks(k: Tools) {
	const { chance, rate } = k;
	/** Turns a minute for each metre a second in the five gears. */
	const GEARS = [270, 158, 108, 82, 66];
	const gearOf = (v: number) => GEARS.find((gear) => gear * v < 2300) ?? GEARS[4]!;
	/**
	 * In gear the motor turns with the wheels, standing it turns with the clock, so where it is in
	 * its turn follows from the way or the time and not from when one began to listen. The way told
	 * is uneven, so it only corrects, by a fiftieth at most, what the speed says.
	 */
	const newCrank = (id: number) => {
		let turn = Number.NaN;
		let motor = 0;
		/** Turns before these samples, turns with each of them, and turns a minute. */
		return (now: number, p: Float64Array, n: number, v: number) => {
			const bus = p[4]! > 2.5;
			const idle = (bus ? 620 : 780) + 60 * chance(id, 93);
			const gear = gearOf(v);
			const rides = gear * v > idle;
			const [goal, per] = [rides ? gear * v : idle, bus ? 20 : 30];
			motor = motor ? motor + (goal - motor) * Math.min((4 * n) / rate, 1) : goal;
			const step = motor / per / rate;
			const from = 2 * chance(id, 92) + (rides ? gear * p[11]! : idle * now) / per - step * n;
			if (Number.isNaN(turn)) turn = from;
			// Its beat repeats every second turn.
			const apart = (from - turn) / 2;
			const nudge = (apart - Math.round(apart)) / (0.25 * rate);
			const each = step + Math.min(Math.max(nudge, -0.02 * step), 0.02 * step);
			const before = turn;
			turn += each * n;
			return [before, each, motor] as const;
		};
	};
	return { newCrank };
}

/** Whatever has four wheels or more. */
export function motors(k: Tools & ReturnType<typeof cranks> & { grounds: readonly Under[] }) {
	const { chance, white, wander, filter, clear, ink, rate, grounds, newCrank } = k;
	/**
	 * `p`: metres a second, pull, how wet, ground; e: 0 electric, 1 petrol, 2 diesel, and 3 a bus;
	 * f: metres driven.
	 */
	const vehicle = (id: number): Voice => {
		const f = {
			tread: filter(860 + 160 * chance(id, 91), 0.5),
			body: filter(230, 0.7),
			spray: filter(4300, 0.4),
			pipe: filter(175, 0.55),
			knock: filter(1500, 0.8)
		};
		const crank = newCrank(id);
		return {
			play(pen, at, n, p) {
				const wave = k.sheet.wave;
				clear();
				k.sheet.long = n;
				const fuel = p[4]!;
				const v = Math.max((p[0]! + p[5]!) / 2, 0);
				const t = at / rate;
				const setts = grounds[p[3]!] === 'setts' ? 1 : 0;
				const wet = p[2]!;
				const roll = (v / 8.3) ** 1.7;
				const gone = p[11]! - p[10]!;
				const splash = (v / 8.3) ** 2.1 * wet * 2.3 * (1 + 0.2 * wander(t * 1.9, id));
				const [turned, step, motor] = crank(t + n / rate, p, n, v);
				const shake = (0.008 * step * rate) / 13;
				const push = 0.055 + 0.07 * Math.min(Math.max(p[1]!, 0), 2) + 0.03 * Math.min(v / 8, 1);
				const engine = fuel < 0.5 ? 0 : push * (fuel > 1.5 ? 1.8 : 1) * (motor / 1300) ** 0.7;
				f.body.tune(setts ? 170 : 240, 0.7);
				for (let i = 0; i < n; i++) {
					const s = t + i / rate;
					const x = white(at + i, 300 + (id % 97));
					// Setts beat ten times a metre, and no two of them alike.
					const drum = setts
						? 0.5 + 1.5 * Math.abs(wander((p[10]! + (gone * i) / n) / 0.11, id + 3))
						: 1;
					let y =
						roll *
						drum *
						(f.tread.run(x).band * (2 + setts) + f.body.run(x).band * (1.3 + 5 * setts));
					if (wet > 0.03) y += splash * f.spray.run(white(at + i, 301 + (id % 97))).band;
					if (engine) {
						const a = 6.2832 * (turned + step * (i + 1) + shake * wander(s * 13, id));
						const fire =
							0.6 * Math.sin(a) +
							0.8 * Math.sin(2 * a + 1) +
							0.4 * Math.sin(a / 2 + id) +
							0.6 * Math.sin(4 * a);
						y += engine * f.pipe.run(Math.tanh(1.8 * fire) + 0.7 * x).band * 4;
						// Valves and belts in a petrol engine; in a diesel every firing knocks.
						const beat = fuel > 1.5 ? 0.3 + 3 * Math.max(Math.sin(a), 0) ** 3 : 0.5;
						y += engine * f.knock.run(x * beat).band * 1.4;
					}
					wave[i] = y;
				}
				ink(pen, at);
			}
		};
	};
	return { vehicle };
}

export function road(k: Tools & ReturnType<typeof motors> & { grounds: readonly Under[] }) {
	const { chance, white, wander, filter, due, clear, ping, ink, rate, grounds, vehicle } = k;
	type Way = readonly [from: number, to: number];
	/** Whatever happens every so many metres of the way, each time a little early or late. */
	const along = ([from, to]: Way, every: number, uneven: number, seed: number) => {
		const all: [number, number][] = [];
		if (to - from > 3) return all;
		for (let i = Math.ceil(from / every - uneven) - 1; i * every < to; i++) {
			const s = (i + uneven * chance(i, seed)) * every;
			if (s >= from && s < to) all.push([i, (s - from) / (to - from)]);
		}
		return all;
	};
	const freewheel = (pen: Pen, at: number, n: number, way: Way, id: number) => {
		// The pawls click as long as nobody pedals, 32 times in each turn of the wheel.
		for (const [i, share] of along(way, 0.067, 0.12, id)) {
			clear();
			ping(3400 + 500 * chance(id, 94), 0.0006, 0.7 + 0.5 * chance(i, 95));
			ping(5900, 0.0004, 0.4);
			ink(pen, at + Math.floor(share * n), 1.5);
		}
	};
	const rattle = (pen: Pen, at: number, n: number, way: Way, id: number) => {
		for (const [i, share] of along(way, 0.11, 0.8, id + 1)) {
			clear();
			const h = chance(i, 96) ** 2;
			ping(420 + 200 * chance(i, 97), 0.008, h);
			ping(1700 + 1300 * chance(i, 98), 0.004, h * 0.8);
			ink(pen, at + Math.floor(share * n), 5);
		}
	};
	/** Two small domes that a toothed wheel strikes, twice in a row. */
	const bell = (pen: Pen, moment: number, id: number) => {
		clear();
		const hz = 2250 + 700 * chance(id, 99);
		for (const [from, blows] of [
			[0, 9],
			[0.36, 11]
		] as const)
			for (let i = 0; i < blows; i++) {
				const when = from + i * (0.029 + 0.006 * chance(i + from * 100, id));
				const h = 0.5 + 0.5 * chance(i, id + 1);
				[1, 1.012, 2.71, 4.93].forEach((part, m) =>
					ping(hz * part * (i & 1 ? 1.023 : 1), 0.17 / (1 + m * 0.7), (h * 0.3) / (1 + m), when)
				);
			}
		ink(pen, moment, 40);
	};
	/** `p`: metres a second, pull, how wet, ground; e: 1 rings now and then; f: metres driven. */
	const bicycle = (id: number): Voice => {
		const [tyre, chain, spray] = [filter(1250, 0.45), filter(2600, 1.2), filter(4600, 0.5)];
		return {
			play(pen, at, n, p) {
				const v = Math.max((p[0]! + p[5]!) / 2, 0);
				if (v < 0.3) return;
				const t = at / rate;
				const wave = k.sheet.wave;
				clear();
				k.sheet.long = n;
				const pedals = p[1]! > -0.1 && chance(Math.floor(t / 3.1), id) < 0.72;
				const way = [p[10]!, p[11]!] as const;
				const crank = Math.max(Math.sin(6.2832 * 0.46 * way[1]), 0) * (pedals ? 0.9 : 0);
				const h = (v / 5) ** 1.1;
				for (let i = 0; i < n; i++) {
					const x = white(at + i, 310 + (id % 89));
					const air = tyre.run(x).band * (1.7 + 0.5 * wander((t + i / rate) * v * 9, id));
					wave[i] = h * (air + chain.run(x).band * crank + spray.run(x).band * 3 * p[2]!);
				}
				ink(pen, at);
				if (!pedals) freewheel(pen, at, n, way, id);
				if (grounds[p[3]!] === 'setts') rattle(pen, at, n, way, id);
				if (p[4]! > 0.5)
					due(at, n, 19, 0.9, id + 5, (i, m) => chance(i, id) < 0.3 && bell(pen, m, id));
			}
		};
	};
	return { road: { car: vehicle, bus: vehicle, bike: bicycle } };
}
