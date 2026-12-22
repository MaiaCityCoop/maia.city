// A list op pages. Reads the API surface from the code (surface() in
// scripts/golden.ts) and counts query ops that return a collection (named *.list, *.library,
// *.history, *.log, *.journal, *.jobs, *.flows, *.orders, *.inbox, or *_list) whose input has no
// limit: they answer the whole table, which grows (gate.library already answered 324 KB on
// 2026-12-09). Add limit (and a cursor) to the op's input and LIMIT to its query. intent.queue is
// bounded by its own rule. Ratchet: 12 on 2026-12-09, only falls.
import { join } from 'node:path';
import { report } from './lib';

const COLLECTION = /\.(?:list|library|history|log|journal|jobs|flows|orders|inbox)$|_list$/;
const BOUNDED = new Set(['intent.queue']);

type Op = { name: string; kind: string; input?: { properties?: Record<string, unknown> } };
const { surface } = (await import(join(process.cwd(), 'scripts/golden.ts'))) as {
	surface: () => Promise<{ ops: Op[] }>;
};

report(
	(await surface()).ops
		.filter(
			(op) =>
				op.kind === 'query' &&
				COLLECTION.test(op.name) &&
				!BOUNDED.has(op.name) &&
				!(op.input?.properties && 'limit' in op.input.properties)
		)
		.map(
			(op) =>
				`${op.name} returns a collection without a limit: add limit (and a cursor) to its input and LIMIT to its query (rule 11).`
		)
);
