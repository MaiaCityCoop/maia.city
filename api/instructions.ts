// What every MCP session (and avenMAIA's turn) is told about this environment: a short static text.
// The rules for working on the codebase live in the repository, not here.
import { config } from './config';
import type { User } from './identity';

export function instructions(user: User): string {
	return [
		`# Maia City (${config.env})`,
		`You are ${user.name} (${user.role}).`,
		'`search` finds operations; `execute` runs them. Every query and change is an operation, with the same roles as the app.'
	].join('\n\n');
}
