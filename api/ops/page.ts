// The one way a list op pages (rule 11). An op that returns a collection takes
// limit (how many, with a default and a ceiling) and cursor (where to start: the offset of the next
// row, as a string). Its answer keeps its shape; a page shorter than limit is the last one, so a
// caller pages by asking again with cursor = String(offset + limit) until a short page comes back.
// The order behind every paged query is total (it ends on a unique key), so pages never skip or
// repeat a row while nothing changes.
import * as z from 'zod';

/** The input fields a paged op adds: limit (default, ceiling) and an optional cursor. */
export const paged = (byDefault: number, ceiling: number) => ({
	limit: z.number().int().min(1).max(ceiling).default(byDefault),
	cursor: z
		.string()
		.regex(/^\d{1,9}$/, 'cursor: the offset to start at, as a string')
		.optional()
});

/** Where a page starts: the cursor's offset, or 0. */
export const offsetOf = (cursor?: string) => Number(cursor ?? 0);

/** The rows of one page of an array already in memory. */
export const pageOf = <T>(rows: T[], limit: number, cursor?: string): T[] =>
	rows.slice(offsetOf(cursor), offsetOf(cursor) + limit);

/** What an op's description says about its paging. */
export const PAGING = (byDefault: number) =>
	` Paged: limit (default ${byDefault}) and cursor (the offset to start at, as a string, e.g. "${byDefault}"); a page shorter than limit is the last.`;
