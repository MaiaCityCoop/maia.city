// One request opens the app (I-18): who you are.
import * as z from 'zod';
import { defineOp } from './registry';

export const bootOps = [
	defineOp({
		name: 'app.boot',
		kind: 'query',
		description: 'Who you are: id, name, role and the environment.',
		input: z.object({}),
		run: async (ctx) => {
			const { id, name, role, liveRole } = ctx.user;
			return { me: { id, name, role, liveRole, env: ctx.env } };
		}
	})
];
