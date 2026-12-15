// What every agent's two tools say about themselves (I-171), shared by the MCP server (api/mcp.ts)
// and avenMAIA (api/ops/maia.ts). It depends on config alone, so avenMAIA's op can describe her tools
// without importing the op registry that lists her (I-183: no import cycle).
import { config } from './config';
import type { User } from './identity';

export const SEARCH_DESCRIPTION = (user: User) =>
	`Find the queries and mutations available in the "${config.env}" environment. Returns the operations you may run: each one's name, kind and JSON input schema. You are ${user.name} with role "${user.role}" here. Each word of the query matches on its own, so one search can name every op you need ("brain.recall artifact.get").`;
export const EXECUTE_DESCRIPTION =
	'Run operations from `search`, in order. A call is { op, input, each, fields }: the op\'s own inputs, such as id or query, go inside input. Stops at the first error and reports it; earlier calls stay applied. Mutations return { id, txid }. Any call may give fields (paths to keep, such as "authors.name"; arrays are walked through). A query may give each (inputs merged over input, at most 200): it runs once per item and answers a list in order, with { error } in the slot of an item that failed.';
