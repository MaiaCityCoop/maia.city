// G (I-281) A session's files reach the intent it holds without the maia mod. The mod read the bytes
// from the engine and uploaded them through the MCP (I-54); a session without it has only the
// model and a shell, a shell has no credential for live, and bytes through the model cost tens of
// thousands of tokens a screenshot. Both reach GitHub, as live's forge does: so
// scripts/session-files.ts commits the files on the intent's branch (A) and takes them off again
// (B), and artifact.from_branch has live read them at A and keep each as an artifact on the
// intent. Only the claim holder may, at a commit on the intent's branch; over 5 MB or bytes the
// intent already has are skipped and named. The mod no longer carries session files.
import { afterEach, expect, test } from 'bun:test';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { blobHash } from '../api/ops/blob-store';
import { ada, bob, useBrain } from '../test/helpers/brain';
import { recordingForge } from '../test/helpers/fixtures';
import { commitSessionFiles, gitIn, transcriptImages } from '../scripts/session-files';

const { provide, run } = useBrain('session-files');

const PUSHED = 'a'.repeat(40);
const ELSEWHERE = 'b'.repeat(40);
let claimedBranch: string;
const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);
const log = new TextEncoder().encode('a run log');
const AT_PUSHED: Record<string, Uint8Array> = {
	'session-files/shot.png': png,
	'session-files/run.txt': log,
	'session-files/huge.mp4': new Uint8Array(5 * 1024 * 1024 + 1)
};

async function fakeGithub() {
	const { forge } = recordingForge({
		history: async (ref) => (ref === claimedBranch ? [PUSHED] : [ELSEWHERE]),
		raw: async (path, sha) => {
			if (sha !== PUSHED || !(path in AT_PUSHED)) throw new Error(`no ${path} at ${sha}`);
			return AT_PUSHED[path];
		}
	});
	provide('forge', forge);
}
afterEach(async () => provide('forge', null));

let nextPr = 9281;
async function claimed(title: string) {
	const i = await run('intent.create', { title }, ada);
	await run('intent.claim', { intent: i.id }, ada);
	claimedBranch = 'avenMAIA/i-session-files-' + i.id;
	await run('intent.update', { intent: i.id, branch: claimedBranch, pr_number: nextPr++ }, ada);
	return i.id as string;
}

test('the holder puts files read at a commit on its branch on the intent, once each', async () => {
	await fakeGithub();
	const id = await claimed('Shows a screenshot');
	const out = await run('artifact.from_branch', {
		intent: id,
		commit: PUSHED,
		files: [
			{ path: 'session-files/shot.png', title: 'The board on a phone' },
			{ path: 'session-files/run.txt' },
			{ path: 'session-files/huge.mp4' },
			{ path: 'session-files/gone.png' }
		]
	});
	expect(out.attached.map((a: any) => [a.path, a.blob_hash])).toEqual([
		['session-files/shot.png', blobHash(png)],
		['session-files/run.txt', blobHash(log)]
	]);
	expect(out.skipped.map((s: any) => s.path)).toEqual([
		'session-files/huge.mp4',
		'session-files/gone.png'
	]);
	const got = await run('intent.get', { intent: id });
	const arts = got.artifacts.map((a: any) => [a.kind, a.title, a.blob_hash]);
	expect(arts).toContainEqual(['image', 'The board on a phone', blobHash(png)]);
	expect(arts).toContainEqual(['file', 'run.txt', blobHash(log)]);

	const again = await run('artifact.from_branch', {
		intent: id,
		commit: PUSHED,
		files: [{ path: 'session-files/shot.png' }]
	});
	expect(again.attached).toEqual([]);
	expect(again.skipped[0].why).toMatch(/already/);
	expect((await run('intent.get', { intent: id })).artifacts).toHaveLength(2);
});

test('only the holder, and only at a commit on the intent branch', async () => {
	await fakeGithub();
	const id = await claimed('Someone else holds it');
	const files = [{ path: 'session-files/shot.png' }];
	await expect(
		run('artifact.from_branch', { intent: id, commit: PUSHED, files }, bob)
	).rejects.toThrow(/not_holder|claimed/);
	await expect(
		run('artifact.from_branch', { intent: id, commit: ELSEWHERE, files })
	).rejects.toThrow(/not on the intent's branch/);
});

test('the script commits the files (A), then the head tree again (B): the branch head never carries them', () => {
	const dir = mkdtempSync(join(tmpdir(), 'session-files-'));
	const git = gitIn(dir);
	git(['init', '-q', '-b', 'avenMAIA/i-1']);
	git(['config', 'user.email', 'w@example.com']);
	git(['config', 'user.name', 'W']);
	writeFileSync(join(dir, 'a.ts'), 'export {};\n');
	git(['add', 'a.ts']);
	git(['commit', '-qm', 'work']);
	const head = git(['rev-parse', 'HEAD']);
	const tree = git(['rev-parse', 'HEAD^{tree}']);

	const out = commitSessionFiles(git, [{ name: 'shot.png', title: 'Shot', bytes: png }]);
	expect(out.files).toHaveLength(1);
	expect(out.files[0].path).toMatch(/^session-files\/.+shot\.png$/);
	expect(out.files[0].title).toBe('Shot');
	expect(git(['rev-parse', `${out.commit}^`])).toBe(head);
	const shown = Bun.spawnSync(['git', 'show', `${out.commit}:${out.files[0].path}`], { cwd: dir });
	expect(new Uint8Array(shown.stdout)).toEqual(png);
	expect(git(['rev-parse', 'HEAD'])).toBe(out.head);
	expect(git(['rev-parse', 'HEAD^{tree}'])).toBe(tree);
	expect(git(['rev-parse', 'HEAD^'])).toBe(out.commit);
	expect(git(['status', '--porcelain'])).toBe('');
	expect(existsSync(join(dir, 'session-files'))).toBe(false);

	git(['checkout', '-qb', 'main']);
	expect(() => commitSessionFiles(git, [{ name: 'x.png', title: 'x', bytes: png }])).toThrow(
		/never go on main/
	);
});

test("--images finds a person's pasted images and tool screenshots in the transcript, each once", () => {
	const img = (data: string) => ({
		type: 'image',
		source: { type: 'base64', media_type: 'image/png', data }
	});
	const a = Buffer.from('pasted').toString('base64');
	const b = Buffer.from('shot').toString('base64');
	const lines = [
		{ type: 'user', message: { content: [{ type: 'text', text: 'look' }, img(a)] } },
		{ type: 'assistant', message: { content: [{ type: 'text', text: 'ok' }] } },
		{
			type: 'user',
			message: { content: [{ type: 'tool_result', content: [img(b), img(a)] }] }
		},
		{ type: 'user', message: { content: 'plain text' } }
	];
	const found = transcriptImages(lines.map((l) => JSON.stringify(l)).join('\n') + '\nnot json');
	expect(found.map((f) => [f.title, f.name, Buffer.from(f.bytes).toString()])).toEqual([
		['Pasted image 1', 'pasted-1.png', 'pasted'],
		['Screenshot 1', 'screenshot-1.png', 'shot']
	]);
});

test('CLAUDE.md sends session files through the script', () => {
	expect(readFileSync('CLAUDE.md', 'utf8')).toMatch(
		/scripts\/session-files\.ts[\s\S]*artifact\.from_branch/
	);
});
