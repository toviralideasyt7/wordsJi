<script lang="ts">
  /**
   * AnswerReveal — the single answer block for answer pages.
   *
   * Pure HTML + CSS reveal via native <details>/<summary>: zero JavaScript, so
   * the answer text is always present in the prerendered HTML for crawlers and
   * the reveal can never break. Exactly one of these should exist per page.
   *
   * The answer is shown as normal large text — no letter tiles, no card box.
   */
  let {
    gameName = 'Wordle',
    answer = '',
    puzzleNumber = '',
    dateLong = '',
    summaryLabel = '',
    id = 'answer-reveal',
    open = false
  }: {
    gameName?: string;
    answer: string;
    puzzleNumber?: string | number;
    dateLong?: string;
    summaryLabel?: string;
    id?: string;
    open?: boolean;
  } = $props();

  let label = $derived(summaryLabel || 'Reveal');
</script>

<details class="answer-reveal" {id} open={open || undefined}>
  <summary class="answer-reveal-summary">
    <span class="label-closed">{label}</span>
    <span class="label-open">Hide</span>
  </summary>

  <div class="answer-reveal-panel">
    <p class="answer-text">{answer}</p>
    {#if puzzleNumber || dateLong}
      <p class="answer-meta">
        {open ? 'The' : "Today's"} {gameName} answer{#if puzzleNumber} <strong>#{puzzleNumber}</strong>{/if}{#if dateLong} for {dateLong}{/if}.
      </p>
    {/if}
  </div>
</details>

<style>
  .answer-reveal {
    max-width: 42rem;
    margin: 0 auto;
    text-align: center;
  }
  .answer-reveal summary {
    list-style: none;
    cursor: pointer;
  }
  .answer-reveal summary::-webkit-details-marker {
    display: none;
  }
  .answer-reveal summary::marker {
    display: none;
  }
  .answer-reveal-summary {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 0.625rem 1.75rem;
    border-radius: 9999px;
    font-weight: 600;
    font-size: 0.875rem;
    line-height: 1.25;
    color: #fff;
    background-color: #2b8bf2;
    transition: background-color 0.2s ease, transform 0.15s ease;
  }
  .answer-reveal-summary:hover {
    background-color: #1f78dc;
  }
  .answer-reveal-summary:active {
    transform: scale(0.97);
  }
  .answer-reveal-summary:focus-visible {
    outline: 3px solid rgb(0 56 255 / 0.4);
    outline-offset: 2px;
  }
  .label-open {
    display: none;
  }
  .answer-reveal[open] .label-closed {
    display: none;
  }
  .answer-reveal[open] .label-open {
    display: inline;
  }
  .answer-reveal[open] .answer-reveal-summary {
    background-color: #14161c;
  }
  /* No card box: the answer reads as normal large text on the page. */
  .answer-reveal-panel {
    margin-top: 1.25rem;
    padding: 0.5rem;
    text-align: center;
  }
  .answer-text {
    font-size: 2.5rem;
    font-weight: 900;
    letter-spacing: 0.1em;
    line-height: 1.15;
    text-transform: uppercase;
    color: #0f172a;
    overflow-wrap: break-word;
  }
  @media (min-width: 640px) {
    .answer-text {
      font-size: 3rem;
    }
  }
  .answer-meta {
    margin-top: 1rem;
    font-size: 0.95rem;
    color: #475569;
  }
</style>
