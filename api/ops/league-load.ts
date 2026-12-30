// Many founders at once: a research run writes one file, we put it into our storage, and every
// line of it goes on the league's list as league.add would put it there.
import * as z from 'zod';
import { blobHash } from './blob-store';
import { addTo, listed, mend } from './league';
import { defineOp, OpError } from './registry';
import { transaction } from './tx';

const file = z.array(listed).min(1).max(2000);

function read(bytes: Uint8Array) {
	let said: unknown;
	try {
		said = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
	} catch {
		throw new OpError(400, 'bad_input: no JSON');
	}
	const got = file.safeParse(said);
	if (got.success) return got.data;
	const wrong = got.error.issues.slice(0, 5).map((i) => `${i.path.join('.')}: ${i.message}`);
	throw new OpError(400, `bad_input: ${wrong.join('; ')}`);
}

export const leagueLoadOps = [
	defineOp({
		name: 'league.load',
		capability: 'league.add',
		kind: 'mutation',
		description:
			"Put many founders on the league's list at once, from a JSON file (a list of what league.add takes, at most 2,000) that lies in this environment's storage as `loads/<hash>`, `hash` being its BLAKE3 hash. All of it or, when one entry is wrong, nothing. Who is on the list already stays as they are: `known` names them. With `mend`, an entry you put there yourself that nobody has changed since gets the file's text instead: the way to correct a file loaded before.",
		input: z.object({
			hash: z.string().regex(/^[0-9a-f]{64}$/),
			mend: z.boolean().default(false)
		}),
		run: async (ctx, { hash, mend: mending }) => {
			const bytes = await ctx.files.get(`loads/${hash}`);
			if (!bytes) throw new OpError(404, 'not_found');
			if (blobHash(bytes) !== hash) throw new OpError(400, 'bad_input: that is another file');
			const all = read(bytes);
			const known: string[] = [];
			let mended = 0;
			await transaction(ctx, async (tx) => {
				for (const one of all) {
					const { id, there } = await addTo(tx, one);
					if (there && mending && (await mend(tx, id, one))) mended++;
					else if (there) known.push(one.startup ?? one.founders ?? '');
				}
			});
			return { added: all.length - known.length - mended, mended, known };
		}
	})
];
