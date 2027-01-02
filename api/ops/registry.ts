import type * as z from 'zod';
import type { Runtime } from '../adapters';
import type { User } from '../identity';

export type DbContext = Pick<OpContext, 'db'>;
export type OpContext = Runtime & {
	user: User;
	env: string;
	isAccountSystem: boolean;
	/** Progress events for the stream route; absent on the plain route, so ops may skip them. */
	emit?: Emit;
};

/** One server-sent event: a name and a JSON payload. */
export type Emit = (event: string, data: Record<string, unknown>) => void;

export type Op<I extends z.ZodType = z.ZodType, O = unknown> = {
	name: string;
	kind: 'query' | 'mutation';
	description: string;
	/**
	 * The capability it needs: its own name unless it names another. It must be declared in
	 * api/access/capabilities/<area>.json with the groups that hold it, or nobody may run it.
	 */
	capability?: string;
	/**
	 * It hands back text from outside (an ingested page, a transcript, a stored file). An
	 * agent gets the answer fenced as data (api/fence.ts).
	 */
	outside?: boolean;
	/** It answers a screen, which the chat shows whole (api/shared/face.ts). */
	shows?: boolean;
	/** A mutation that only keeps its maker's own draft, and changes nothing anybody uses. */
	drafts?: boolean;
	input: I;
	run: (ctx: OpContext, input: z.output<I>) => Promise<O>;
};

export const defineOp = <I extends z.ZodType, O>(op: Op<I, O>) => op;

export class OpError extends Error {
	constructor(
		public status: 400 | 401 | 403 | 404,
		public code: string
	) {
		super(code);
	}
}

/** The one row a query answers, or a 404 with code when it answers none. */
export async function one<Row>(rows: Promise<Row[]>, code = 'not_found'): Promise<Row> {
	const [row] = await rows;
	if (row === undefined) throw new OpError(404, code);
	return row;
}
