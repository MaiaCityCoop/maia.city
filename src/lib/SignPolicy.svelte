<script lang="ts">
	import { startAuthentication } from '@simplewebauthn/browser';
	import { ENV_NAME } from './api';
	import { action, op } from './data.svelte';

	type Policy = {
		id: string;
		intent: string | null;
		predecessor: string | null;
		rollback: string | null;
		digest: string;
		base: string;
		runner: string;
		policy: string;
		previous: string | null;
		mode: 'install' | 'rotate' | 'rollback';
		checks: number;
		changes: { id: string; name: string; before: string | null; after: string | null }[];
	};

	let dialog = $state<HTMLDialogElement>();
	let pending = $state.raw<Policy | null>(null);
	let note = $state('');
	let receipt = $state('');
	let expected = $state('');
	const matches = $derived(
		/^[a-f0-9]{64}$/.test(expected.trim()) && expected.trim() === pending?.digest
	);
	const review = action(async (selected?: Policy) => {
		note = '';
		receipt = '';
		if (!selected) {
			expected = '';
			pending = null;
			if (!dialog) return;
			dialog.showModal();
			dialog.scrollTop = 0;
			pending = await op<Policy | null>('policy.pending');
			if (!pending) note = 'No policy is waiting for review.';
			return;
		}
		if (selected !== pending || !matches) return;
		const { id, digest } = selected;
		const optionsJSON = await op<
			Parameters<typeof startAuthentication>[0]['optionsJSON'] & { digest: string }
		>('policy.challenge', { id, digest });
		if (optionsJSON.digest !== digest) {
			pending = null;
			throw new Error('Challenge digest mismatch. Reopen the policy review.');
		}
		const response = await startAuthentication({ optionsJSON });
		// Once submitted, a lost response must be reconciled before another review.
		pending = null;
		note = 'Check the signed policy in Live before starting another review.';
		const result = await op<{ receipt: string }>('policy.sign', { id, response });
		if (typeof result?.receipt !== 'string' || !/^[a-f0-9]{64}$/.test(result.receipt))
			throw new Error('Missing policy receipt.');
		receipt = result.receipt;
		note = 'Policy signed. Release approval is separate.';
	});
</script>

{#if ENV_NAME === 'live'}
	<button type="button" class="review text-sm" disabled={review.busy} onclick={() => review.run()}>
		Review policy
	</button>
	<dialog
		class="radius-card"
		bind:this={dialog}
		aria-labelledby="policy-title"
		oncancel={(e) => {
			if (review.busy) e.preventDefault();
		}}
	>
		<button type="button" class="close" disabled={review.busy} onclick={() => dialog?.close()}>
			Close
		</button>
		<h2 id="policy-title">Verification policy</h2>
		{#if pending}
			{@const selected = pending}
			<p>
				<strong>Policy {selected.mode}</strong> · {selected.checks} checks ·
				{selected.changes.length} changes ·
				<strong class="retire">
					{selected.changes.filter((c) => c.after === null).length} retirements
				</strong>
			</p>
			<p>Signing installs this verification policy on Live. It never deploys code.</p>
			<dl>
				{#each Object.entries({
					Request: selected.id,
					Intent: selected.intent ?? 'None',
					'Predecessor request': selected.predecessor ?? 'None',
					'Rollback request': selected.rollback ?? 'None',
					Base: selected.base,
					Runner: selected.runner,
					Previous: selected.previous ?? 'None',
					Policy: selected.policy,
					'Review digest': selected.digest
				}) as [label, value]}
					<dt>{label}</dt>
					<dd><code>{value}</code></dd>
				{/each}
			</dl>
			<ol>
				{#each selected.changes as change}
					<li>
						<strong class:retire={change.after === null}>
							{change.after === null ? 'Retire' : change.before === null ? 'Add' : 'Update'}
							{change.name}
						</strong>
						<div>Gate ID <code>{change.id}</code></div>
						{#if change.before !== null}
							<div>Before <code>{change.before}</code></div>
						{/if}
						{#if change.after !== null}
							<div>After <code>{change.after}</code></div>
						{/if}
					</li>
				{/each}
			</ol>
			<label for="staged-digest">Staged review digest</label>
			<p id="digest-source">
				Paste the full 64-character digest from the operator’s staging output. Use the digest field.
				The policy field identifies a different hash.
			</p>
			<textarea
				id="staged-digest"
				rows="3"
				bind:value={expected}
				autocomplete="off"
				autocapitalize="off"
				spellcheck="false"
				aria-describedby="digest-source digest-status"
				aria-invalid={!!expected && !matches}
				disabled={review.busy}
			></textarea>
			<p id="digest-status" role="status" class:retire={!!expected && !matches}>
				{expected
					? matches
						? 'Review digests match.'
						: 'Digest mismatch. Check the staged request before signing.'
					: ''}
			</p>
			<button
				type="button"
				class="primary"
				disabled={review.busy || !matches}
				onclick={() => review.run(selected)}
			>
				{review.busy ? 'Signing…' : 'Sign policy with passkey'}
			</button>
		{:else}
			<p role="status">{review.busy ? (note ? 'Signing…' : 'Loading policy…') : note}</p>
		{/if}
		{#if receipt}
			<p>Save this receipt for the operator to compare with Live.</p>
			<code>{receipt}</code>
		{/if}
		{#if review.error}
			<p role="alert" class="error">{review.error}</p>
		{/if}
	</dialog>
{/if}

<style>
	textarea,
	.review {
		width: 100%;
		margin-bottom: 0.4rem;
	}
	dialog {
		width: min(44rem, 92vw);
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
	dt {
		font-weight: 700;
	}
	dd {
		margin: 0 0 0.45rem;
	}
	li {
		border-top: 1px solid var(--line);
		padding: 0.55rem 0;
	}
	.retire {
		color: var(--red);
	}
</style>
