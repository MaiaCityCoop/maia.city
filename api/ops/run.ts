// The way every answer takes, the signer's review included: find the op, check who asks, read the
// input by its schema, run it and hand back exactly what it answered. Which ops there are stays in
// index.ts; this part is the judge's (delivery/support.ts) and changes only with the tool (I-467).
import * as z from 'zod';
import { OpError, type Op, type OpContext } from './registry';

type Listed = Op & { capability: string };

export function found(byName: ReadonlyMap<string, Listed>, name: string) {
	const op = byName.get(name);
	if (!op) throw new OpError(404, 'unknown_op');
	return op;
}

/** Answers the input with the output, as the trace of a run wants both. */
export async function perform(
	op: Listed,
	rawInput: unknown,
	ctx: OpContext,
	mayRun: (capability: string) => void
): Promise<[input: unknown, output: unknown]> {
	mayRun(op.capability);
	const parsed = op.input.safeParse(rawInput ?? {});
	if (!parsed.success) throw new OpError(400, `bad_input: ${z.prettifyError(parsed.error)}`);
	return [parsed.data, await op.run(ctx, parsed.data)];
}
