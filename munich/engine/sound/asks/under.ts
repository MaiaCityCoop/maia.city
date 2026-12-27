// Trains. Below, one hears them as they come; above, a street over a line trembles before anything
// can be heard, for the ground carries the deep part of it and nothing else.
import type { Trains } from '../../under/trains';
import { spot } from '../../under/line';
import { type Ask, fadeAt } from './ask';

/** Metres a train is felt through the ground, and heard down a tunnel. */
const [FELT, HEARD] = [55, 420] as const;

export function trainSounds(trains: Trains, hour: (here: Parameters<Ask>[0]) => number): Ask {
	const nose = spot();
	return (here, say) => {
		if (here.above > 25) return;
		trains.to(here.time, hour(here));
		for (let i = 0; i < trains.count; i++) {
			const t = trains.list[i]!;
			const { line } = trains.runs[t.track]!.track;
			// The part of the train that is nearest to us along its own track.
			line.read(t.at, nose);
			const along = (here.x - nose.x) * nose.dx + (here.z - nose.z) * nose.dz;
			const half = t.long / 2;
			line.read(t.at + Math.min(Math.max(along, -half), half), nose);
			const far = Math.hypot(nose.x - here.x, nose.z - here.z, (nose.y - here.y) * 1.5);
			if (far > (here.below ? HEARD : FELT)) continue;
			const { motion } = trains.runs[t.track]!;
			const pull = motion.fast(t.age + 0.25) - motion.fast(t.age - 0.25);
			say({
				...{ kind: 'train', id: t.slot * 64 + (((t.turn % 64) + 64) % 64) },
				...{ x: nose.x, y: nose.y + 0.4, z: nose.z },
				...{ a: t.speed, b: pull * 2, c: Math.max(t.left, t.right), d: 0, e: t.at },
				// Beyond the end of the platform it runs behind concrete.
				behind: here.below ? Math.min(Math.max((far - 70) / 160, 0), 0.8) : 1,
				louder: here.below ? fadeAt(far, HEARD) : fadeAt(far, FELT) - 14
			});
		}
	};
}
