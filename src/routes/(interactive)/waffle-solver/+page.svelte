<script lang="ts">
  // Article arrives from the server load (see +page.server.ts) instead of importing the registry.
  let { data } = $props();
  import AuthorCard from '$lib/components/AuthorCard.svelte';
  import StaticArticle from '$lib/components/StaticArticle.svelte';
  import { SATWIK_SAMANTA_AUTHOR_NAME, SATWIK_SAMANTA_AUTHOR_IMAGE, SATWIK_SAMANTA_AUTHOR_DESCRIPTION } from '$lib/authors';
  import { onMount } from 'svelte';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import { generateBreadcrumbSchema, generateHowToSchema, generateSoftwareApplicationSchema, generateWebPageSchema, stripStructuredDataTypes } from '$lib/seo';
  import { computeSwapChain } from '$lib/waffle-solver/swaps';
  import { parseWafflePaste } from '$lib/waffle-solver/paste';

  let engineReady = $state(false);
  let worker: Worker | null = null;
  let solveTimer: ReturnType<typeof setTimeout> | null = null;
  let board = $state<string[]>(Array(21).fill(''));
  let statuses = $state<('green' | 'yellow' | 'none')[]>(Array(21).fill('none'));
  let solutions = $state<string[]>([]);
  let loading = $state(false);
  let solving = $state(false);
  let selectedDate = $state('');
  let solutionsRef: HTMLDivElement | undefined = $state();
  let toastMessage = $state('');
  let toastType = $state<'success' | 'error'>('success');
  let toastVisible = $state(false);
  // The cell that has keyboard focus / was last clicked. Clicking a
  // different cell only selects it; clicking the selected cell cycles
  // its colour (WF-01: click-to-type must not corrupt colours).
  let selectedCell = $state<number | null>(null);
  // Whether the cell was already selected when the pointer went down.
  // Focus fires before click, so click alone cannot tell a first
  // click-to-select from a second click-to-cycle.
  let pointerDownWasSelected = false;
  // Cell armed for colour cycling by a first click. Auto-advance after
  // typing focuses the next cell without arming it, so clicking that
  // cell to type there does not cycle its colour either.
  let armedCell = $state<number | null>(null);

  function showToast(message: string, type: 'success' | 'error' = 'success') {
    toastMessage = message;
    toastType = type;
    toastVisible = true;
    setTimeout(() => (toastVisible = false), 3000);
  }

  function getWorker(): Worker {
    if (!worker) {
      worker = new Worker(new URL('$lib/waffle-solver/waffle.worker.ts', import.meta.url), {
        type: 'module'
      });
      worker.onmessage = (event: MessageEvent<{ solutions?: string[]; error?: string }>) => {
        if (solveTimer) clearTimeout(solveTimer);
        solving = false;
        if (event.data.error) {
          console.error(event.data.error);
          showToast('An error occurred during solving.', 'error');
          return;
        }
        const found = event.data.solutions ?? [];
        if (found.length === 0) {
          showToast('No solution found.', 'error');
        } else {
          solutions = found;
          showToast(`Found ${found.length} valid arrangement(s)`);
          setTimeout(() => {
            solutionsRef?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }, 100);
        }
      };
      worker.onerror = () => {
        if (solveTimer) clearTimeout(solveTimer);
        solving = false;
        showToast('An error occurred during solving.', 'error');
      };
    }
    return worker;
  }

  onMount(() => {
    selectedDate = new Date().toISOString().split('T')[0];
    try {
      getWorker();
      engineReady = true;
    } catch (err) {
      console.error('Worker Init Error:', err);
      showToast('Failed to load Waffle engine.', 'error');
    }
  });

  function getGlobalIdx(r: number, c: number): number {
    if (r === 0) return c;
    if (r === 1) return 5 + c / 2;
    if (r === 2) return 8 + c;
    if (r === 3) return 13 + c / 2;
    if (r === 4) return 16 + c;
    return 0;
  }

  function focusCell(pIdx: number) {
    selectedCell = pIdx;
    armedCell = null;
    document
      .querySelector<HTMLInputElement>(`[data-waffle-cell="${pIdx}"]`)
      ?.focus();
  }

  function handleCellChange(pIdx: number, event: Event) {
    const input = event.target as HTMLInputElement;
    const letter = input.value.toUpperCase().replace(/[^A-Z]/g, '').slice(-1);
    if (!letter) {
      // Digits and other non-letters are rejected, not stored.
      input.value = board[pIdx] ?? '';
      return;
    }
    board[pIdx] = letter;
    armedCell = null;
    solutions = [];
    // Auto-advance to the next playable cell.
    if (pIdx < 20) focusCell(pIdx + 1);
    else selectedCell = pIdx;
  }

  // WF-PASTE: distribute a pasted board across all cells instead of
  // filling only the focused cell. A full board replaces the grid; a
  // partial string fills from the focused cell onward, keeping the
  // letters before it.
  function handlePaste(pIdx: number, event: ClipboardEvent) {
    const text = event.clipboardData?.getData('text') || '';
    const letters = text.replace(/[^a-zA-Z]/g, '');
    if (letters.length <= 1) return; // single letter: normal input path
    event.preventDefault();
    const parsed = parseWafflePaste(text, pIdx);
    if (!parsed) {
      showToast('That paste contained no letters.', 'error');
      return;
    }
    const isFullBoard = parsed.every(Boolean);
    board = isFullBoard
      ? parsed
      : board.map((cell, index) => (index < pIdx ? cell : parsed[index] || cell));
    solutions = [];
    armedCell = null;
    const filled = board.filter(Boolean).length;
    showToast(filled === 21 ? 'Board pasted — mark the colours, then Solve.' : `Pasted ${filled} of 21 letters.`);
    if (filled < 21) focusCell(board.findIndex((cell) => !cell));
  }

  function handleCellClick(pIdx: number) {
    if (pointerDownWasSelected) {
      toggleStatus(pIdx);
    } else {
      selectedCell = pIdx;
      armedCell = pIdx;
    }
    pointerDownWasSelected = false;
  }

  function handleCellKeydown(pIdx: number, event: KeyboardEvent) {
    if (event.key !== 'Backspace') return;
    // Handle deletion here: the input handler restores the letter on
    // empty input (digit rejection), which would undo a Backspace.
    event.preventDefault();
    solutions = [];
    if (board[pIdx]) {
      board[pIdx] = '';
    } else if (pIdx > 0) {
      board[pIdx - 1] = '';
      focusCell(pIdx - 1);
    }
  }

  function toggleStatus(pIdx: number) {
    // Colours stay editable after a solution is shown (WF-02); editing
    // one clears the now-stale solution instead of locking the board.
    const current = statuses[pIdx];
    if (current === 'none') statuses[pIdx] = 'yellow';
    else if (current === 'yellow') statuses[pIdx] = 'green';
    else statuses[pIdx] = 'none';
    solutions = [];
  }

  function cellLabel(pIdx: number): string {
    const positions: Array<[number, number]> = [
      [1,1],[1,2],[1,3],[1,4],[1,5],
      [2,1],[2,3],[2,5],
      [3,1],[3,2],[3,3],[3,4],[3,5],
      [4,1],[4,3],[4,5],
      [5,1],[5,2],[5,3],[5,4],[5,5]
    ];
    const [row, col] = positions[pIdx];
    return `row ${row}, column ${col}`;
  }

  function clearGrid() {
    board = Array(21).fill('');
    statuses = Array(21).fill('none');
    solutions = [];
    selectedCell = null;
    armedCell = null;
    showToast('Grid cleared');
  }

  function calculateStartingColors(puzzle: string, solution: string): ('green' | 'yellow' | 'none')[] {
    const res: ('green' | 'yellow' | 'none')[] = Array(21).fill('none');
    const across = [[0, 1, 2, 3, 4], [8, 9, 10, 11, 12], [16, 17, 18, 19, 20]];
    const down = [[0, 5, 8, 13, 16], [2, 6, 10, 14, 18], [4, 7, 12, 15, 20]];

    [...across, ...down].forEach((indices) => {
      const target = indices.map((i) => solution[i]);
      const current = indices.map((i) => puzzle[i]);
      const wordColors: string[] = Array(5).fill('none');
      const available = [...target];

      current.forEach((char, i) => {
        if (char === target[i]) {
          wordColors[i] = 'green';
          available[i] = '';
        }
      });

      current.forEach((char, i) => {
        if (wordColors[i] === 'none') {
          const idx = available.indexOf(char);
          if (idx !== -1) {
            wordColors[i] = 'yellow';
            available[idx] = '';
          }
        }
      });

      indices.forEach((idx, i) => {
        if (wordColors[i] === 'green') res[idx] = 'green';
        else if (wordColors[i] === 'yellow' && res[idx] !== 'green') res[idx] = 'yellow';
      });
    });
    return res;
  }

  async function fetchAndFill(url: string) {
    loading = true;
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('API failed');
      const data = await res.json();
      const puzzle = data.puzzle as string;
      const solution = data.solution as string;
      if (!/^[A-Z]{21}$/.test(puzzle ?? '') || !/^[A-Z]{21}$/.test(solution ?? '')) {
        throw new Error('Malformed puzzle payload');
      }
      const colors = calculateStartingColors(puzzle, solution);
      board = puzzle.split('');
      statuses = colors;
      solutions = [];
      selectedCell = null;
      armedCell = null;
      showToast('Puzzle loaded successfully');
    } catch (err) {
      showToast('Failed to load puzzle.', 'error');
    } finally {
      loading = false;
    }
  }

  function solve() {
    if (!engineReady) return;
    const anyEmpty = board.some((c) => !c);
    if (anyEmpty) {
      showToast('Please fill all letters first!', 'error');
      return;
    }

    solving = true;
    try {
      const w = getWorker();
      if (solveTimer) clearTimeout(solveTimer);
      solveTimer = setTimeout(() => {
        solving = false;
        // Terminate so a late result cannot overwrite the timeout and
        // the next solve does not queue behind a stuck job.
        worker?.terminate();
        worker = null;
        showToast('Solving timed out. Please try again.', 'error');
      }, 20000);
      w.postMessage({ board: [...board], statuses: [...statuses] });
    } catch (err) {
      console.error(err);
      solving = false;
      showToast('An error occurred during solving.', 'error');
    }
  }

  function getCellStatusClass(status: string, isInteractive: boolean): string {
    if (!isInteractive) return 'bg-teal-500 text-white border-teal-600 shadow-sm';
    if (status === 'green') return 'bg-teal-500 text-white border-teal-600 shadow-teal-500/30';
    if (status === 'yellow') return 'bg-amber-500 text-white border-amber-600 shadow-amber-500/30';
    return 'bg-white text-slate-900 border-2 border-slate-200 shadow-sm hover:border-amber-400';
  }


  const jsonLdSchema = JSON.stringify([
    generateWebPageSchema(
      'Waffle Solver - Solve Any Waffle Puzzle Instantly',
      "Solve today's Waffle puzzle in your browser. Auto-fill the grid or enter it by hand, then get the arrangement that solves it.",
      'https://wordauditor.com/waffle-solver',
      { image: 'https://wordauditor.com/images/waffle-solver.webp' }
    ),
    generateSoftwareApplicationSchema('Waffle Solver', 'GameApplication'),
    generateHowToSchema('How to use the Waffle Solver', [
      { name: 'Fill the board', text: "Type the letters from your current Waffle grid into the input cells, or click 'Auto Fill Today' to load them automatically." },
      { name: 'Set the colors', text: 'Click a cell to select it, then click the selected cell again to cycle through white (gray), yellow, and green to match what the Waffle game shows you.' },
      { name: 'Click Solve', text: 'The solver checks every valid arrangement in a background worker and returns all dictionary-valid solutions.' },
      { name: 'Use the result', text: 'Follow the minimum swap chain shown under the solved grid — 10 swaps is a perfect score.' },
    ]),
    generateBreadcrumbSchema([
      { name: 'Home', url: 'https://wordauditor.com' },
      { name: 'Waffle Solver', url: 'https://wordauditor.com/waffle-solver' },
    ]),
  ]);

  const solverLinks = [
    { href: '/wordle-solver', label: '5-Letter Wordle Solver' },
    { href: '/quordle-solver', label: 'Quordle Solver' },
    { href: '/phoodle-answer-today', label: 'Phoodle Answer Today' },
    { href: '/waffle-answer-today', label: 'Waffle Answer Today' },
  ];
</script>

<svelte:head>
  <title>Waffle Solver - Solve Any Waffle Puzzle Instantly</title>
  <meta name="description" content="Solve today's Waffle puzzle in your browser. Auto-fill the grid or enter it by hand, then get the arrangement that solves it." />
  <meta name="keywords" content="Waffle Solver, Waffle Answer, Waffle Puzzle, Waffle Game Helper, Waffle Cheat" />
  <link rel="canonical" href="https://wordauditor.com/waffle-solver" />
  <meta property="og:title" content="Waffle Solver - Instant Puzzle Solutions" />
  <meta property="og:description" content="Solve any Waffle puzzle instantly with our Rust-powered engine." />
  <meta property="og:url" content="https://wordauditor.com/waffle-solver" />
  <meta property="og:site_name" content="WordAuditor" />
  <meta property="og:type" content="website" />
  <meta property="og:image" content="https://wordauditor.com/images/waffle-solver.webp" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="Waffle Solver" />
  <meta name="twitter:description" content="Solve today's Waffle puzzle instantly." />
  {@html `<script type="application/ld+json">${stripStructuredDataTypes(jsonLdSchema, ['FAQPage', 'HowTo']) ?? jsonLdSchema}</script>`}
</svelte:head>

<!-- Toast Notification -->
{#if toastVisible}
  <div class="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-6 py-3 rounded-xl font-bold text-sm transition-all {toastType === 'error' ? 'bg-red-600 text-white' : 'bg-teal-600 text-white'}">
    {toastMessage}
  </div>
{/if}

<section class="min-h-screen bg-slate-50">
  <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
  <Breadcrumbs hideSchema={true} />
  </div>

  <!-- Hero Banner -->
  <section class="mx-auto max-w-5xl px-4 pb-8 sm:px-6 lg:px-8">
    <div class="rounded-[2rem] border border-white/10 bg-slate-900 px-6 py-8 text-center space-y-4">
      <p class="inline-flex rounded-full bg-white/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-white">Daily Word Puzzle</p>
      <h1 class="text-4xl font-black text-white sm:text-5xl">Waffle Solver</h1>
      <p class="text-lg text-white/90 max-w-2xl mx-auto leading-relaxed">Enter your Waffle grid, mark the colors, and get every valid solution in milliseconds. Auto-fill today's puzzle with one click.</p>
    </div>
  </section>

  <!-- Interactive Component -->
  <div class="mx-auto max-w-4xl px-4 pb-4 sm:px-6 lg:px-8">
    <div class="bg-white rounded-3xl p-6 sm:p-14 border border-slate-100 relative overflow-hidden">

      <!-- Input Grid Area -->
      <div class="flex flex-col items-center gap-6 relative z-10 w-full px-2">
        <div class="flex flex-col items-center gap-3">
          <span class="text-xs font-bold text-slate-400 uppercase tracking-widest">Input Pattern</span>
          <div class="inline-block p-4 sm:p-6 rounded-[24px] shadow-sm border-2 sm:border-4 ring-1 bg-slate-50 border-white ring-slate-200">
            <div class="grid grid-cols-5 gap-1.5 sm:gap-2">
              {#each Array(5) as _, r}
                {#each Array(5) as _, c}
                  {@const pIdx = getGlobalIdx(r, c)}
                  {@const isEmpty = (r === 1 || r === 3) && (c === 1 || c === 3)}
                  {#if isEmpty}
                    <div class="w-10 h-10 sm:w-12 sm:h-12"></div>
                  {:else}
                    <div class="relative group">
                      <input
                        type="text"
                        data-waffle-cell={pIdx}
                        aria-label={`Cell ${cellLabel(pIdx)}, ${statuses[pIdx] === 'none' ? 'gray' : statuses[pIdx]}. Click to select, click again to change colour.`}
                        value={board[pIdx] ? board[pIdx].toUpperCase() : ''}
                        maxlength={1}
                        autocomplete="off"
                        autocapitalize="characters"
                        spellcheck="false"
                        oninput={(e) => handleCellChange(pIdx, e)}
                        onpointerdown={() => (pointerDownWasSelected = armedCell === pIdx)}
                        onclick={() => handleCellClick(pIdx)}
                        onfocus={() => (selectedCell = pIdx)}
                        onkeydown={(e) => handleCellKeydown(pIdx, e)}
                        onpaste={(e) => handlePaste(pIdx, e)}
                        class="w-10 h-10 sm:w-12 sm:h-12 text-center text-xl sm:text-3xl font-black rounded-lg sm:rounded-xl transition-all duration-300 focus:outline-none cursor-pointer focus:ring-2 sm:focus:ring-8 focus:ring-amber-500/20 active:scale-90 uppercase {selectedCell === pIdx ? 'ring-4 ring-slate-900/40' : ''} {getCellStatusClass(statuses[pIdx], true)}"
                      />
                    </div>
                  {/if}
                {/each}
              {/each}
            </div>
          </div>
        </div>
      </div>

      <div class="max-w-2xl text-center text-sm leading-relaxed text-slate-600">
        <div class="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-semibold">
          <span class="inline-flex items-center gap-2"><span class="inline-block h-4 w-4 rounded bg-teal-500"></span>Green = right letter, right place</span>
          <span class="inline-flex items-center gap-2"><span class="inline-block h-4 w-4 rounded bg-amber-500"></span>Yellow = in this word, wrong place</span>
          <span class="inline-flex items-center gap-2"><span class="inline-block h-4 w-4 rounded border-2 border-slate-300 bg-white"></span>White = gray in the game</span>
        </div>
        <p class="mt-3">
          Click a cell to select and type (typing moves to the next cell), or paste the
          whole 21-letter board into any cell. Click the
          <strong>selected</strong> cell again to cycle its colour: white → yellow → green.
          Copy the colours exactly as the game shows them — including gray for a repeated
          letter whose other copy is already green or yellow (for example, extra E's are
          gray when the word's one E is already accounted for). Reasoning from the letters
          alone often colours duplicates wrong and finds no solution.
        </p>
      </div>

      <!-- Top Controls -->
      <div class="flex flex-col items-center gap-6 relative z-10 pt-8 border-t border-slate-100 w-full max-w-2xl mx-auto">
        <p class="text-center text-slate-500 text-xs font-bold uppercase tracking-widest mb-2">
          Load Puzzle Data
        </p>

        <div class="flex flex-wrap items-center justify-center gap-3 w-full">
          <button
            onclick={() => fetchAndFill('https://api.wafflegame.workers.dev/today')}
            disabled={loading}
            class="px-6 py-2.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white rounded-xl font-bold text-sm shadow-md shadow-teal-600/20 transition-all hover:scale-105 active:scale-95 flex items-center gap-2"
          >
            {loading ? 'Fetching...' : 'Auto Fill Today'}
          </button>

          <div class="flex items-center gap-1 bg-slate-50 p-1 rounded-xl border border-slate-200">
            <input
              type="date"
              value={selectedDate}
              oninput={(e) => (selectedDate = (e.target as HTMLInputElement).value)}
              class="bg-transparent border-none rounded-lg px-3 py-1.5 text-xs font-bold focus:ring-0 w-32"
            />
            <button
              onclick={() => fetchAndFill(`https://api.wafflegame.workers.dev/date/${selectedDate}`)}
              disabled={loading || !selectedDate}
              class="px-4 py-1.5 bg-white hover:bg-slate-50 rounded-lg font-bold text-xs shadow-sm transition-all active:scale-95 border border-slate-100"
            >
              Load
            </button>
          </div>

          <button
            onclick={clearGrid}
            class="px-4 py-2.5 bg-slate-100 hover:bg-red-50 text-slate-500 hover:text-red-500 rounded-xl font-bold text-sm transition-all flex items-center gap-2"
          >
            Reset
          </button>
        </div>
      </div>

      <!-- Solve Action -->
      <div class="w-full flex flex-col items-center gap-4 pt-8 relative z-10">
        <button
          onclick={solve}
          disabled={solving || !engineReady}
          class="px-12 py-3 rounded-2xl text-xl font-black transition-all disabled:opacity-50 disabled:grayscale uppercase tracking-widest text-white {solving ? 'bg-slate-500 animate-pulse' : 'bg-teal-600 hover:bg-teal-700 hover:scale-105 active:scale-95 shadow-teal-600/30'}"
        >
          {solving ? 'Solving...' : 'Solve'}
        </button>
        <p class="text-sm font-bold text-slate-400 uppercase tracking-tighter">
          {engineReady ? 'Engine ready • Runs in a background worker' : 'Loading engine...'}
        </p>
      </div>

      <!-- Solutions Display Area -->
      {#if solutions.length > 0}
        <div bind:this={solutionsRef} class="mt-20 border-t-2 border-slate-100 pt-16">
          <div class="text-center mb-12">
            <div class="inline-flex items-center gap-2 px-4 py-1.5 bg-teal-100 text-teal-800 rounded-full text-xs font-bold uppercase tracking-widest mb-4">
              Success
            </div>
            <h3 class="text-4xl font-black text-slate-900 mb-2">
              {solutions.length} Valid Solution{solutions.length !== 1 ? 's' : ''} Found
            </h3>
            <p class="text-slate-500">All arrangements below satisfy the puzzle constraints.</p>
          </div>

          <div class="flex flex-wrap justify-center gap-12 sm:gap-16">
            {#each solutions as sol, idx}
              {@const swaps = computeSwapChain(board.join(''), sol)}
              <div class="flex flex-col items-center gap-6">
                <div class="inline-block p-4 sm:p-6 rounded-[24px] shadow-sm border-2 sm:border-4 ring-1 bg-teal-50 border-teal-100 ring-teal-200">
                  <div class="grid grid-cols-5 gap-1.5 sm:gap-2">
                    {#each Array(5) as _, r}
                      {#each Array(5) as _, c}
                        {@const pIdx = getGlobalIdx(r, c)}
                        {@const isEmpty = (r === 1 || r === 3) && (c === 1 || c === 3)}
                        {#if isEmpty}
                          <div class="w-10 h-10 sm:w-12 sm:h-12"></div>
                        {:else}
                          <div class="relative">
                            <input
                              type="text"
                              value={sol[pIdx] ? sol[pIdx].toUpperCase() : ''}
                              readonly
                              class="w-10 h-10 sm:w-12 sm:h-12 text-center text-xl sm:text-3xl font-black rounded-lg sm:rounded-xl transition-all duration-300 cursor-default pointer-events-none uppercase bg-teal-500 text-white border-teal-600 shadow-sm"
                            />
                          </div>
                        {/if}
                      {/each}
                    {/each}
                  </div>
                </div>
                <span class="px-6 py-2 bg-slate-100 text-slate-600 rounded-xl text-sm font-black uppercase tracking-widest">
                  Option #{idx + 1}
                </span>
                <div class="max-w-sm text-left text-sm leading-relaxed text-slate-600">
                  <p class="font-bold text-slate-800">
                    Minimum swap chain: {swaps.length} swap{swaps.length === 1 ? '' : 's'}
                    {swaps.length <= 10 ? '(perfect-score pace)' : ''}
                  </p>
                  {#if swaps.length === 0}
                    <p>The board is already solved.</p>
                  {:else}
                    <ol class="mt-2 list-decimal space-y-1 pl-5">
                      {#each swaps as swap}
                        <li>
                          Swap <strong>{swap.fromLetter}</strong> ({cellLabel(swap.from)})
                          with <strong>{swap.toLetter}</strong> ({cellLabel(swap.to)})
                        </li>
                      {/each}
                    </ol>
                  {/if}
                </div>
              </div>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  </div>

  <!-- SEO Content -->
  

    <div class="mt-12">
      <StaticArticle content={data.article} />

      <AuthorCard
        name={SATWIK_SAMANTA_AUTHOR_NAME}
        image={SATWIK_SAMANTA_AUTHOR_IMAGE}
        description={SATWIK_SAMANTA_AUTHOR_DESCRIPTION}
      />
    </div>
  </section>

<style>
  @keyframes gradient {
    0% { background-position: 0% 50%; }
    50% { background-position: 100% 50%; }
    100% { background-position: 0% 50%; }
  }
</style>
