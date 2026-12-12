// I-281: a session's files reach the intent it holds without the maia mod and without passing
// through the model. scripts/session-files.ts commits them on the intent's branch (and takes them
// off again in the next commit); live reads them at that commit through the forge, as
// gate.from_branch reads gate sources (I-228), and keeps each one as an artifact on the intent.
import * as z from 'zod';
import { getForge, type Forge } from '../forge';
import { kindOf, mediaTypeOf } from '../media-types';
import { heldBranch } from './gate-from-branch';
import { MAX_BLOB, storeBlob } from './blob-store';
import { attach, editing, intentKey } from './intents';
import { defineOp, OpError, type OpContext } from './registry';

/** Commits searched on the branch for the one named: up to 2 pages of 100. */
const HISTORY_PAGES = 2;

const fileIn = z.object({
	path: z
		.string()
		.min(1)
		.max(300)
		.regex(/^[^/.][^\0]*$/, 'a path inside the repository'),
	title: z.string().min(1).max(200).optional()
});

type FromBranch = {
	attached: { path: string; artifact: string; blob_hash: string }[];
	skipped: { path: string; why: string }[];
};

/** Each file read at the commit and kept on the intent, unless too large or already there. */
async function attachFiles(
	ctx: OpContext,
	id: string,
	raw: NonNullable<Forge['raw']>,
	commit: string,
	files: z.infer<typeof fileIn>[]
): Promise<FromBranch> {
	const out: FromBranch = { attached: [], skipped: [] };
	const have = new Set(
		(
			await ctx.db.query<{ blob_hash: string }>(
				`SELECT a.blob_hash FROM ref r JOIN artifact a ON a.id = r.to_id
				 WHERE r.from_id = $1 AND r.rel = 'artifact' AND a.blob_hash IS NOT NULL`,
				[id]
			)
		).map((r) => r.blob_hash)
	);
	for (const f of files) {
		const bytes = await raw(f.path, commit).catch((e: Error) => e);
		if (bytes instanceof Error) {
			out.skipped.push({
				path: f.path,
				why: `not read at ${commit.slice(0, 7)}: ${bytes.message}`
			});
			continue;
		}
		if (bytes.length > MAX_BLOB) {
			out.skipped.push({ path: f.path, why: 'over 5 MB' });
			continue;
		}
		const type = mediaTypeOf(f.path);
		const hash = await storeBlob(ctx, bytes, type);
		if (have.has(hash)) {
			out.skipped.push({ path: f.path, why: 'already on the intent' });
			continue;
		}
		have.add(hash);
		const title = f.title ?? f.path.split('/').pop() ?? f.path;
		const w = await attach(ctx, id, { kind: kindOf(type), title, blob_hash: hash });
		out.attached.push({ path: f.path, artifact: w.id, blob_hash: hash });
	}
	return out;
}

export const artifactFromBranchOps = [
	defineOp({
		name: 'artifact.from_branch',
		kind: 'mutation',
		description:
			"I-281: put a session's files on the intent it holds, read from the intent's own branch, so no bytes pass through the session. Commit them first with `bun scripts/session-files.ts <file>... [--images]` and push; it prints this call. Live checks that commit (a full SHA) is in intent.branch's history, reads each path's bytes at that commit through the forge, stores them by hash and adds an artifact on the intent (kind image, video or file by extension; title defaults to the file name). A file over 5 MB, or bytes the intent already has, is skipped and named. Only the session holding the intent's claim may call it (not_holder). Answers attached [{ path, artifact, blob_hash }] and skipped [{ path, why }]. A link (a published artifact, a page) goes on with library.add instead. no_forge where live cannot reach GitHub.",
		input: z.object({
			intent: intentKey,
			commit: z.string().regex(/^[0-9a-f]{40}$/),
			files: z.array(fileIn).min(1).max(20)
		}),
		run: (ctx, i) =>
			// I-289: fenced, so no claim lands while the forge is read.
			editing(ctx, i.intent, async (ctx, id) => {
				const { branch } = await heldBranch(ctx, id);
				const forge = getForge();
				if (!forge?.history || !forge.raw)
					throw new OpError(400, 'no_forge: live cannot read GitHub here');
				if (!(await forge.history(branch, HISTORY_PAGES)).includes(i.commit))
					throw new OpError(400, `bad_input: ${i.commit} is not on the intent's branch ${branch}`);
				const out = await attachFiles(ctx, id, forge.raw, i.commit, i.files);
				const [w] = await ctx.db.query<{ txid: string }>(
					`SELECT pg_current_xact_id()::text AS txid`
				);
				return { ...out, commit: i.commit, txid: w.txid };
			})
	})
];
