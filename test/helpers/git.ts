import { execFileSync } from 'node:child_process';

// The caller owns the temporary directory and stages exactly the paths under test.
export function fixtureGit(cwd: string, author = 'Fixture') {
	return (...args: string[]) =>
		execFileSync(
			'git',
			['-c', `user.name=${author}`, '-c', 'user.email=test@example.invalid', ...args],
			{ cwd, encoding: 'utf8' }
		).trim();
}
