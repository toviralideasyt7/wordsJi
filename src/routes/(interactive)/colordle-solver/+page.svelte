<script lang="ts">
  import { onMount } from 'svelte';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
import AuthorCard from '$lib/components/AuthorCard.svelte';
  import StaticArticle from '$lib/components/StaticArticle.svelte';
  import { SATWIK_SAMANTA_AUTHOR_NAME, SATWIK_SAMANTA_AUTHOR_IMAGE, SATWIK_SAMANTA_AUTHOR_DESCRIPTION } from '$lib/authors';

  // Article arrives from the server load (see +page.server.ts) instead of importing the registry.
  let { data } = $props();
  import {
    generateBreadcrumbSchema,
    generateHowToSchema,
    stripStructuredDataTypes,
    generateWebPageSchema
  } from '$lib/seo';
  import type { ColorData, NearMissCandidate } from '$lib/colordle';

  type ColordleRuntime = Pick<
    typeof import('$lib/colordle'),
    'getAllColors' | 'getUniqueTargetColors' | 'findBestCandidates' | 'findNearMissCandidates' | 'rankColorSuggestions'
  >;

  let colordleRuntimePromise: Promise<ColordleRuntime> | null = null;

  // State
  let allColors = $state<ColorData[]>([]);
  let candidates = $state<ColorData[]>([]);
  let nearMisses = $state<NearMissCandidate[]>([]);
  let history = $state<{ guess: ColorData; percent: number }[]>([]);

  let guessInput = $state('');
  let percentageInput = $state('');
  let loading = $state(true);
  let loadingError = $state<string | null>(null);
  let processing = $state(false);

  let selectedGuess = $state<ColorData | null>(null);
  let displayLimit = $state(12);
  // Dead-click fix: the Filter button used to be `disabled` until both fields
  // were filled, so clicks on it did nothing at all. It is now always
  // clickable and explains what is missing via this inline hint instead.
  let filterHint = $state('');
  let colordleRuntime = $state<ColordleRuntime | null>(null);
  let runtimeBootstrapped = $state(false);

  function loadColordleRuntime(): Promise<ColordleRuntime> {
    if (!colordleRuntimePromise) {
      colordleRuntimePromise = import('$lib/colordle').then((module) => ({
        getAllColors: module.getAllColors,
        getUniqueTargetColors: module.getUniqueTargetColors,
        findBestCandidates: module.findBestCandidates,
        findNearMissCandidates: module.findNearMissCandidates,
        rankColorSuggestions: module.rankColorSuggestions
      }));
    }

    return colordleRuntimePromise;
  }

  async function ensureColordleRuntime(): Promise<ColordleRuntime | null> {
    if (colordleRuntime) return colordleRuntime;

    loading = true;

    try {
      const runtime = await loadColordleRuntime();
      colordleRuntime = runtime;
      allColors = runtime.getAllColors();
      candidates = runtime.getUniqueTargetColors();
      return runtime;
    } catch {
      loadingError = 'Failed to load the Colordle solver data.';
      return null;
    } finally {
      loading = false;
    }
  }

  function bootstrapColordleRuntime() {
    if (runtimeBootstrapped) return;
    runtimeBootstrapped = true;
    void ensureColordleRuntime();
  }

  let suggestions = $derived.by(() => {
    if (guessInput.trim().length < 2 || selectedGuess?.name === guessInput || !colordleRuntime) return [];
    // CD-02: exact name (e.g. "Red" for "red") ranks first.
    return colordleRuntime.rankColorSuggestions(allColors, guessInput, 20);
  });

  function recomputeCandidates() {
    if (!colordleRuntime) return;
    const allTargets = colordleRuntime.getUniqueTargetColors();
    candidates = history.length === 0 ? allTargets : colordleRuntime.findBestCandidates(allTargets, history);
    // CD-01: zero exact matches -> closest near-misses, not a dead end.
    nearMisses =
      candidates.length === 0 && history.length > 0
        ? colordleRuntime.findNearMissCandidates(allTargets, history, 12)
        : [];
  }

  function handleAddStep() {
    if (processing) return;
    if (!colordleRuntime) {
      filterHint = 'The solver is still loading — try again in a moment.';
      return;
    }
    if (!selectedGuess) {
      filterHint = 'Pick a color from the suggestions first.';
      return;
    }
    if (!percentageInput) {
      filterHint = 'Enter the similarity % score first.';
      return;
    }
    const percent = parseFloat(percentageInput);
    if (isNaN(percent) || percent < 0 || percent > 100) {
      filterHint = 'Enter a valid percentage between 0 and 100.';
      return;
    }
    const duplicate = history.find((item) => item.guess.name === selectedGuess?.name);
    if (duplicate) {
      filterHint =
        duplicate.percent === percent
          ? `${selectedGuess.name} at ${percent}% is already in your guess history.`
          : `${selectedGuess.name} is already in your history at ${duplicate.percent}%. Remove that entry first if the percentage was wrong.`;
      return;
    }
    filterHint = '';
    processing = true;
    const newHistoryItem = { guess: selectedGuess, percent };
    history = [...history, newHistoryItem];
    recomputeCandidates();
    guessInput = '';
    percentageInput = '';
    selectedGuess = null;
    processing = false;
    displayLimit = 12;
  }

  function handleReset() {
    if (!colordleRuntime) return;
    history = [];
    nearMisses = [];
    candidates = colordleRuntime.getUniqueTargetColors();
    guessInput = '';
    percentageInput = '';
    selectedGuess = null;
    displayLimit = 12;
  }

  function handleSelectFromSuggestion(color: ColorData) {
    selectedGuess = color;
    guessInput = color.name;
    filterHint = '';
  }

  function handleRemoveHistoryItem(idx: number) {
    if (!colordleRuntime) return;
    history = history.filter((_: any, i: number) => i !== idx);
    recomputeCandidates();
  }

  function handleGuessInput(value: string) {
    guessInput = value;
    if (selectedGuess && value !== selectedGuess.name) selectedGuess = null;
  }

  onMount(() => {
    const startOnInteraction = () => {
      bootstrapColordleRuntime();
    };
    const scheduleIdleLoad = () => {
      const run = () => {
        bootstrapColordleRuntime();
      };

      if ('requestIdleCallback' in window) {
        const idleId = window.requestIdleCallback(run, { timeout: 2000 });
        return () => window.cancelIdleCallback(idleId);
      }

      const timeoutId = globalThis.setTimeout(run, 1200);
      return () => globalThis.clearTimeout(timeoutId);
    };

    document.addEventListener('pointerdown', startOnInteraction, {
      once: true,
      passive: true,
      capture: true
    });
    document.addEventListener('focusin', startOnInteraction, { once: true, capture: true });
    window.addEventListener('keydown', startOnInteraction, { once: true });
    const cancelIdleLoad =
      document.readyState === 'complete'
        ? scheduleIdleLoad()
        : (() => {
            let cancel = () => {};
            const handleLoad = () => {
              cancel = scheduleIdleLoad();
            };
            window.addEventListener('load', handleLoad, { once: true });
            return () => {
              window.removeEventListener('load', handleLoad);
              cancel();
            };
          })();

    return () => {
      document.removeEventListener('pointerdown', startOnInteraction, true);
      document.removeEventListener('focusin', startOnInteraction, true);
      window.removeEventListener('keydown', startOnInteraction);
      cancelIdleLoad();
    };
  });


const jsonLdSchema = JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    generateWebPageSchema(
      'Colordle Solver, Helper & Color Finder',
      'Filter Colordle candidates by entering your guess and percentage score. Find the daily color answer faster.',
      'https://wordauditor.com/colordle-solver',
      {
        image: 'https://wordauditor.com/images/colordle-solver.webp'
      }
    ),
    {
      '@type': 'WebApplication',
      name: 'Colordle Solver',
      description: 'Filter Colordle candidates by named color and similarity percentage.',
      applicationCategory: 'Game',
      operatingSystem: 'Any',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
    },
    generateHowToSchema('How to use the Colordle Solver', [
      { name: 'Make your first guess in Colordle', text: 'Start with a broad color like Red, Blue, or Yellow. These span the color wheel and give you the most information about the target hue.' },
      { name: 'Note the similarity percentage', text: 'Colordle tells you how close your guess is as a percentage. Higher means closer. Write down the color name and percentage.' },
      { name: 'Enter your guess in the solver', text: 'Search for the color name in the solver input, select it from the dropdown, then type the similarity percentage in the second field.' },
      { name: 'Click Filter Results', text: 'The solver narrows the candidate list to colors that would produce a similar similarity score to your guess.' },
      { name: 'Pick the top candidate as your next guess', text: 'Choose a color from the filtered results, guess it in Colordle, then add the new percentage to the solver to filter again.' },
    ]),
    generateBreadcrumbSchema([
      { name: 'Home', url: 'https://wordauditor.com' },
      { name: 'Solver', url: 'https://wordauditor.com/solver' },
      { name: 'Colordle Solver', url: 'https://wordauditor.com/colordle-solver' }
    ]),
  ],
});

  const steps = [
    { label: 'Step 1', text: 'Search and select a color name from the game' },
    { label: 'Step 2', text: 'Enter the similarity % score you received' },
    { label: 'Step 3', text: 'Find the answer from filtered results' },
  ];

  const stepIcons = ['1', '2', '3'];

  const howToSteps = [
    { num: '1', text: 'Type a color name in the search box — "Sky Blue", "Coral", whatever you guessed in Colordle' },
    { num: '2', text: 'Enter the percentage score Colordle gave you (the one below your guess, like "34%")' },
    { num: '3', text: 'Hit Filter Results — the solver shows colors that would return that same percentage' },
    { num: '4', text: 'Pick one from the filtered list as your next guess, then repeat until you hit 100%' },
  ];

  const moreLinks = [
    { href: '/colordle-answer-today', label: "Today's Answer" },
    { href: '/colordle-archive', label: 'Full Archive' },
  ];
</script>

<svelte:head>
  <title>Colordle Solver, Helper & Color Finder</title>
  <meta name="description" content="Enter your Colordle guess and its percentage score. The solver filters thousands of named colours to find the candidates that match your result." />
  <meta name="keywords" content="Colordle Solver, Colordle Answer, Color Puzzle, Colordle Help, Colordle Cheat" />
  <link rel="canonical" href="https://wordauditor.com/colordle-solver" />
  <meta property="og:title" content="Colordle Solver, Helper & Color Finder" />
  <meta property="og:description" content="Use our Colordle solver to filter named colors by similarity percentage and find the exact daily answer faster." />
  <meta property="og:url" content="https://wordauditor.com/colordle-solver" />
  <meta property="og:site_name" content="WordAuditor" />
  <meta property="og:type" content="website" />
  <meta property="og:image" content="https://wordauditor.com/images/colordle-solver.webp" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="Colordle Solver" />
  <meta name="twitter:description" content="Filter Colordle guesses by percentage similarity and find the exact color match with WordAuditor." />
  <meta name="twitter:image" content="https://wordauditor.com/images/colordle-solver.webp" />
  {@html `<script type="application/ld+json">${stripStructuredDataTypes(jsonLdSchema, ['FAQPage', 'HowTo']) ?? jsonLdSchema}</script>`}
</svelte:head>

<section class="min-h-screen bg-slate-50">
  <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
    <Breadcrumbs hideSchema={true} />
  </div>

  <!-- Hero Banner -->
  <section class="mx-auto max-w-5xl px-4 pb-8 sm:px-6 lg:px-8">
    <div class="rounded-[10px] border border-[#e5e5e5] bg-white px-6 py-10 text-center space-y-4">
      <p class="inline-flex rounded-full bg-[#f6f6f7] px-4 py-2 font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#767676]">Daily Color Puzzle</p>
      <h1 class="text-4xl font-black text-[#1a1a1a] sm:text-5xl">Colordle Solver</h1>
      <p class="text-lg text-[#474747] max-w-2xl mx-auto leading-relaxed">Enter color guesses and their similarity percentages. The solver filters named colors by Delta E distance to find the exact daily answer.</p>
    </div>
  </section>

  <!-- Intent split: answer-seekers go to the daily page, solvers stay -->
  <section class="mx-auto max-w-5xl px-4 pb-6 sm:px-6 lg:px-8">
    <div class="rounded-[10px] border border-[#e5e5e5] bg-white px-5 py-4 text-sm leading-relaxed text-[#474747]">
      Looking for today's answer instead? For today's hints and the confirmed answer, see
      <a href="/colordle-answer-today" class="font-bold text-[#0038ff] underline-offset-4 hover:underline">Today's Colordle Answer →</a>
    </div>
  </section>

  <!-- Short how-to -->
  <section class="mx-auto max-w-5xl px-4 pb-8 sm:px-6 lg:px-8">
    <div class="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
      <h2 class="text-lg font-extrabold tracking-tight text-slate-900">How to use the Colordle solver</h2>
      <ol class="mt-3 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-slate-600">
        <li>Search the color name you guessed in Colordle and pick it from the dropdown.</li>
        <li>Enter the similarity percentage Colordle showed under your guess.</li>
        <li>Hit Filter Results, then use a top candidate as your next guess and repeat until you hit 100%.</li>
      </ol>
    </div>
  </section>

  <!-- Main Solver Area -->
  <div
    class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12"
    style="min-height: 800px;"
  >
    {#if loading}
      <div class="flex justify-center items-center" style="min-height: 800px;">
        <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-teal-500"></div>
      </div>
    {:else if loadingError}
      <div class="max-w-2xl mx-auto rounded-2xl border border-red-200 bg-red-50 px-6 py-5 text-center text-red-700 shadow-sm">
        {loadingError}
      </div>
    {:else}
      <div class="grid lg:grid-cols-12 gap-6">
        <!-- Left Panel: Input + History -->
        <div class="lg:col-span-5 space-y-5">
          <!-- Input Card -->
          <div class="bg-white rounded-2xl border border-slate-200 p-6">
            <div class="flex items-center gap-3 mb-6">
              <div class="w-10 h-10 rounded-xl bg-[#1a1a1a] flex items-center justify-center text-white">
                <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-4.35-4.35M17 10.5a6.5 6.5 0 11-13 0 6.5 6.5 0 0113 0z" /></svg>
              </div>
              <div>
                <h2 class="text-lg font-bold text-slate-900">Enter Guess Data</h2>
                <p class="text-xs text-slate-500">Search a color, then enter the % score</p>
              </div>
            </div>

            <div class="space-y-4">
              <!-- Color Name Input -->
              <div class="relative">
                <label for="colorNameInput" class="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5 block">Color Name</label>
                <div class="relative">
                  <input
                    id="colorNameInput"
                    type="text"
                    value={guessInput}
                    oninput={(e) => { filterHint = ''; handleGuessInput((e.target as HTMLInputElement).value); }}
                    placeholder="e.g. Flax, Sky Blue, Coral"
                    class="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3.5 pr-12 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-slate-900 placeholder-slate-400 transition-all"
                  />
                  {#if selectedGuess}
                    <div class="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                      <div
                        class="w-7 h-7 rounded-lg border-2 border-white shadow-sm"
                        style="background-color: {selectedGuess.hex}"
                      ></div>
                      <span class="text-teal-500">✓</span>
                    </div>
                  {/if}
                </div>

                <!-- Suggestions Dropdown -->
                {#if suggestions.length > 0}
                  <div class="absolute z-30 w-full mt-2 bg-white border border-slate-200 rounded-xl max-h-60 overflow-y-auto">
                    {#each suggestions as s}
                      <button
                        onclick={() => handleSelectFromSuggestion(s)}
                        class="w-full text-left px-4 py-3 hover:bg-slate-50 transition-colors flex items-center gap-3 border-b border-slate-100 last:border-0"
                      >
                        <div
                          class="w-7 h-7 rounded-lg border border-slate-200 shrink-0 shadow-sm"
                          style="background-color: {s.hex}"
                        ></div>
                        <div class="flex-1 min-w-0">
                          <span class="text-sm font-medium text-slate-800 truncate block">{s.name}</span>
                          <span class="text-xs text-slate-400 font-mono">{s.hex}</span>
                        </div>
                      </button>
                    {/each}
                  </div>
                {/if}
              </div>

              <!-- Percentage Input -->
              <div>
                <label for="similarityInput" class="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5 block">Similarity %</label>
                <input
                  id="similarityInput"
                  type="number"
                  step="0.01"
                  value={percentageInput}
                  oninput={(e) => { filterHint = ''; percentageInput = (e.target as HTMLInputElement).value; }}
                  placeholder="e.g. 50.18"
                  class="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-3.5 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent text-slate-900 placeholder-slate-400 font-mono transition-all"
                  onkeydown={(e) => { if ((e as KeyboardEvent).key === 'Enter') handleAddStep(); }}
                />
              </div>

              <!-- Submit Button -->
              <button
                onclick={handleAddStep}
                disabled={processing}
                class="w-full font-bold py-3.5 rounded-xl transition-all flex items-center justify-center gap-2 {selectedGuess && percentageInput && !processing
                  ? 'bg-slate-900 hover:from-teal-700 hover:to-teal-800 text-white shadow-teal-500/20 hover:shadow-teal-500/30'
                  : 'bg-slate-200 text-slate-500 hover:bg-slate-300 shadow-none cursor-pointer'}"
                aria-describedby={filterHint ? "filter-hint" : undefined}
              >
                {#if processing}
                  <span class="flex items-center gap-2"><span class="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></span> Calculating...</span>
                {:else}
                  Filter Results →
                {/if}
              </button>
              {#if filterHint}
                <p id="filter-hint" role="status" class="text-sm font-medium text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2.5">
                  {filterHint}
                </p>
              {/if}
            </div>
          </div>

          <!-- Guess History -->
          {#if history.length > 0}
            <div class="bg-white rounded-2xl border border-slate-200 p-6">
              <div class="flex items-center justify-between mb-4">
                <h3 class="text-sm font-bold text-slate-500 uppercase tracking-wider flex items-center gap-2">
                  Guess History
                </h3>
                <button onclick={handleReset} class="text-xs text-red-500 hover:text-red-600 flex items-center gap-1 font-semibold px-2.5 py-1 rounded-lg hover:bg-red-50 transition-colors">
                  ↻ Reset All
                </button>
              </div>
              <div class="space-y-2">
                {#each history as item, idx}
                  <div class="bg-slate-50 border border-slate-100 rounded-xl p-3 flex items-center justify-between group">
                    <div class="flex items-center gap-3">
                      <div class="relative">
                        <div
                          class="w-9 h-9 rounded-lg border-2 border-white shadow-sm"
                          style="background-color: {item.guess.hex}"
                        ></div>
                        <span class="absolute -top-1 -left-1 w-4 h-4 rounded-full bg-slate-700 text-white text-[10px] font-bold flex items-center justify-center">{idx + 1}</span>
                      </div>
                      <div>
                        <div class="font-semibold text-sm text-slate-900">{item.guess.name}</div>
                        <div class="text-xs text-slate-400 font-mono">{item.guess.hex}</div>
                      </div>
                    </div>
                    <div class="flex items-center gap-2">
                      <span class="font-mono text-sm font-bold text-teal-600 bg-teal-50 px-2.5 py-1 rounded-lg">{item.percent}%</span>
                      <button onclick={() => handleRemoveHistoryItem(idx)} class="opacity-100 md:opacity-0 md:group-hover:opacity-100 text-slate-400 hover:text-red-500 transition-all p-1" title="Remove" aria-label="Remove {item.guess.name} from history">
                        ✕
                      </button>
                    </div>
                  </div>
                {/each}
              </div>
            </div>
          {/if}
        </div>

        <!-- Right Panel: Candidates -->
        <div class="lg:col-span-7">
          <div class="bg-white rounded-2xl border border-slate-200 p-6 h-full flex flex-col">
            <div class="flex items-center justify-between mb-6">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 rounded-xl bg-teal-600 flex items-center justify-center text-white">
                  ✓
                </div>
                <div>
                  <h2 class="text-lg font-bold text-slate-900">Possible Solutions</h2>
                  <p class="text-xs text-slate-500">Click any color to use it as your next guess</p>
                </div>
              </div>
              <span class="px-3 py-1.5 rounded-full text-sm font-bold font-mono {candidates.length <= 10
                ? 'bg-teal-100 text-teal-700'
                : 'bg-slate-100 text-slate-600'}">
                {candidates.length}
              </span>
            </div>

            <div class="flex-1 overflow-y-auto max-h-[700px] pr-1">
              {#if candidates.length === 0}
                <div class="flex flex-col items-center text-center py-6">
                  <p class="text-slate-700 font-semibold">No color matches those percentages exactly</p>
                  <p class="text-sm text-slate-500 mt-2 max-w-md">
                    The solver matches within ±0.02%, so a rounded or mistyped percentage can
                    rule out the real answer. Check the percentages in your guess history
                    (remove an entry with ✕ to re-enter it), or try one of the closest
                    near-misses below — ranked by how far their calculated % is from what you entered.
                  </p>
                  <button onclick={handleReset} class="mt-4 text-sm font-semibold text-teal-600 hover:text-pink-700 flex items-center gap-1">
                    ↻ Reset Solver
                  </button>
                  {#if nearMisses.length > 0}
                    <div class="mt-6 w-full text-left">
                      <h3 class="text-sm font-bold text-slate-700 mb-3">Closest near-misses</h3>
                      <div class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                        {#each nearMisses as miss}
                          <button
                            onclick={() => handleSelectFromSuggestion(miss.color)}
                            class="group bg-white border border-amber-200 hover:border-teal-300 rounded-xl p-3 cursor-pointer transition-all hover:shadow-lg text-left"
                          >
                            <div class="w-full aspect-square rounded-lg mb-2.5 shadow-inner border border-black/5" style="background-color: {miss.color.hex}"></div>
                            <div class="text-sm font-semibold truncate text-center text-slate-800">{miss.color.name}</div>
                            <div class="text-xs text-center text-slate-400 font-mono mt-0.5">{miss.color.hex}</div>
                            <div class="text-xs text-center text-amber-700 mt-1">
                              off by {miss.totalError.toFixed(2)} pts total
                              ({miss.calculatedPercents.map((v) => v.toFixed(2) + '%').join(', ')})
                            </div>
                          </button>
                        {/each}
                      </div>
                    </div>
                  {/if}
                </div>
              {:else}
                <div class="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                  {#each candidates.slice(0, displayLimit) as c}
                    <button
                      onclick={() => handleSelectFromSuggestion(c)}
                      class="group bg-white border border-slate-200 hover:border-teal-300 rounded-xl p-3 cursor-pointer transition-all hover:shadow-lg hover:-translate-y-0.5 text-left"
                    >
                      <div
                        class="w-full aspect-square rounded-lg mb-2.5 shadow-inner border border-black/5 group-hover:shadow-md transition-shadow"
                        style="background-color: {c.hex}"
                      ></div>
                       <div class="text-sm font-semibold truncate text-center text-slate-800 group-hover:text-teal-600 transition-colors">
                        {c.name}
                      </div>
                      <div class="text-xs text-center text-slate-400 font-mono mt-0.5">
                        {c.hex}
                      </div>
                    </button>
                  {/each}
                </div>

                {#if displayLimit < candidates.length}
                  <div class="mt-6 flex justify-center">
                    <button
                      onclick={() => (displayLimit += 20)}
                      class="flex items-center gap-2 px-6 py-3 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl font-semibold text-sm transition-all group"
                    >
                      ▼ Show More ({candidates.length - displayLimit} remaining)
                    </button>
                  </div>
                {/if}
              {/if}
            </div>
          </div>
        </div>
      </div>
    {/if}
  </div>

  

    <div class="mt-12">
      {#if data.article}
      <StaticArticle content={data.article} />
    {/if}

      <AuthorCard
        name={SATWIK_SAMANTA_AUTHOR_NAME}
        image={SATWIK_SAMANTA_AUTHOR_IMAGE}
        description={SATWIK_SAMANTA_AUTHOR_DESCRIPTION}
      />
    </div>
  </section>
