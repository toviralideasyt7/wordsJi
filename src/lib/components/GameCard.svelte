<script lang="ts">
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
	class="group block h-full w-full rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 transition-colors duration-200 hover:bg-[#eff2ff] dark:hover:bg-slate-700/60 {disabled ? 'opacity-60 cursor-default' : ''}"
	onclick={handleClick}
>
	<div class="p-5 h-full flex flex-col justify-between">
		<div>
			<div class="flex justify-between items-start mb-4">
				<div class="bg-gradient-to-br {color} w-11 h-11 flex items-center justify-center rounded-xl text-white text-xl font-bold">
					{icon}
				</div>
				{#if isPopular}
					<span class="font-mono text-[10px] px-2 py-0.5 rounded-full border border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400 uppercase tracking-wider">
						Popular
					</span>
				{/if}
			</div>

			<h3 class="text-lg font-bold text-slate-900 dark:text-slate-50 mb-1.5 tracking-tight">{name}</h3>
			<p class="text-slate-500 dark:text-slate-400 text-sm leading-relaxed">
				{description}
			</p>
		</div>

		<div class="mt-5">
			{#if !disabled}
				<div class="inline-flex items-center font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
					{actionText}
					<svg class="w-3.5 h-3.5 ml-1.5 transform group-hover:translate-x-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
						<path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M9 5l7 7-7 7" />
					</svg>
				</div>
			{:else}
				<div class="inline-block bg-slate-100 dark:bg-slate-700 rounded-md px-2.5 py-1 font-mono text-[10px] text-slate-500 dark:text-slate-400 uppercase tracking-wider">
					Coming Soon
				</div>
			{/if}
		</div>
	</div>
</a>
