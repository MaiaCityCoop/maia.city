// A filled form laid out in time, for the checks: every shot and every line with its second in the
// film, and how large and from which side a shot sees what it looks at.
import { fovOf } from '../../../engine/lens/optics';
import { numberAt } from '../../../engine/lens/moving';
import { poseAt } from '../../path';
import { make, shotsOf } from '../make';
import type { Form, Frame, Framed, FramedShot, ShotForm } from '../types';

export type Problem = { rule: string; where: string; says: string };
export type Said = {
	id: string;
	text: string;
	from: number;
	to: number;
	shot: number;
	scene: string;
};
export type Look = {
	form: Form;
	frame: Frame;
	film: Framed;
	/** The writer's shots in the film's order, with those the frame adds. */
	written: ShotForm[];
	starts: number[];
	said: Said[];
	lasts: number;
};

export function lookAt(form: Form, frame: Frame): Look {
	const film = make(form, frame);
	const written = form.scenes.flatMap((s) => shotsOf(form, frame, s));
	const starts: number[] = [];
	let at = 0;
	for (const shot of film.shots) {
		starts.push(at);
		at += shot.lasts;
	}
	const said = film.shots.flatMap((s, shot) =>
		s.cues.map((c) => {
			const from = starts[shot]! + c.at;
			return { id: c.id, text: c.text, from, to: from + c.lasts, shot, scene: s.scene };
		})
	);
	return { form, frame, film, written, starts, said, lasts: at };
}

/** The line with a name, as the writer gave it. */
export const lineOf = ({ said, form }: Look, name = ''): Said | undefined =>
	said.find((c) => c.id === `${form.id}-${name}-line`);

/** The second at which a named line is said or a named shot begins. */
export function whenIs(look: Look, name: string, scene?: string): number | undefined {
	const line = lineOf(look, name);
	if (line) return line.from;
	const at = look.written.findIndex(
		(s, i) => s.id === name && (!scene || look.film.shots[i]!.scene === scene)
	);
	return at < 0 ? undefined : look.starts[at];
}

/** Metres from the lower to the upper edge of the picture at what it looks at, and from where. */
export type Framing = { tall: number; from: number; high: number; with: string };

/** Degrees from the lower to the upper edge at a second, whichever way the shot names its lens. */
export function fovAt(shot: FramedShot, seconds: number): number {
	const mm = shot.take?.lens?.mm;
	return mm === undefined ? poseAt(shot, seconds).fov : fovOf(numberAt(mm, seconds));
}

export function framing(shot: FramedShot, seconds: number): Framing {
	const follow = shot.take?.follow;
	const pose = poseAt(shot, seconds);
	let [x, y, z] = [0, 1, 2].map((i) => pose.eye[i]! - pose.look[i]!) as [number, number, number];
	if (follow) {
		const [over, ahead] = follow.at ?? [1.4, 0];
		[x, y, z] = [follow.side, follow.height - over, follow.back + ahead];
	}
	const RAD = Math.PI / 180;
	return {
		tall: 2 * Math.hypot(x, y, z) * Math.tan((fovAt(shot, seconds) / 2) * RAD),
		from: Math.atan2(x, z) / RAD,
		high: Math.atan2(y, Math.hypot(x, z)) / RAD,
		// Beside somebody who walks, a side is theirs and not the city's.
		with: follow ? `${follow.who.kind} ${follow.who.number}` : ''
	};
}

export const quote = (text: string) => `"${text.length > 60 ? `${text.slice(0, 57)}...` : text}"`;
