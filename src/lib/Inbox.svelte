<script lang="ts">
	// I-148: every mail this environment sent or received, for admins only. Read-only: no compose,
	// no reply; a mail's HTML is never rendered, only its text is shown.
	// I-370: laid out like a mail app. A fixed-width list (day groups, one-line previews, the time on
	// the right, a status only when it is not the normal one) beside a reading pane; opening a mail
	// moves nothing in the list. Search and flows run on the server through mail.list. ?m=<id> opens
	// a mail; up and down move through the list. A phone shows one pane, with the shell's way back.
	import { op, query } from './data.svelte';
	import { mailTime, plural } from './format';
	import { byDay, initial, loudStatus } from './mail';
	import MailPane, { type FullMail } from './MailPane.svelte';
	import MailSearch from './MailSearch.svelte';
	import AsideNav from './shell/AsideNav.svelte';
	import { useShell } from './shell/slots.svelte';

	type Mail = Omit<FullMail, 'text' | 'html' | 'attachments' | 'events'> & { preview: string };
	type Counts = { all: number; out: number; in: number; flows: Record<string, number> };
	type List = { mails: Mail[]; total: number; counts: Counts };

	let { mail, onMail }: { mail: string | null; onMail: (id: string | null) => void } = $props();

	let shown = $state<'all' | 'out' | 'in'>('all');
	let flow = $state<string | null>(null);
	let q = $state('');
	const list = query(() =>
		op<List>('mail.list', {
			direction: shown === 'all' ? undefined : shown,
			flow: flow ?? undefined,
			q: q || undefined
		})
	);
	const open = query(() => (mail ? op<FullMail>('mail.get', { id: mail }) : Promise.resolve(null)));
	const mails = $derived(list.value?.mails ?? []);
	const groups = $derived(byDay(mails));
	const reading = $derived(open.value?.id === mail ? open.value : null);

	// The selected row stays in view (a deep link, the keys).
	let listEl = $state<HTMLElement>();
	$effect(() => {
		if (!mail || !listEl) return;
		listEl.querySelector<HTMLElement>(`[data-id="${mail}"]`)?.scrollIntoView({ block: 'nearest' });
	});

	function key(e: KeyboardEvent) {
		if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
		e.preventDefault();
		const at = mails.findIndex((m) => m.id === mail);
		const next = mails[e.key === 'ArrowDown' ? at + 1 : Math.max(0, at - 1)];
		if (!next) return;
		onMail(next.id);
		listEl?.querySelector<HTMLElement>(`[data-id="${next.id}"]`)?.focus();
	}

	// I-196: the filters are the left aside; an open mail's way back is the shell's (phones).
	useShell(() => ({
		left: filters,
		back: mail ? { to: 'inbox', onclick: () => onMail(null) } : undefined
	}));

	const FILTERS = [
		['all', 'All'],
		['out', 'Sent'],
		['in', 'Received']
	] as const;
	const flows = $derived(
		Object.entries(list.value?.counts.flows ?? {}).sort(([a], [b]) => a.localeCompare(b))
	);
	const pick = (f: () => void) => () => {
		f();
		onMail(null);
	};
</script>

<section class="inbox" class:reading={!!mail} aria-label="Inbox">
	<div class="list card">
		<div class="toolbar">
			<MailSearch onSearch={(s) => (q = s)} />
			<p class="count text-xs" aria-live="polite">
				{list.value ? plural(list.value.total, 'mail') : ''}
			</p>
		</div>
		{#if list.error}
			<p class="error spaced" role="alert">{list.error}</p>
		{/if}
		{#if open.error}
			<p class="error spaced" role="alert">{open.error}</p>
		{/if}
		{#if !list.value && list.loading}
			<p class="quiet" role="status" aria-busy="true">Loading…</p>
		{:else if list.value && mails.length === 0}
			<p class="quiet">{q ? 'No mail matches.' : 'No mail yet.'}</p>
		{:else}
			<!-- The keys reach the list from its focused row buttons: up and down move between them. -->
			<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
			<ol bind:this={listEl} onkeydown={key} aria-busy={list.loading}>
				{#each groups as g (g.label)}
					<li class="day">
						<h3 class="text-xs">{g.label}</h3>
						<ul>
							{#each g.mails as m (m.id)}
								{@const who = m.direction === 'out' ? m.to : m.from}
								{@const loud = loudStatus(m.status)}
								<li>
									<button
										type="button"
										class="row plain"
										class:on={m.id === mail}
										aria-current={m.id === mail ? 'true' : undefined}
										data-id={m.id}
										onclick={() => onMail(m.id)}
									>
										<span class="mark" aria-hidden="true">{initial(who)}</span>
										<span class="who">
											<small>{m.direction === 'out' ? 'To' : 'From'}</small>
											{who}
										</span>
										<time class="when text-xs" datetime={m.created_at}>
											{mailTime(m.created_at)}
										</time>
										<span class="subject">{m.subject || '(no subject)'}</span>
										<span class="preview text-sm">{m.preview}</span>
										{#if m.flow || loud}
											<span class="tags text-xs">
												{#if m.flow}
													<span class="tag">{m.flow}</span>
												{/if}
												{#if loud}
													<span class="tag loud">{loud}</span>
												{/if}
											</span>
										{/if}
									</button>
								</li>
							{/each}
						</ul>
					</li>
				{/each}
			</ol>
		{/if}
	</div>
	<MailPane mail={reading} loading={!!mail && open.loading} />
</section>

{#snippet filters()}
	<AsideNav
		heading="Mail"
		items={FILTERS.map(([key, label]) => ({
			key,
			label,
			count: list.value?.counts[key],
			on: shown === key,
			pick: pick(() => (shown = key))
		}))}
	/>
	{#if flows.length}
		<AsideNav
			heading="Flows"
			items={[
				{ key: '', label: 'Every flow', on: flow === null, pick: pick(() => (flow = null)) },
				...flows.map(([key, n]) => ({
					key,
					label: key,
					count: n,
					on: flow === key,
					pick: pick(() => (flow = key))
				}))
			]}
		/>
	{/if}
{/snippet}

<style>
	/* Two panes that fill the content area: the list keeps its width whatever is open. */
	.inbox {
		--mail-list: 24rem;
		display: grid;
		grid-template-columns: var(--mail-list) minmax(0, 1fr);
		gap: var(--space-4);
		height: calc(100dvh - 6.5rem - var(--bar-room));
		min-height: 24rem;
	}
	.list {
		display: flex;
		flex-direction: column;
		min-height: 0;
		overflow: hidden;
	}
	.toolbar {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3);
		border-bottom: 1px solid var(--line);
	}
	.count {
		margin: 0;
		color: var(--muted);
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	ol,
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	ol {
		flex: 1;
		overflow-y: auto;
		padding: 0 var(--space-2) var(--space-3);
	}
	h3 {
		position: sticky;
		top: 0;
		z-index: var(--z-raised);
		margin: 0;
		padding: var(--space-3) var(--space-2) var(--space-1);
		background: var(--card);
		color: var(--muted);
		font-weight: 600;
	}
	.row {
		display: grid;
		grid-template-columns: 2rem minmax(0, 1fr) auto;
		column-gap: var(--space-3);
		width: 100%;
		padding: var(--space-2);
		border-radius: var(--radius-sm);
		text-align: left;
	}
	.row:hover {
		background: var(--card-2);
	}
	.row.on {
		background: var(--card-2);
		box-shadow: var(--shadow);
	}
	.mark {
		grid-row: 1 / span 3;
		display: grid;
		place-items: center;
		width: 2rem;
		height: 2rem;
		border-radius: var(--radius-pill);
		background: var(--navy);
		color: var(--navy-ink);
		font-weight: 600;
	}
	.who,
	.subject,
	.preview {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.who {
		color: var(--ink);
		font-weight: 600;
	}
	.who small {
		color: var(--muted);
		font-weight: 400;
	}
	.when {
		color: var(--muted);
		align-self: baseline;
		font-variant-numeric: tabular-nums;
	}
	.subject,
	.preview,
	.tags {
		grid-column: 2 / -1;
	}
	.preview {
		color: var(--muted);
	}
	.tags {
		display: flex;
		gap: var(--space-1);
		margin-top: var(--space-1);
	}
	.tag {
		padding: 0 var(--space-2);
		border: 1px solid var(--line);
		border-radius: var(--radius-pill);
		color: var(--muted);
	}
	.tag.loud {
		color: var(--red);
		border-color: currentColor;
	}
	.quiet {
		margin: var(--space-6) var(--space-4);
		color: var(--muted);
		text-align: center;
	}
	/* A phone: one pane at a time; an open mail takes the screen, the shell's back returns. */
	@media (max-width: 719px) {
		.inbox {
			grid-template-columns: minmax(0, 1fr);
		}
		.inbox.reading .list,
		.inbox:not(.reading) :global(.pane) {
			display: none;
		}
	}
</style>
