<script lang="ts">
  interface Props {
    gameName?: string;
    puzzleNumber?: string;
    dateLong?: string;
    answer?: string;
    archiveHref?: string;
  }

  let { gameName = 'Wordle', puzzleNumber = '', dateLong = '', answer = '', archiveHref = '' }: Props = $props();
</script>

{#if answer}
  <div class="rounded-3xl bg-white dark:bg-slate-800 border border-slate-100 dark:border-slate-700 p-6 shadow-sm">
    <h3 class="text-lg font-black text-slate-900 dark:text-slate-50 mb-3">Yesterday's {gameName} Answer</h3>
    <p class="text-slate-700 dark:text-slate-300">
      {gameName} #{puzzleNumber} ({dateLong}): <strong class="font-black text-slate-900 dark:text-slate-50">{answer}</strong>
    </p>
    {#if archiveHref}
      <p class="mt-3">
        <a href={archiveHref} class="text-sm font-semibold text-[#0038ff] underline underline-offset-2">See this day in the archive →</a>
      </p>
    {/if}
  </div>
{/if}
