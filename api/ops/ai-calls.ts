// I-182 (rule 59 of I-175): every model call's cost and latency, one ai_call row each. ask()
// (api/ai.ts) hands each call here; it runs with the environment's own database.
import type { Database } from '../adapters';
import type { AiCall } from '../ai';

export async function recordAiCall(c: AiCall, db: Database) {
	await db.query(
		`INSERT INTO ai_call (prompt, model, input_tokens, output_tokens, cost_usd, ms, ok, verified, error)
		 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
		[c.prompt, c.model, c.inputTokens, c.outputTokens, c.costUsd, c.ms, c.ok, c.verified, c.error]
	);
}
