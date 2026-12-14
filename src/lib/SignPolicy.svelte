<script lang="ts">
	// A change to the checks every release must pass, signed on the board like a release. It says in
	// words what stops, changes and starts being checked; the exact hashes are one tap away. Live
	// binds the passkey to the digest of the review shown here and refuses any other.
	import { startAuthentication } from '@simplewebauthn/browser';
	import { ApiError, ENV_NAME } from './api';
	import { action, op, query } from './data.svelte';
	import { changeGroups, checkCode, effect, headline, refusal, type Policy } from './policy-card';

	const waiting = query(
		() => (ENV_NAME === 'live' ? op<Policy | null>('policy.pending') : Promise.resolve(null)),
		{ every: 60_000 }
	);
	let dialog = $state<HTMLDialogElement>();
	/** What the owner reads: a later request never changes it under the passkey. */
	let shown = $state.raw<Policy | null>(null);
	let note = $state('');
	/** What went wrong with this reading; opening again starts clean. */
	let problem = $state('');
	const UNKNOWN =
		'No answer came back. Close this: the board shows the change again if it is not signed.';

	function open() {
		note = '';
		problem = '';
		shown = waiting.value ?? null;
		if (!shown || !dialog) return;
		dialog.showModal();
		dialog.scrollTop = 0;
	}
	const signing = action(async (selected: Policy) => {
		const { id, digest } = selected;
		problem = '';
		let sent = false;
		try {
			const optionsJSON = await op<
				Parameters<typeof startAuthentication>[0]['optionsJSON'] & { digest: string }
			>('policy.challenge', { id, digest });
			if (optionsJSON.digest !== digest) throw new ApiError('', 400, 'stale_review');
			const response = await startAuthentication({ optionsJSON }).catch((e: unknown) => {
				const canceled = e instanceof Error && e.name === 'NotAllowedError';
				problem = `The passkey was ${canceled ? 'not confirmed' : 'not available'}. Nothing was signed.`;
				return null;
			});
			if (!response) return;
			sent = true;
			const result = await op<{ receipt: string }>('policy.sign', { id, response });
			shown = null;
			if (/^[a-f0-9]{64}$/.test(result?.receipt ?? ''))
				note = 'Signed. The new checks apply from the next release on.';
			else problem = UNKNOWN;
		} catch (e) {
			// Once sent, a lost answer is read back from Live, never signed a second time.
			shown = null;
			const refused = e instanceof ApiError ? refusal(e.code, e.status) : null;
			problem = refused ?? (sent ? UNKNOWN : 'Live did not answer. Nothing was signed.');
		}
	});
	function close() {
		dialog?.close();
		void waiting.reload();
	}
</script>

{#if waiting.error}
	<p role="alert" class="error">{waiting.error}</p>
{/if}
{#if waiting.value}
	<button type="button" class="review text-sm" disabled={signing.busy} onclick={open}>
		Review change to the checks
	</button>
{/if}
<dialog
	class="radius-card"
	bind:this={dialog}
	aria-labelledby="policy-title"
	oncancel={(e) => {
		e.preventDefault();
		if (!signing.busy) close();
	}}
>
	<button type="button" class="close" disabled={signing.busy} onclick={close}>Close</button>
	<h2 id="policy-title">Change to the checks</h2>
	{#if shown}
		{@const selected = shown}
		{#if selected.about.intent}
			<p><strong>{selected.about.intent.name} · {selected.about.intent.title}</strong></p>
			{#if selected.about.intent.description}
				<p>{selected.about.intent.description}</p>
			{/if}
		{/if}
		<p>{headline(selected)}</p>
		<p class="meta">{effect(selected)}</p>
		{#each changeGroups(selected) as group (group.heading)}
			<section aria-label={group.heading}>
				<h3 class="text-md" class:stops={group.stops}>{group.heading}</h3>
				<ul>
					{#each group.items as item (item.name)}
						<li>
							<span>{item.title}</span>
							<div class="meta text-sm">{item.name} {item.path}</div>
							{#each item.notes as line (line)}
								<div class="text-sm">{line}</div>
							{/each}
						</li>
					{/each}
				</ul>
			</section>
		{/each}
		<button
			type="button"
			class="primary"
			disabled={signing.busy}
			onclick={() => signing.run(selected)}
		>
			{signing.busy ? 'Signing…' : 'Sign with passkey'}
		</button>
		<details>
			<summary class="text-sm">Technical details · {checkCode(selected.digest)}</summary>
			<dl class="text-sm">
				{#each Object.entries({
					'Review digest': selected.digest,
					Policy: selected.policy,
					Previous: selected.previous ?? 'None',
					Base: selected.base,
					Runner: selected.runner,
					Request: selected.id,
					'Predecessor request': selected.predecessor ?? 'None',
					'Rollback request': selected.rollback ?? 'None'
				}) as [label, value]}
					<dt>{label}</dt>
					<dd><code>{value}</code></dd>
				{/each}
				{#each selected.changes as change (change.id)}
					<dt>{change.name}</dt>
					<dd><code>{change.before ?? 'None'}</code> to <code>{change.after ?? 'None'}</code></dd>
				{/each}
			</dl>
		</details>
	{:else if note}
		<p role="status">{note}</p>
	{/if}
	{#if problem}
		<p role="alert" class="error">{problem}</p>
	{/if}
</dialog>

<style>
	.review {
		width: 100%;
		margin-bottom: 0.4rem;
	}
	dialog {
		width: min(40rem, 92vw);
		max-height: 85dvh;
		background: var(--card);
		color: var(--ink);
		border: none;
		overflow-wrap: anywhere;
		overscroll-behavior: contain;
	}
	dialog::backdrop {
		background: color-mix(in srgb, var(--ink) 45%, transparent);
	}
	.close {
		float: right;
	}
	.meta {
		color: var(--muted);
	}
	h3 {
		margin: 1rem 0 0.3rem;
	}
	ul {
		margin: 0 0 1rem;
		padding: 0;
		list-style: none;
	}
	li {
		border-top: 1px solid var(--line);
		padding: 0.5rem 0;
	}
	.stops {
		color: var(--red);
	}
	details {
		margin-top: 1rem;
	}
	summary {
		color: var(--muted);
		cursor: pointer;
	}
	dt {
		font-weight: 600;
	}
	dd {
		margin: 0 0 0.4rem;
	}
</style>
