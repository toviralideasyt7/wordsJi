<script lang="ts">
	import { tileGradient } from '$lib/tile';
	let {
		name,
		href,
		description,
		color,
		icon,
		isPopular = false,
		disabled = false,
		actionText = 'View',
	}: {
		name: string;
		href: string;
		description: string;
		color: string;
		icon: string;
		isPopular?: boolean;
		disabled?: boolean;
		actionText?: string;
	} = $props();

	function handleClick(e: MouseEvent) {
		if (disabled) e.preventDefault();
	}
</script>

<a
	{href}
	class="group block h-full w-full rounded-2xl border border-[#e5e5e5] bg-white p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_1px_0_rgba(26,26,26,0.04),0_12px_32px_-16px_rgba(26,26,26,0.18)] md:p-6 {disabled ? 'opacity-60 cursor-default' : ''}"
	onclick={handleClick}
>
	<div class="flex h-full flex-col">
		<div class="mb-4 flex items-start justify-between">
			<div class="flex size-12 items-center justify-center rounded-xl text-lg font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25)] {tileGradient(color)}">
				{icon}
			</div>
			{#if isPopular}
				<span class="rounded-full bg-[#0038ff] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-white">Popular</span>
			{/if}
		</div>

		<h3 class="mb-1.5 text-[17px] font-semibold tracking-[-0.01em] text-[#1a1a1a]">{name}</h3>
		<p class="flex-1 text-sm leading-relaxed text-[#767676]">
			{description}
		</p>

		{#if !disabled}
			<div class="mt-5 text-[11px] font-medium uppercase tracking-[0.14em] text-[#a8a8a8] transition-colors group-hover:text-[#0038ff]">
				{actionText}
			</div>
		{:else}
			<div class="mt-5 inline-block self-start rounded-md bg-[#f4f4f4] px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-[#767676]">
				Coming soon
			</div>
		{/if}
	</div>
</a>
