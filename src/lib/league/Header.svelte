<script lang="ts">
	// What stays on top of every screen a visitor sees, on glass.
	import { resolve } from '$app/paths';
	import Button from '../brand/Button.svelte';
	import Logo from '../Logo.svelte';
	import { rememberedMe } from '../session';
	import { OPEN } from './open';

	const known = !!rememberedMe();
</script>

<header class="glass">
	<a class="home text-lg" href={resolve('/')}><Logo size="2rem" />Maia City</a>
	<nav aria-label="League">
		<a class="board text-md" href={`${resolve('league/')}#board`}
			>{OPEN ? 'Leaderboard' : 'Nominees'}</a
		>
		{#if !known}
			<Button small href={`${resolve('/')}?v=signin`}>Sign in</Button>
		{/if}
		<Button small variant="primary" href={`${resolve('/')}?v=nominate`}>Nominate</Button>
	</nav>
</header>

<style>
	header {
		position: fixed;
		z-index: var(--z-header);
		top: calc(env(safe-area-inset-top) + var(--space-3));
		left: 50%;
		translate: -50%;
		width: min(72rem, calc(100vw - 2 * var(--space-4)));
		box-sizing: border-box;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-3) var(--space-2) var(--space-4);
		border-radius: var(--radius-pill);
		--round: var(--radius-pill);
		--gap: 5px;
	}
	a {
		text-decoration: none;
	}
	.home {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		font-family: var(--heading);
		font-weight: 600;
		white-space: nowrap;
	}
	nav {
		display: flex;
		align-items: center;
		gap: var(--space-4);
		font-weight: 600;
	}
	@media (max-width: 600px) {
		nav {
			gap: var(--space-2);
		}
		.board {
			display: none;
		}
	}
</style>
