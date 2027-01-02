// What a device may report about a run (api/shared/engine.ts says what it means), and the same as
// plain numbers by name, which is how a gate program gets it.
import * as z from 'zod';
import { MOST_DOCS, type Trace } from '../shared';

const ms = z.number().min(0).max(3_600_000);
const share = z.number().min(0).max(1);
const pixels = z.number().int().min(1).max(20_000);
const line = z.string().max(80);
const doc = z.string().regex(/^[a-z][a-z0-9-]{1,62}$/);
const spread = z.object({ p50: ms, p95: ms, p99: ms, max: ms });
const upTo = <T extends z.ZodRecord>(most: number, record: T) =>
	record.refine((r) => Object.keys(r as object).length <= most, `at most ${most}`);

export const TRACE = z.object({
	v: z.literal(1),
	docs: upTo(MOST_DOCS, z.record(doc, z.string().max(80))),
	device: z.object({ kind: line, browser: line, gpu: line, screen: line }),
	size: z.tuple([pixels, pixels]),
	ended: z.enum(['left', 'error', 'killed']),
	error: z.string().max(2_000).optional(),
	load: ms,
	loading: upTo(10, z.record(z.string().max(40), ms)).optional(),
	seconds: z.number().min(0).max(3_600),
	frames: z.number().int().min(0).max(1_000_000),
	frame: spread.nullable(),
	late: share,
	heat: z.number().min(0).max(1_000).nullable(),
	gpu: spread.nullable(),
	passes: upTo(10, z.record(z.string().max(40), spread)).optional(),
	programs: upTo(50, z.record(doc, spread)),
	work: z.object({ places: z.number().min(0), triangles: z.number().min(0) }),
	level: z.number().int().min(0).max(3).optional(),
	sound: z
		.object({
			state: line,
			on: z.boolean(),
			all: z.number().int().min(0).max(1_000),
			here: z.number().int().min(0).max(1_000),
			starts: z.number().int().min(0).max(1_000_000),
			peak: z.number().min(0).max(100),
			deaf: z.boolean(),
			held: z.number().min(0).max(1_000_000).optional(),
			jumps: z.number().int().min(0).max(1_000_000).optional()
		})
		.optional(),
	clips: z
		.object({
			pictures: z.number().int().min(0).max(1_000_000),
			gap: spread.nullable(),
			sent: z.number().int().min(0).max(1_000_000),
			sped: share
		})
		.optional(),
	worst: z.array(z.object({ second: z.number(), ms, beat: ms.optional() })).max(5)
}) satisfies z.ZodType<Trace>;

/** A trace's numbers by name; what was not measured is -1. */
export function numbersOf(t: Trace): Record<string, number> {
	const all: Record<string, number> = {
		run_width: t.size[0],
		run_height: t.size[1],
		run_seconds: t.seconds,
		run_frames: t.frames,
		run_load: t.load,
		run_late: t.late,
		run_heat: t.heat ?? -1,
		run_places: t.work.places,
		run_triangles: t.work.triangles,
		run_level: t.level ?? -1,
		run_sound: t.sound?.peak ?? -1,
		run_clip_max: t.clips?.gap?.max ?? -1,
		run_error: Number(t.ended === 'error'),
		run_killed: Number(t.ended === 'killed'),
		run_programs: Object.values(t.programs).reduce((n, p) => n + p.p95, 0)
	};
	for (const name of ['frame', 'gpu'] as const)
		for (const key of ['p50', 'p95', 'p99', 'max'] as const)
			all[`run_${name}_${key}`] = t[name]?.[key] ?? -1;
	return all;
}
