// I-98 Brain 2: meaning, behind one seam. An embedder turns texts into unit vectors of one model.
// Meaning is a rebuildable cache: words always work. A slow or failing embedder never holds or
// fails a write or a recall; it costs at most the budget and then recall ranks by words alone.

export type Embedder = {
	/** Vectors are compared only within one model name. */
	model: string;
	embed(texts: string[]): Promise<number[][]>;
};

export const EMBED = { budgetMs: 2000, batch: 16 } as const;

/** The vectors a model gives for these texts, as one name: the model and its size. */
export const modelTag = (model: string, dims: number) => `${model}@${dims}`;

/**
 * An embedder from a function that embeds a batch, asked for `dims` dimensions. A model trained
 * for shorter vectors (Matryoshka, as Qwen3 Embedding is) keeps its leading dimensions: when the
 * endpoint ignores the request, the vector is cut to `dims` here (and normalised by embedAll).
 */
export const sized = (
	model: string,
	dims: number,
	batch: (texts: string[]) => Promise<number[][]>
): Embedder => ({
	model: modelTag(model, dims),
	embed: async (texts) => (await batch(texts)).map((v) => (v.length > dims ? v.slice(0, dims) : v))
});

/**
 * A plain OpenAI-compatible /embeddings endpoint, through api/ai.ts (I-182, rule 52). Loaded on
 * first use: the brain's measures import this file without the API's environment.
 */
export const hosted = (baseUrl: string, apiKey: string, model: string, dims: number) =>
	sized(model, dims, async (texts) =>
		(await import('../ai')).hostedEmbeddings(baseUrl, apiKey, model, dims)(texts)
	);

/** A vector is usable when it has dimensions, is finite and is not zero. */
export const usable = (v: unknown): v is number[] =>
	Array.isArray(v) &&
	v.length > 0 &&
	v.every((x) => typeof x === 'number' && Number.isFinite(x)) &&
	v.some((x) => x !== 0);

export const unit = (v: number[]) => {
	const n = Math.hypot(...v);
	return v.map((x) => x / n);
};

/**
 * Embeds texts in batches within the budget. Returns one vector (or null when unusable) per
 * text, or null when there is no embedder or it failed or ran out of time: never throws.
 */
export async function embedAll(
	e: Embedder | null,
	texts: string[],
	budgetMs: number = EMBED.budgetMs
): Promise<{ model: string; vectors: (number[] | null)[] } | null> {
	if (!e || !texts.length) return null;
	const deadline = Date.now() + budgetMs;
	const vectors: (number[] | null)[] = [];
	for (let i = 0; i < texts.length; i += EMBED.batch) {
		const left = deadline - Date.now();
		if (left <= 0) return null;
		const got = await within(e.embed(texts.slice(i, i + EMBED.batch)), left);
		if (!got) return null;
		vectors.push(
			...texts.slice(i, i + EMBED.batch).map((_, k) => (usable(got[k]) ? unit(got[k]) : null))
		);
	}
	return { model: e.model, vectors };
}

/** The promise's value, or null when it rejects or the time runs out first. */
function within<T>(p: Promise<T>, ms: number): Promise<T | null> {
	const signal = AbortSignal.timeout(ms);
	const late = new Promise<null>((resolve) =>
		signal.addEventListener('abort', () => resolve(null), { once: true })
	);
	// A failed embedding counts as none: recall ranks by words alone.
	return Promise.race([p.catch(() => null), late]);
}
