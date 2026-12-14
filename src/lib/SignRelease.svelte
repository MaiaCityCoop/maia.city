<script lang="ts">
	import { ApiError, API_URL } from './api';
	import { short } from './format';
	// Only the attested snapshot reviewed here can be signed. Live verifies the passkey.
	import { action, op, query } from './data.svelte';
	import { startAuthentication } from '@simplewebauthn/browser';
	import { REPO } from './intents.svelte';
	import {
		cardOrder,
		chips,
		gateLine,
		gateOrder,
		numbersLine,
		principleLines,
		type Release,
		completeRenewal,
		fullDigest,
		reviewFailure,
		signLabel,
		slowLine
	} from './release-card';

	// I-291: the board leaves out its own card for an intent the review already shows.
	let {
		carried = $bindable([]),
		onOpen,
		deploying,
		revision
	}: {
		deploying: boolean;
		revision: string;
		carried?: string[];
		onOpen?: (name: string) => void;
	} = $props();

	let renewal = $state(false);
	const renewing = $derived(deploying && renewal);
	let held = $state<Release | null>(null);
	let problem = $state('');
	const pending = query(async () => {
		void revision;
		const renew = renewing;
		const r = await op<Release | null>('release.pending', { renew }).catch((e) => {
			throw Error(reviewFailure(e instanceof ApiError ? e.code : ''));
		});
		if (r && (renew ? !completeRenewal(r) : !!r.supersedes))
			throw Error(reviewFailure('incomplete_release_review'));
		return r;
	});
	const release = $derived(
		pending.error || !!pending.value?.supersedes !== renewing ? null : pending.value
	);
	let more = $state<Record<string, boolean>>({});
	$effect(() => {
		carried = release?.intents.map((i) => i.id) ?? [];
	});

	const signing = action(async (selected: Release) => {
		problem = '';
		let sent = false;
		try {
			const options = await op<Parameters<typeof startAuthentication>[0]['optionsJSON']>(
				'release.challenge',
				{ release: selected.id, digest: selected.digest, renew: !!selected.supersedes }
			);
			const response = await startAuthentication({ optionsJSON: options }).catch(
				(error: unknown) => {
					problem =
						error instanceof Error && error.name === 'NotAllowedError'
							? 'Passkey confirmation was canceled or timed out. No signature was sent.'
							: 'Passkey confirmation was unavailable. No signature was sent.';
					return null;
				}
			);
			if (!response) return;
			if (release?.digest !== selected.digest || pending.loading) {
				problem = reviewFailure('stale_review');
				return;
			}
			sent = true;
			const done = await op<{
				receipt: string;
				release: string;
				candidate: string;
				snapshot: string;
			}>('release.sign', {
				release: selected.id,
				renew: !!selected.supersedes,
				response
			});
			if (
				!fullDigest(done?.receipt) ||
				done.receipt === selected.supersedes ||
				done.release !== selected.id ||
				done.snapshot !== selected.snapshot ||
				done.candidate !== selected.candidate
			) {
				held = selected;
				return;
			}
			// Live starts the installation now. Unheard, its clock does within a minute.
			void fetch(`${API_URL}/jobs/advance`, { method: 'POST' }).catch(() => {});
			if (selected.supersedes) renewal = false;
			else await pending.reload();
		} catch (e) {
			if (sent && (!(e instanceof ApiError) || e.status >= 500 || e.status === 408))
				held = selected;
			else problem = reviewFailure(e instanceof ApiError ? e.code : '');
		}
	});
	const failed = $derived(pending.error ?? signing.error ?? problem);
	function signIt() {
		if (release && !held && !pending.loading && !signing.busy) void signing.run(release);
	}
</script>

{#if deploying && (!release || renewing)}
	<button
		type="button"
		class="sign radius-tile text-detail"
		disabled={pending.loading || signing.busy}
		onclick={() => {
			problem = '';
			renewal = !renewal;
		}}
	>
		{renewal ? 'Back to proposals' : 'Check renewed approvals'}
	</button>
	{#if renewing && !release && !failed && !pending.loading}
		<p>No release eligible for renewal.</p>
	{/if}
{/if}
{#if release}
	{#if release.slow}
		<p class="text-caption">
			{slowLine(release.slow.seconds, release.slow.limit)} This release may pass because it changes
			the delivery itself.
		</p>
	{/if}
	{#if !release.supersedes}
		{@render consent(release)}
	{/if}
	<!-- I-291: one compact card per intent (I-272's review): title, a chip row (loosens in red first)
     and its numbers; the First principles, the gate changes and the diff open on tap. I-14: the
     gate changes are part of what the signature covers. -->
	{#if release.supersedes}
		<section class="rcard radius-tile text-caption" aria-label="Renewal evidence">
			<strong>Snapshot {release.snapshot} · New PR approvals for the same archive</strong>
			<p>Signing replaces receipt <code>{release.supersedes}</code></p>
			{@render evidence(release)}
			<p>Review digest <code>{release.digest}</code></p>
			{#each release.approvals ?? [] as hash, index}
				<p>Approval {index + 1} <code>{hash}</code></p>
			{/each}
		</section>
	{:else}
		<details class="rcard radius-tile">
			<summary>Snapshot {release.snapshot} · {short(release.candidate, 10)}</summary>
			{@render evidence(release)}
		</details>
	{/if}
	<ul class="review text-caption" aria-label="What this release carries">
		{#each cardOrder(release.intents) as i (i.id)}
			<li class="rcard radius-tile">
				<details>
					<summary>
						<span class="rtitle"><b>{i.name}</b> {i.title}</span>
						{#if i.pr_chain?.length}
							<strong>PR replaced · #{i.pr_chain.join(' → #')} (current)</strong>
						{/if}
						<span class="chips">
							{#each chips(i) as c (c.text)}
								<span class="chip radius-pill text-fine" class:loud={c.loud}>
									{c.text}
								</span>
							{/each}
						</span>
						{#if i.numbers}
							<span class="meta text-fine">{numbersLine(i)}</span>
						{/if}
					</summary>
					<dl class="principles">
						{#each principleLines(i.principles) as p, k (k)}
							{@const key = `${i.id}:${k}`}
							<div>
								{#if p.label}
									<dt class="text-fine">{p.label}</dt>
								{/if}
								<dd class:clamp={!more[key]}>{p.text}</dd>
								{#if p.text.length > 90}
									<button
										type="button"
										class="more text-fine"
										onclick={() => (more[key] = !more[key])}
									>
										{more[key] ? 'less' : 'more'}
									</button>
								{/if}
							</div>
						{/each}
					</dl>
					{#if i.gates.length}
						<ul class="gates text-tiny" aria-label={`Gate changes by ${i.name}`}>
							{#each gateOrder(i.gates) as g (g.name)}
								<li title={g.title} class:loud={g.loosens}>{gateLine(g)}</li>
							{/each}
						</ul>
					{/if}
					<p class="links text-tiny">
						<a href={`${REPO}/compare/${i.base}...${i.head}`} target="_blank" rel="noreferrer"
							>Review diff</a
						>
						{#if onOpen}
							<button type="button" class="more text-fine" onclick={() => onOpen(i.name)}>
								open {i.name}
							</button>
						{/if}
					</p>
				</details>
			</li>
		{/each}
	</ul>
	{#if release.supersedes}
		{@render consent(release)}
	{/if}
{/if}
{#snippet evidence(release: Release)}
	<p>Candidate <code>{release.candidate}</code></p>
	<p>Release archive <code>{release.artifact}</code></p>
	<a href={`${REPO}/actions/runs/${release.stage.run_id}`} target="_blank" rel="noreferrer"
		>Review staging run</a
	>
	<p>Staging evidence <code>{release.stage.evidence}</code></p>
{/snippet}
{#snippet consent(release: Release)}
	<button
		type="button"
		class="sign radius-tile text-detail"
		disabled={!!held || signing.busy || pending.loading}
		title={`${release.name}: ${short(release.candidate)}, ${release.intents.map((i) => i.name).join(', ')}`}
		onclick={signIt}
	>
		{signing.busy
			? 'Signing...'
			: release.supersedes
				? 'Renew consent'
				: signLabel(release.intents)}
	</button>
{/snippet}
{#if held}
	<p class="note radius-tile text-sm" role="alert">
		Signature outcome unknown. Do not retry.
		<a href={`${API_URL}/release/${held.candidate}`} target="_blank" rel="noreferrer"
			>Check the receipt</a
		>
		for snapshot {held.snapshot} and confirm the archive before continuing.
	</p>
{/if}
{#if deploying}
	<p class="note radius-tile text-sm" role="status">Signed · awaiting Live confirmation</p>
{/if}
{#if failed}
	<p class="note radius-tile text-sm" role="alert">{failed}</p>
{/if}

<style>
	.review {
		list-style: none;
		margin: 0.35rem 0 0;
		padding: 0;
	}
	.rcard {
		overflow-wrap: anywhere;
		margin-top: 0.35rem;
		padding: 0.45rem 0.6rem;
		background: var(--card);
		box-shadow: var(--shadow);
		min-width: 0;
	}
	summary {
		cursor: pointer;
		list-style: none;
		display: grid;
		gap: 0.2rem;
	}
	summary::-webkit-details-marker {
		display: none;
	}
	/* Only the title is clamped. Keep the entire PR history visible before signing. */
	.rtitle {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		overflow-wrap: anywhere;
	}
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.25rem;
		max-height: 2.6rem;
		overflow: hidden;
	}
	.chip {
		padding: 0 0.4rem;
		background: var(--line);
		color: var(--muted);
		white-space: nowrap;
	}
	.chip.loud {
		background: var(--red);
		color: var(--card);
		font-weight: 700;
	}
	.meta {
		color: var(--muted);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	.principles {
		margin: 0.4rem 0 0;
	}
	.principles div + div {
		margin-top: 0.2rem;
	}
	dt {
		font-weight: 700;
		color: var(--muted);
	}
	dd {
		margin: 0;
		overflow-wrap: anywhere;
	}
	dd.clamp {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	.more {
		font-weight: inherit;
		border: 0;
		background: none;
		padding: 0;
		color: var(--muted);
		text-decoration: underline;
		cursor: pointer;
	}
	.gates {
		list-style: none;
		margin: 0.4rem 0 0;
		padding: 0;
		color: var(--muted);
	}
	.links {
		display: flex;
		gap: 0.6rem;
		margin: 0.35rem 0 0;
	}
	.loud {
		color: var(--red);
		font-weight: 700;
	}
	/* I-77: let the full warning wrap on narrow columns. */
	.sign {
		display: block;
		width: 100%;
		box-sizing: border-box;
		font-weight: 700;
		padding: 0.55rem 0.8rem;
		border: 0;
		background: var(--amber);
		color: var(--amber-ink);
		white-space: normal;
		overflow-wrap: anywhere;
		cursor: pointer;
		box-shadow: var(--shadow);
	}
	.sign:hover {
		filter: brightness(1.05);
	}
	.sign:disabled {
		opacity: 0.6;
		cursor: wait;
	}
	/* I-77: the signed state takes the same full-width slot as the button. */
	.note {
		display: block;
		width: 100%;
		box-sizing: border-box;
		margin: 0.35rem 0 0;
		padding: 0.45rem 0.8rem;
		background: color-mix(in srgb, var(--amber) 22%, var(--card));
		color: var(--ink);
	}
</style>
