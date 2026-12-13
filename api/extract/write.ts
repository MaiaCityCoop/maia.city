// I-169, I-174: the description (at most 3 sentences) and the summary (an overview, then the key
// points as bullets) of an ingested artifact, written
// by avenMAIA's attested model (api/ai.ts) from the stored original only. The original is data in
// a fence: the model gets no tools, so nothing in a page can make it act. Without a model, or
// when its answer is not verified or not usable, the source's own blurb stands in and the summary
// stays empty.
import type { Database } from '../adapters';
import * as z from 'zod';
import { ask, budget, type AiGateway } from '../ai';
import { config } from '../config';
import { PROMPTS } from '../prompts';
import type { Metadata, Source } from './types';

export const DESCRIPTION_MAX = 600;
export const SUMMARY_MAX = 6000;
/** I-174: a description is a glance, not a page. */
export const DESCRIPTION_SENTENCES = 3;
/** The most of the original the model reads (about 12k tokens). */
const SOURCE_MAX = 48_000;

export type Written = { description: string; summary: string; by: 'model' | 'source' };

/** The first sentences of a text as one paragraph, without headings or bullets, capped. */
export function firstSentences(text: string, n = DESCRIPTION_SENTENCES, max = DESCRIPTION_MAX) {
	const prose = text
		.split('\n')
		.map((l) => l.trim())
		.filter((l) => l && !/^(#|[-*] )/.test(l))
		.join(' ');
	// A sentence ends at . ! or ? before a space and a capital or digit: not in 3.50 or U.S. stores.
	return prose
		.split(/(?<=[.!?]["'”’)]*)\s+(?=["'“‘(]?[A-Z0-9])/)
		.map((s) => s.trim())
		.filter(Boolean)
		.slice(0, n)
		.join(' ')
		.slice(0, max);
}

function fallback(metadata: Metadata, source: Source | null): Written {
	const from = metadata.blurb || source?.text.replace(/^\[\d+(:\d+)+\] /gm, '') || '';
	return { description: firstSentences(from), summary: '', by: 'source' };
}

function prompt(kind: string, metadata: Metadata, source: Source | null): string {
	const facts = {
		kind,
		title: metadata.title,
		author: metadata.author,
		published: metadata.publishedAt,
		blurb: metadata.blurb
	};
	const original = source
		? source.text.slice(0, SOURCE_MAX)
		: '(no original text could be read: write from the metadata only, and say so)';
	return `Metadata: ${JSON.stringify(facts)}\n\n<source>\n${original}\n</source>`;
}

/** I-182 (rule 53): the answer the write-up expects, checked before it is used. */
export const Answer = z.object({
	description: z.string().trim().min(1),
	summary: z.string().catch('')
});

export async function writeUp(
	gateway: AiGateway | null,
	kind: string,
	metadata: Metadata,
	source: Source | null,
	db: Database
): Promise<Written> {
	if (!gateway) return fallback(metadata, source);
	const answer = await ask({
		db,
		gateway,
		prompt: PROMPTS.artifactWrite,
		messages: [{ role: 'user', content: prompt(kind, metadata, source) }],
		budget: budget(config.ai.budgets.artifactWrite),
		schema: Answer
	})
		// No answer from the model: the artifact is kept without a write-up.
		.catch(() => null);
	const parsed = answer?.data ?? null;
	if (!parsed) return fallback(metadata, source);
	return {
		description: firstSentences(parsed.description),
		summary: parsed.summary.trim().slice(0, SUMMARY_MAX),
		by: 'model'
	};
}
