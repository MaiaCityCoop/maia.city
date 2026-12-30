// Small changes to a document's files: `old` is found once in a file and `new` put in its place, so
// that nobody has to send a whole file to change a line of it.
import * as z from 'zod';
import { OpError } from './registry';

export const textsOf = (path: z.ZodString) =>
	z
		.array(
			z.object({ file: path, old: z.string().min(1).max(20_000), new: z.string().max(100_000) })
		)
		.min(1)
		.max(200);
export type Texts = z.infer<ReturnType<typeof textsOf>>;

/** The files that the texts change, whole, as they are after it. */
export function replaced(files: Record<string, string>, texts: Texts): Record<string, string> {
	const now: Record<string, string> = {};
	for (const { file, old, new: text } of texts) {
		const was = now[file] ?? files[file];
		if (was === undefined) throw new OpError(400, `bad_input: there is no file ${file}`);
		const [before, ...after] = was.split(old);
		if (after.length !== 1)
			throw new OpError(
				400,
				`bad_input: "${old.slice(0, 60)}" stands in ${file} ${after.length} times, not once`
			);
		now[file] = before + text + after[0];
	}
	return now;
}
