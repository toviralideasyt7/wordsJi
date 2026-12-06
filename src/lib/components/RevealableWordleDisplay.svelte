<script lang="ts">
  import AnswerReveal from './AnswerReveal.svelte';

  /**
   * CSS-only Wordle answer reveal. The answer tiles live inside a native
   * <details> element (see AnswerReveal): zero JavaScript, always in the HTML.
   */
  let {
    word,
    number,
    date,
    days_since_launch,
    startOpen = false,
  }: {
    word: string;
    number: number;
    date: string;
    days_since_launch?: number;
    startOpen?: boolean;
    onReveal?: () => void;
  } = $props();
</script>

<div class="max-w-3xl mx-auto px-2 py-2">
  <div class="text-center mb-6">
    <div class="relative inline-block">
      <h2 class="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-50">
        Wordle answer for {date}
      </h2>
      <div class="absolute -bottom-1 left-0 right-0 h-1 bg-slate-900 rounded-full"></div>
    </div>
    {#if days_since_launch}
      <p class="text-slate-500 dark:text-slate-400 mt-2">
        Day {days_since_launch} since launch
      </p>
    {/if}
  </div>

  <AnswerReveal
    gameName="Wordle"
    answer={word}
    puzzleNumber={number}
    dateLong={date}
    id="wordle-answer-reveal"
    open={startOpen}
  />
</div>
