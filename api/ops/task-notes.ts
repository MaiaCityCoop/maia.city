// I-459: a todo has no author of its own. While an agent has the intent, its own change to a todo is
// traced under its session and task, and anyone else's change reaches it with its next call.
import { taskState, underWay } from '../shared';
import { post } from './letters';
import type { OpContext } from './registry';
import { tasksOf } from './tasks';
import { appendTrace } from './trace';

export async function noteTodo(ctx: OpContext, intents: string[], words: string) {
	if (!intents.length) return;
	const open = (await tasksOf(ctx, intents)).find((t) => underWay(taskState(t)));
	if (!open) return;
	const [row] = await ctx.db.query<{ session: string | null }>(
		"SELECT body->>'session' AS session FROM forge_outbox WHERE id = $1",
		[open.id]
	);
	if (!row?.session) return;
	const about = open.intent_id;
	if (row.session === ctx.user.session)
		await appendTrace(ctx, { about: [about], kind: 'note', title: words });
	else await post(ctx, about, row.session, `Changed by someone else: ${words}`);
}
