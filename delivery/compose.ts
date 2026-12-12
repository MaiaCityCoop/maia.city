// Runs in a disposable bare checkout. Input is the ordered snapshot assigned by Live.
// A merge conflict is local. Missing history and Git errors invalidate the whole attempt.
import { execFileSync } from 'node:child_process';

type Member = { id: string; head: string };
export function compose(dir: string, base: string, changes: Member[]) {
	const git = (...args: string[]) =>
		execFileSync('git', args, {
			cwd: dir,
			encoding: 'utf8',
			stdio: ['ignore', 'pipe', 'pipe']
		}).trim();
	const conflicts: string[] = [];
	let tip = base;
	for (const { id, head } of changes) {
		if (![tip, head].every((x) => /^[0-9a-f]{40}$/.test(x))) throw Error('invalid revision');
		let tree: string;
		try {
			tree = git('merge-tree', '--write-tree', '--no-messages', tip, head);
		} catch (e) {
			if ((e as { status: number }).status !== 1) throw e;
			conflicts.push(id);
			continue;
		}
		tip = git('commit-tree', tree, '-p', tip, '-p', head, '-m', 'Integrate change ' + id);
	}
	return { tip: tip === base ? null : tip, conflicts };
}
