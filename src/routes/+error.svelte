<script lang="ts">
	import { page } from '$app/state';

	let status = $derived(page.status || 404);
	let message = $derived(page.error?.message || 'Page not found');

	const gameLinks = [
		{ name: '5-Letter Wordle Solver', url: '/wordle-solver' },
		{ name: 'Quordle Solver', url: '/quordle-solver' },
		{ name: 'Phoodle Answer', url: '/phoodle-answer-today' },
		{ name: 'Semantle Answer', url: '/semantle-answer-today' }
	];
</script>

<svelte:head>
	<title>{status} Error</title>
	<meta name="description" content="Oops! Looks like you've landed on a missing page." />
	<meta name="robots" content="noindex, nofollow" />
</svelte:head>

<div class="flex min-h-[70vh] items-center justify-center p-4">
	<div class="w-full max-w-2xl rounded-[10px] border border-[#1a1a1a1a] bg-white p-8 text-center sm:p-12">
		<p class="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#767676]">Error {status}</p>
		<h1 class="mt-3 font-display text-7xl font-semibold tracking-tight text-[#1a1a1a] sm:text-8xl">{status}</h1>
		<h2 class="mt-4 font-display text-2xl font-semibold tracking-tight text-[#1a1a1a] sm:text-3xl">
			{status === 404 ? "We couldn't find that word..." : 'Oops! Something went wrong.'}
		</h2>
		<p class="mx-auto mb-10 mt-3 max-w-md text-lg leading-relaxed text-[#474747]">
			{status === 404
				? "Looks like you searched for a term that isn't in our dictionary. Don't worry, let's get you back to solving puzzles!"
				: message}
		</p>

		<div class="mb-8 grid grid-cols-1 gap-3 text-left sm:grid-cols-2">
			{#each gameLinks as link}
				<a
					href={link.url}
					class="group flex items-center justify-between gap-4 rounded-[10px] border border-[#1a1a1a1a] bg-white p-4 transition-colors hover:border-[#0038ff]"
				>
					<span class="font-semibold text-[#1a1a1a] group-hover:text-[#0038ff]">{link.name}</span>
					<span class="text-sm font-semibold text-[#0038ff]">Open →</span>
				</a>
			{/each}
		</div>

		<a
			href="/"
			class="inline-flex items-center justify-center gap-2 rounded-full bg-[#1a1a1a] px-8 py-3.5 font-semibold text-white transition-colors hover:bg-[#0038ff]"
		>
			<svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
				<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
			</svg>
			Return Home
		</a>
	</div>
</div>
