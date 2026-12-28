// The match as a guest of the stadium (../hooks.ts): twenty-two players, three officials, benches,
// ball boys and the ball. The whole afternoon is played once, in small pieces of work while the
// building grows; from then on every picture is worked out from the city's clock alone.
import { Group, Vector3 } from 'three';
import type { Guest, Host, Look, Score } from '../hooks';
import { watched } from '../crowd/watch';
import { TURN } from '../plan/frame';
import { asked } from '../../stream/asked';
import { between, Deeds, deeds as deedsOf } from './body/deeds';
import { Body, gait } from './body/gait';
import { Pose, Rig } from './body/rig';
import { asSteps, type Steps, stepsOf } from './body/steps';
import { HALF, matchSecond, minuteAt, SECOND, stageAt } from './clock';
import { eventsBetween, excitement, scoreAt } from './events';
import { groundTape, works, workSecond } from './groundsman';
import { Balls } from './look/ball';
import { Bits } from './look/bits';
import { Bodies } from './look/bodies';
import { EVERYBODY } from './play/game';
import { asTape, play, type Tape } from './play/tape';

/** Beyond this the players are smaller than a pixel or two. */
const SEEN = 650;

/** Puts the ball where it is to be seen: in the hands that hold it, or where it flies. */
function ballFinder(tape: Tape, steps: Steps, all: Deeds, bodies: Bodies) {
	const [holder, pose, rig] = [new Body(tape, steps), new Pose(), new Rig()];
	return (second: number): void => {
		tape.ballAt(second, bodies.ball);
		const held = all.holding(second);
		if (!held || held.who >= EVERYBODY) return;
		holder.set(held.who, second, bodies.scaleOf(held.who));
		gait(holder, pose);
		deedsOf(holder, pose, all);
		rig.solve(pose);
		between(holder, rig, held, bodies.ball);
	};
}

/** How hard the nets shake, west and east, after a ball went in. */
function shaken(second: number | null): readonly [number, number] {
	const out: [number, number] = [0, 0];
	if (second === null) return out;
	for (const { kind, at, x } of eventsBetween(second - 2.5, second + 0.001))
		if (kind === 'goal') out[x < 0 ? 0 : 1] = Math.exp(-(second - at) * 1.6);
	return out;
}

/** All that is played, out of the worker where there is one: a second or two of work. */
function* afternoon({ kit }: Host): Generator<unknown, { tape: Tape; steps: Steps }> {
	const came = yield* asked(kit.asks?.match());
	if (came) return { tape: asTape(came.tape), steps: asSteps(came.steps) };
	const tape = yield* play();
	return { tape, steps: yield* stepsOf(tape) };
}

export function* buildMatch(host: Host): Generator<unknown, Guest> {
	const { tape, steps } = yield* afternoon(host);
	yield;
	const deeds = new Deeds(tape);
	yield;
	const ground = groundTape();
	const bodies = new Bodies(tape, steps, deeds, [ground, yield* stepsOf(ground)]);
	yield* bodies.sew();
	const balls = new Balls(tape);
	const bits = new Bits(tape);
	const object = new Group();
	object.name = 'match';
	object.add(bodies.object, balls.mesh, bits.mesh);
	const ahead = new Vector3();
	const [c, s] = [Math.cos(TURN), Math.sin(TURN)];
	let now: number | null = null;
	// Fifteen thousand heads follow the ball that is really played.
	const seen = { x: 0, y: 0, z: 0 };
	const without = watched.at;
	const played: typeof without = (second) => {
		tape.ballAt(second, seen);
		return [seen.x, seen.y, seen.z];
	};
	watched.at = played;

	const place = ballFinder(tape, steps, deeds, bodies);

	return {
		object,
		update(look: Look) {
			const second = matchSecond(look.hour, look.frame.time);
			now = second;
			const stage = stageAt(second);
			const on = second !== null && stage !== 'empty';
			object.visible = (on || works(look.hour)) && look.far < SEEN;
			balls.mesh.visible = on;
			bits.mesh.visible = on;
			host.shades.begin();
			const e = look.frame.camera.matrixWorld.elements;
			const [x, y, z] = [-e[8]!, -e[9]!, -e[10]!];
			ahead.set(x * c + z * s, y, z * c - x * s);
			if (object.visible && !on)
				bodies.alone(look, workSecond(look.hour, look.frame.time), host.shades, ahead);
			else if (object.visible && second !== null) {
				place(second);
				const warm = excitement(second);
				bodies.update(look, second, host.shades, warm, ahead);
				const { ball } = bodies;
				const far = Math.hypot(ball.x - look.eye.x, ball.y - look.eye.y, ball.z - look.eye.z);
				balls.update(second, ball, far, Math.tan((look.frame.camera.fov * Math.PI) / 360));
				bits.update(second, look.frame.air.wet);
				host.shades.stand(ball.x, ball.z, 0.22, 0.22, Math.max(ball.y - 0.11, 0));
			}
			host.shades.end();
		},
		score(): Score {
			if (now === null || now < -3000) return { home: 0, guest: 0, minute: null };
			const [home, guest] = scoreAt(now);
			const playing = now >= 0 && !(now >= HALF && now < SECOND);
			return { home, guest, minute: playing ? minuteAt(now) : now >= HALF ? 45 : null };
		},
		nets: () => shaken(now),
		dispose() {
			// The whole afternoon hangs on it, and goes with the match.
			if (watched.at === played) watched.at = without;
			bodies.dispose();
			balls.dispose();
			bits.dispose();
		}
	};
}
