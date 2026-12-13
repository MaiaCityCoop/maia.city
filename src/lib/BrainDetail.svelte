<script lang="ts">
	// I-145: one memory, open in the pane beside the list, as Mnemos opens it: its row's meta and
	// the steps through the list, then its words (no drawn figure, I-168), what it changed, its life
	// line, five readings and the signed line; then See it in the mind, what it is tied to, the
	// beliefs resting on it, the sessions it came back in and its words before. A person reading it
	// changes nothing (brain.get, I-108). Correcting goes through the chat: no field here.
	import { op, query } from './data.svelte';
	import Icon from './Icon.svelte';
	import * as b from './brain';

	let {
		id,
		onClose,
		onMemory,
		onStep,
		onMind
	}: {
		id: string;
		onClose: () => void;
		onMemory: (id: string) => void;
		onStep: (by: -1 | 1) => void;
		onMind: (id: string) => void;
	} = $props();

	const memory = query(() => op<b.MemoryDetail>('brain.get', { id }));
	const d = $derived(memory.value);
	const error = $derived(memory.error);
	const signed = $derived(
		d
			? [
					b.longDay(d.created_at),
					`signed ${b.by(d)}`,
					d.standing ? 'standing: how it works every session' : null,
					d.state === 'dormant' ? 'gone quiet' : null
				]
					.filter(Boolean)
					.join(' · ')
			: ''
	);
	const relation = (r: string) => r.replace(/_/g, ' ');
</script>

<section class="detail" aria-label="A memory" aria-busy={!d && !error}>
	<div class="pane-h">
		<div class="meta">
			{#if d}
				{#each b.rowMeta({ ...d, asked: false }) as x, i (x)}
					<span class:k={i > 0}>
						{x}
					</span>
				{/each}
			{/if}
		</div>
		<div class="acts">
			<button
				type="button"
				class="icon"
				aria-label="Previous memory"
				title="Previous (up)"
				onclick={() => onStep(-1)}
			>
				<Icon name="up" size={16} />
			</button>
			<button
				type="button"
				class="icon"
				aria-label="Next memory"
				title="Next (down)"
				onclick={() => onStep(1)}
			>
				<Icon name="down" size={16} />
			</button>
			<button type="button" class="icon" aria-label="Close" title="Close (Esc)" onclick={onClose}>
				<Icon name="x" size={16} />
			</button>
		</div>
	</div>
	{#if error}
		<p class="error" role="alert">{error}</p>
	{/if}
	{#if d}
		<div class="body">
			<p class="words">{d.content}</p>
			{#if d.impact}
				<div class="changed">
					<span>What it changed, in its words</span>
					<p>{d.impact}</p>
				</div>
			{/if}
			<div class="about">
				<span class="life">{b.lifeLine(d)}</span>
				<span class="readings">
					{#each b.readings(d, d.link_list.length) as [k, v] (k)}
						<span><i>{k}</i>{v}</span>
					{/each}
				</span>
				<span class="signed">{signed}</span>
			</div>
		</div>
		<div class="alsos">
			<button type="button" class="also-link" onclick={() => onMind(d!.id)}>
				<span>See it in the mind</span>
			</button>
			{#if d.link_list.length}
				<details class="also">
					<summary><span>Tied to</span><span class="n">{d.link_list.length}</span></summary>
					<ul class="rows">
						{#each d.link_list.slice(0, 24) as l (l.id + l.relation + l.direction)}
							<li>
								<button type="button" class="rowb" onclick={() => onMemory(l.id)}>
									<span class="meta">
										<span>{b.shortDay(l.formed_at)}</span
										><span class="k">
											{relation(l.relation)}
										</span><span>{b.n2(l.weight)}</span>
									</span>
									<span class="row-words">{l.words}</span>
								</button>
							</li>
						{/each}
					</ul>
					{#if d.link_list.length > 24}
						<p class="count">and {d.link_list.length - 24} more</p>
					{/if}
				</details>
			{/if}
			{#if d.beliefs.length}
				<details class="also">
					<summary>
						<span>Beliefs resting on it</span><span class="n">{d.beliefs.length}</span>
					</summary>
					<ul class="lines">
						{#each d.beliefs as x (x.id)}
							<li>
								<span class="a">{x.statement}</span
								><span class="m"> held at {b.pct(x.confidence)} </span>
							</li>
						{/each}
					</ul>
				</details>
			{/if}
			{#if d.hours.length}
				<details class="also">
					<summary><span>In its hours</span><span class="n">{d.hours.length}</span></summary>
					<ul class="lines">
						{#each d.hours as h (h.session)}
							<li>
								Came to mind in a session, {b.longDay(h.at)}<span class="m">{h.session}</span>
							</li>
						{/each}
					</ul>
				</details>
			{/if}
			{#if d.versions.length}
				<details class="also">
					<summary><span>Its words before</span><span class="n">{d.versions.length}</span></summary>
					<ul class="lines">
						{#each d.versions as v (v.at)}
							<li>
								<span class="a">{v.words}</span
								><span class="m">
									{b.longDay(v.at)}{v.author_agent ? ` · ${v.author_agent}` : ''}
								</span>
							</li>
						{/each}
					</ul>
				</details>
			{/if}
		</div>
	{/if}
</section>
