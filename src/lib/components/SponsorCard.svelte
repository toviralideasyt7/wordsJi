<script lang="ts">
	import { SPONSORS } from '$lib/sponsors';
	import { tileGradient } from '$lib/tile';
</script>

<section aria-label="Sponsors" class="mx-auto max-w-[1200px] px-4 sm:px-8">
	<div class="overflow-hidden rounded-2xl border border-[#e5e5e5] bg-white">
		<p class="px-5 pt-5 text-[13px] font-medium text-[#767676] sm:px-6">Sponsored by</p>
		<div class="grid sm:grid-cols-2 lg:grid-cols-3">
			{#each SPONSORS as sponsor}
				<a
					href={sponsor.url}
					target="_blank"
					rel="sponsored noopener"
					class="group flex items-center gap-3.5 border-t border-[#eeeeee] px-5 py-4 transition-colors hover:bg-[#fafafa] sm:px-6"
				>
					<span class="flex size-10 shrink-0 items-center justify-center rounded-[10px] text-[15px] font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] {tileGradient(sponsor.color)}">
						{sponsor.letter}
					</span>
					<span class="min-w-0 flex-1">
						<span class="block truncate text-[14.5px] font-semibold text-[#1a1a1a]">{sponsor.name}</span>
						<span class="block text-[12.5px] leading-snug text-[#767676]">{sponsor.tagline}</span>
					</span>
					<svg class="h-4 w-4 shrink-0 text-[#c9c9cd] transition-transform group-hover:translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg>
				</a>
			{/each}
			<a
				href="/contact"
				class="group flex items-center gap-3.5 border-t border-[#eeeeee] bg-[#fdf6e0] px-5 py-4 transition-colors hover:bg-[#fbf0cd] sm:px-6 {SPONSORS.length === 0 ? 'sm:col-span-2 lg:col-span-3' : ''}"
			>
				<span class="flex size-10 shrink-0 items-center justify-center rounded-full bg-[#1a1a1a] font-display text-[16px] text-white">W</span>
				<span class="min-w-0 flex-1">
					<span class="block text-[14.5px] font-semibold text-[#1a1a1a]">Want one of these slots?</span>
					<span class="block text-[12.5px] text-[#767676]">Reach puzzle players every day.</span>
				</span>
				<span class="shrink-0 text-[13px] font-medium text-[#474747] group-hover:text-[#0038ff]">Contact us →</span>
			</a>
		</div>
	</div>
</section>
