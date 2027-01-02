<script lang="ts">
  import {
    capDisclosure,
    cycleHangmanLetter,
    filterProfanity,
    filterRevealedLeakage,
    hangmanLetterState,
    isProfaneWord,
    letterStatsFromCandidates,
    rankLetterStats,
    type HangmanLetterStat,
    type RankedHangmanLetter
  } from '$lib/hangman-ranking';

  const HANGMAN_API = 'https://hangman-solver.wordapi.workers.dev';

  interface SolverResult {
    suggestedLetter: string;
    possibleWords: string[];
    wordFrequencies: { word: string; frequency: number }[];
    letterProbabilities: HangmanLetterStat[];
    /** Full-set stats for every unguessed letter (worker loop-4+). */
    letterStats?: HangmanLetterStat[];
    totalMatches: number;
    /** possibleWords/wordFrequencies are capped at matchLimit. */
    listedMatches?: number;
    matchLimit?: number;
    pattern: string;
    entropy: number;
    topWord: string | null;
    elapsed?: number;
  }

  interface WordStats {
    totalWords: number;
    wordsByLength: { length: number; count: number }[];
  }

  let pattern = '';
  let excludedLetters = '';
  let includedLetters = '';
  let result: SolverResult | null = null;
  // Letter recommendations split by information: discriminating letters
  // ranked best-first, guaranteed letters (in every match) separate.
  let discriminatingLetters: RankedHangmanLetter[] = [];
  let guaranteedLetters: RankedHangmanLetter[] = [];
  let stats: WordStats | null = null;
  let loading = false;
  let copiedWord: string | null = null;
  let errorMessage = '';
  let helperMessage = '';
  let statsLoading = false;
  let statsRequested = false;

  const examples = [
    { pattern: 'h_ll_', excludedLetters: '', includedLetters: '' },
    { pattern: '_pp__', excludedLetters: '', includedLetters: '' },
    { pattern: 'b__n_n_', excludedLetters: '', includedLetters: '' },
    { pattern: '?r?te?', excludedLetters: '', includedLetters: '' }
  ];

  // Any edit invalidates the previous result (H-02): stale candidates
  // must never sit under a changed pattern.
  function markStale() {
    result = null;
    discriminatingLetters = [];
    guaranteedLetters = [];
    helperMessage = '';
  }

  // Stats are decorative (dictionary size copy) and cost a 0.4-0.8s worker
  // call, so they no longer load onMount. They load once, lazily, on first
  // solver intent (focus/pointer in the solver card) or first solve.
  async function loadStats() {
    if (statsRequested) return;
    statsRequested = true;
    statsLoading = true;
    try {
      const response = await fetch(`${HANGMAN_API}/stats`, {
        signal: AbortSignal.timeout(10000)
      });
      if (!response.ok) {
        throw new Error('Could not load word stats');
      }
      const data = await response.json();
      stats = {
        totalWords: data.totalWords,
        wordsByLength: data.wordsByLength
      };
    } catch {
      helperMessage = 'Word stats are temporarily unavailable, but the solver can still run.';
    } finally {
      statsLoading = false;
    }
  }

  function loadExample(example: (typeof examples)[number]) {
    pattern = example.pattern;
    excludedLetters = example.excludedLetters;
    includedLetters = example.includedLetters;
    result = null;
    discriminatingLetters = [];
    guaranteedLetters = [];
    errorMessage = '';
    helperMessage = '';
  }

  function clearAll() {
    pattern = '';
    excludedLetters = '';
    includedLetters = '';
    result = null;
    discriminatingLetters = [];
    guaranteedLetters = [];
    errorMessage = '';
    helperMessage = '';
  }

  // A-Z guessed-letter grid: click cycles unknown -> correct (in the
  // word, position unknown) -> wrong -> unknown. Letters already
  // revealed in the pattern are shown locked.
  $: gridLetters = 'abcdefghijklmnopqrstuvwxyz'.split('').map((letter) => ({
    letter,
    state: hangmanLetterState(letter, pattern, includedLetters, excludedLetters)
  }));

  function toggleGridLetter(letter: string) {
    const next = cycleHangmanLetter(letter, pattern, includedLetters, excludedLetters);
    if (!next) return;
    includedLetters = next.includedLetters;
    excludedLetters = next.excludedLetters;
    markStale();
  }

  async function solve() {
    void loadStats();
    const normalizedPattern = pattern.trim().toLowerCase();
    if (!normalizedPattern) {
      result = null;
      errorMessage = 'Please enter a pattern with letters and blanks before solving.';
      return;
    }
    if (!/^[a-z_?\-*]+$/.test(normalizedPattern)) {
      result = null;
      errorMessage = 'Pattern can only contain letters and blanks (_ ? - *).';
      return;
    }
    const excluded = [...new Set(excludedLetters.toLowerCase().replace(/[^a-z]/g, ''))].join('');
    const included = [...new Set(includedLetters.toLowerCase().replace(/[^a-z]/g, ''))].join('');
    const contradiction = [...included].filter((letter) => excluded.includes(letter));
    if (contradiction.length) {
      result = null;
      errorMessage = `Letter${contradiction.length === 1 ? '' : 's'} ${contradiction.join(', ').toUpperCase()} cannot be both in the word and a wrong letter.`;
      return;
    }
    const excludedKnown = [...excluded].filter((letter) => normalizedPattern.includes(letter));
    if (excludedKnown.length) {
      result = null;
      errorMessage = `Wrong letter${excludedKnown.length === 1 ? '' : 's'} ${excludedKnown.join(', ').toUpperCase()} already appear${excludedKnown.length === 1 ? 's' : ''} in your pattern.`;
      return;
    }
    pattern = normalizedPattern;
    excludedLetters = excluded;
    includedLetters = included;

    loading = true;
    errorMessage = '';
    helperMessage = '';
    const startedAt = performance.now();

    try {
      const response = await fetch(`${HANGMAN_API}/solve`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          pattern: normalizedPattern,
          excludedLetters: excluded,
          includedLetters: included
        }),
        signal: AbortSignal.timeout(15000)
      });

      // Check status before parsing: an HTML error page must not surface
      // as a raw JSON SyntaxError (H-01).
      if (!response.ok) {
        const data = await response.json().catch(() => null);
        throw new Error(
          data?.error || `Hangman solver request failed (${response.status}). Please try again.`
        );
      }
      const data = (await response.json()) as SolverResult;

      // Revealed-letter leakage guard: blanks cannot contain a letter
      // already shown in the pattern or a wrong letter. The worker
      // enforces this; re-checking keeps a stale worker honest.
      const listedBefore = data.wordFrequencies?.length ?? 0;
      data.wordFrequencies = filterRevealedLeakage(
        data.wordFrequencies ?? [],
        normalizedPattern,
        excluded,
        included
      );
      data.possibleWords = filterRevealedLeakage(
        (data.possibleWords ?? []).map((word) => ({ word })),
        normalizedPattern,
        excluded,
        included
      ).map((entry) => entry.word);
      const leakedCount = listedBefore - data.wordFrequencies.length;

      // Drop abbreviation-style junk (no vowel at all, e.g. CPT/CWT, or
      // zero recorded frequency) when real candidates remain (H-JUNK).
      // totalMatches stays the worker's full match count — the listed
      // words are a capped top-N subset and the UI discloses that.
      const isJunk = (word: string, frequency?: number) =>
        !/[aeiouy]/.test(word) || frequency === 0;
      const keptFrequencies = data.wordFrequencies.filter(
        (entry) => !isJunk(entry.word, entry.frequency)
      );
      const keptWords = data.possibleWords.filter((word) => !isJunk(word));
      const filteredCount = data.wordFrequencies.length - keptFrequencies.length;
      if (keptFrequencies.length > 0) {
        data.wordFrequencies = keptFrequencies;
        data.possibleWords = keptWords.length ? keptWords : keptFrequencies.map((e) => e.word);
        data.topWord = keptFrequencies[0].word;
      }

      // H-PROFANITY: keep profanity out of the displayed top answers.
      data.wordFrequencies = filterProfanity(data.wordFrequencies);
      data.possibleWords = data.possibleWords.filter((word) => !isProfaneWord(word));
      if (data.topWord && isProfaneWord(data.topWord)) {
        data.topWord = data.wordFrequencies[0]?.word ?? null;
      }

      // Letter stats cover the FULL match set with honest counts (in X
      // of Y matches). Prefer the worker's full letterStats; fall back
      // to its top-10 probabilities (also full-set counts), or compute
      // exactly from the listed candidates when every match is listed.
      const guessed = new Set([...normalizedPattern.replace(/[^a-z]/g, ''), ...included, ...excluded]);
      let stats: HangmanLetterStat[] = (data.letterStats ?? data.letterProbabilities ?? []).filter(
        (entry) => !guessed.has(entry.letter)
      );
      if (!data.letterStats && data.totalMatches > 0 && data.totalMatches <= listedBefore) {
        stats = letterStatsFromCandidates(
          data.wordFrequencies,
          normalizedPattern,
          excluded,
          included
        );
      }
      // Best next guess = best discriminating letter (popularity-
      // weighted likelihood + information gain). Guaranteed letters
      // are safe but split nothing, so they are listed separately and
      // only suggested when nothing discriminating remains.
      const ranked = rankLetterStats(stats, data.totalMatches);
      discriminatingLetters = ranked.discriminating;
      guaranteedLetters = ranked.guaranteed;
      const best = discriminatingLetters[0] ?? guaranteedLetters[0];
      if (best) {
        data.suggestedLetter = best.letter;
        data.entropy = best.infoGain;
      }

      result = data;
      const roundTripMs = Math.max(1, Math.round(performance.now() - startedAt));
      helperMessage =
        data.totalMatches === 0
          ? 'No exact matches found. Try relaxing your wrong-letter list or pattern.'
          : `Solved in ${roundTripMs} ms (round trip to the worker dictionary).` +
            (filteredCount > 0 && keptFrequencies.length > 0
              ? ` ${filteredCount} abbreviation-style candidate${filteredCount === 1 ? '' : 's'} hidden from the list.`
              : '') +
            (leakedCount > 0
              ? ` ${leakedCount} listed candidate${leakedCount === 1 ? '' : 's'} removed for repeating a revealed letter in a blank.`
              : '');
    } catch (error) {
      result = null;
      errorMessage =
        error instanceof Error && error.name === 'TimeoutError'
          ? 'The hangman solver timed out. Please try again.'
          : error instanceof Error
            ? error.message
            : 'Could not solve this pattern right now.';
    } finally {
      loading = false;
    }
  }

  async function copyWord(word: string) {
    try {
      await navigator.clipboard.writeText(word);
      copiedWord = word;
      helperMessage = `"${word}" copied to your clipboard.`;
      window.setTimeout(() => {
        if (copiedWord === word) {
          copiedWord = null;
        }
      }, 1800);
    } catch {
      errorMessage = 'Clipboard copy failed on this browser.';
    }
  }

  function copyRandomWord() {
    if (!result?.possibleWords.length) {
      return;
    }
    const randomWord =
      result.possibleWords[Math.floor(Math.random() * result.possibleWords.length)];
    void copyWord(randomWord);
  }
</script>

<section class="bg-white px-4 pb-16 pt-6 sm:px-6 lg:px-8">
  <div class="mx-auto max-w-6xl">
    <div class="rounded-[2rem] border border-orange-100 bg-white/90 p-6 shadow-[0_24px_80px_rgba(249,115,22,0.12)] backdrop-blur sm:p-8">
      <div class="flex flex-wrap items-start justify-between gap-6">
        <div class="max-w-3xl">
          <p class="inline-flex rounded-full bg-orange-50 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-orange-700">
            Worker-powered word finder
          </p>
          <h2 class="mt-4 text-3xl font-black tracking-tight text-slate-900 sm:text-4xl">Hangman Solver</h2>
          <p class="mt-4 text-base leading-8 text-slate-600">
            Enter your known pattern and mark the letters you have guessed. The dictionary runs inside a separate worker so it never has to load in the browser. Letter stats cover every match, and the suggested letter balances how likely it is to be in the word (weighted by how common the matching answers are) with how well it splits the remaining matches.
          </p>
        </div>

        <div class="min-w-[240px] rounded-3xl border border-orange-100 bg-orange-50/70 p-4 shadow-sm">
          <p class="text-xs font-semibold uppercase tracking-[0.18em] text-orange-600">Dictionary status</p>
          {#if statsLoading}
            <p class="mt-3 text-sm font-medium text-slate-600">Loading worker stats...</p>
          {:else if stats}
            <p class="mt-3 text-2xl font-black text-slate-900">{stats.totalWords.toLocaleString()}</p>
            <p class="mt-1 text-sm text-slate-600">words available across {stats.wordsByLength.length} word lengths</p>
          {:else}
            <p class="mt-3 text-sm font-medium text-slate-600">{statsRequested ? 'Stats unavailable' : 'Stats load when you start solving'}</p>
          {/if}
        </div>
      </div>
    </div>

    <div class="mt-8 grid gap-8 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
      <div class="space-y-8">
        <form
          class="rounded-[2rem] border border-slate-200 bg-white p-6 shadow-[0_24px_70px_rgba(148,163,184,0.12)] sm:p-8"
          onfocusin={() => void loadStats()}
          onpointerdown={() => void loadStats()}
          onsubmit={(event) => {
            event.preventDefault();
            void solve();
          }}
        >
          <div class="grid gap-5">
            <label class="grid gap-2">
              <span class="text-base font-semibold text-slate-900">Word pattern</span>
              <input
                bind:value={pattern}
                class="h-12 rounded-2xl border-2 border-slate-200 px-4 font-mono text-base text-slate-900 outline-none transition focus:border-orange-400"
                placeholder="e.g. h_ll_ or ?pp?e"
                spellcheck="false"
                oninput={markStale}
              />
              <span class="text-sm text-slate-500">Use letters for known spots and `_`, `?`, `-`, or `*` for unknown letters. A blank cannot contain a letter already shown in the pattern — a correct guess reveals every copy.</span>
            </label>

            <label class="grid gap-2">
              <span class="text-base font-semibold text-slate-900">Wrong letters</span>
              <input
                bind:value={excludedLetters}
                class="h-12 rounded-2xl border-2 border-slate-200 px-4 font-mono text-base text-slate-900 outline-none transition focus:border-rose-400"
                oninput={() => { excludedLetters = excludedLetters.toLowerCase().replace(/[^a-z]/g, ''); markStale(); }}
                placeholder="e.g. abcxyz"
                spellcheck="false"
              />
            </label>

            <label class="grid gap-2">
              <span class="text-base font-semibold text-slate-900">Letters guessed correct, position unknown</span>
              <input
                bind:value={includedLetters}
                class="h-12 rounded-2xl border-2 border-slate-200 px-4 font-mono text-base text-slate-900 outline-none transition focus:border-teal-400"
                oninput={() => { includedLetters = includedLetters.toLowerCase().replace(/[^a-z]/g, ''); markStale(); }}
                placeholder="e.g. ae"
                spellcheck="false"
              />
            </label>
          </div>

          <div class="mt-6">
            <p class="text-base font-semibold text-slate-900">Guessed letters</p>
            <p class="mt-1 text-sm text-slate-500">
              Tap a letter to cycle it: unknown &rarr; <span class="font-semibold text-teal-700">correct</span> &rarr;
              <span class="font-semibold text-rose-700">wrong</span> &rarr; unknown. Letters shown in your pattern are locked in.
            </p>
            <div class="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Mark guessed letters">
              {#each gridLetters as entry}
                <button
                  type="button"
                  disabled={entry.state === 'revealed'}
                  aria-label={`${entry.letter.toUpperCase()}: ${entry.state}`}
                  title={entry.state === 'revealed' ? 'Already revealed in your pattern' : `Mark ${entry.letter.toUpperCase()} correct or wrong`}
                  class={`h-10 w-10 rounded-xl border-2 font-mono text-sm font-bold uppercase transition ${
                    entry.state === 'revealed'
                      ? 'cursor-not-allowed border-teal-600 bg-teal-600 text-white'
                      : entry.state === 'correct'
                        ? 'border-teal-500 bg-teal-50 text-teal-700 hover:border-teal-600'
                        : entry.state === 'wrong'
                          ? 'border-rose-300 bg-rose-50 text-rose-400 line-through hover:border-rose-400'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-orange-300 hover:text-orange-700'
                  }`}
                  onclick={() => toggleGridLetter(entry.letter)}
                >
                  {entry.letter}
                </button>
              {/each}
            </div>
          </div>

          <div class="mt-6 flex flex-wrap gap-3">
            <button
              class="inline-flex h-12 items-center justify-center rounded-2xl bg-orange-600 px-6 text-sm font-bold text-white shadow-orange-500/20 transition hover:translate-y-[-1px] disabled:opacity-60"
              disabled={loading}
              type="submit"
            >
              {loading ? 'Solving...' : 'Find words'}
            </button>
            <button
              class="inline-flex h-12 items-center justify-center rounded-2xl border border-slate-200 bg-white px-6 text-sm font-semibold text-slate-700 transition hover:border-slate-300"
              onclick={clearAll}
              type="button"
            >
              Clear all
            </button>
          </div>

          <div class="mt-6 rounded-3xl border border-slate-200 bg-slate-50 p-4">
            <p class="text-sm font-semibold text-slate-700">Quick examples</p>
            <div class="mt-3 flex flex-wrap gap-2">
              {#each examples as example}
                <button
                  class="rounded-full border border-slate-200 bg-white px-3 py-2 font-mono text-xs font-semibold text-slate-700 transition hover:border-orange-200 hover:text-orange-700"
                  onclick={() => loadExample(example)}
                  type="button"
                >
                  {example.pattern}
                </button>
              {/each}
            </div>
          </div>

          {#if errorMessage}
            <div class="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-700">
              {errorMessage}
            </div>
          {/if}

          {#if helperMessage}
            <div class="mt-5 rounded-2xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm font-medium text-teal-800">
              {helperMessage}
            </div>
          {/if}
        </form>

        {#if result}
          <div class="space-y-6">
            {#if result.topWord}
              <section class="rounded-[2rem] bg-slate-900 p-6 text-white shadow-[0_24px_80px_rgba(79,70,229,0.22)]">
                <p class="text-sm font-semibold uppercase tracking-[0.18em] text-violet-100">Most likely answer</p>
                <div class="mt-4 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h3 class="text-4xl font-black uppercase tracking-[0.22em] sm:text-5xl">{result.topWord}</h3>
                    <p class="mt-2 text-sm text-violet-100">
                      Ranked first by popularity among {result.totalMatches.toLocaleString()} matches
                      {#if capDisclosure(result.wordFrequencies.length, result.totalMatches)}
                        — only the top {result.wordFrequencies.length.toLocaleString()} are listed below
                      {/if}
                    </p>
                  </div>
                  <button
                    class="inline-flex h-11 items-center justify-center rounded-2xl border border-white/30 bg-white/15 px-4 text-sm font-semibold text-white transition hover:bg-white/25"
                    onclick={() => result?.topWord && copyWord(result.topWord)}
                    type="button"
                  >
                    {copiedWord === result.topWord ? 'Copied' : 'Copy word'}
                  </button>
                </div>
              </section>
            {/if}

            <section class="grid gap-6 md:grid-cols-2">
              <article class="rounded-[2rem] border border-slate-200 bg-white p-6">
                <h3 class="text-lg font-bold text-slate-900">Best next guess</h3>
                <div class="mt-4 flex items-center justify-between gap-4 rounded-3xl bg-orange-50 p-4">
                  <div>
                    <p class="text-sm font-medium text-orange-700">
                      {discriminatingLetters.length > 0 ? 'Best discriminating letter' : 'Suggested letter'}
                    </p>
                    <p class="mt-1 text-4xl font-black uppercase text-slate-900">{result.suggestedLetter || '—'}</p>
                  </div>
                  <div class="text-right text-sm text-slate-600">
                    {#if discriminatingLetters[0]}
                      <p>in {discriminatingLetters[0].count.toLocaleString()} of {result.totalMatches.toLocaleString()} matches ({Math.round(discriminatingLetters[0].probability * 100)}%)</p>
                      <p class="mt-1">split {discriminatingLetters[0].infoGain.toFixed(2)} bits</p>
                    {:else if guaranteedLetters.length > 0}
                      <p>In every match — safe, splits nothing</p>
                    {/if}
                    <p class="mt-1">Matches: {result.totalMatches.toLocaleString()}</p>
                  </div>
                </div>
                {#if result.totalMatches === 1}
                  <p class="mt-3 text-sm font-medium text-teal-700">Only one match left — that is your word.</p>
                {/if}
              </article>

              <article class="rounded-[2rem] border border-slate-200 bg-white p-6">
                <div class="flex items-center justify-between gap-3">
                  <h3 class="text-lg font-bold text-slate-900">Top answers</h3>
                  {#if result.possibleWords.length > 0}
                    <button
                      class="rounded-full border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-orange-200 hover:text-orange-700"
                      onclick={copyRandomWord}
                      type="button"
                    >
                      Copy random
                    </button>
                  {/if}
                </div>

                {#if capDisclosure(result.wordFrequencies.length, result.totalMatches)}
                  <p class="mt-3 text-sm text-slate-500">{capDisclosure(result.wordFrequencies.length, result.totalMatches)}</p>
                {/if}
                {#if result.wordFrequencies.length > 0}
                  <div class="mt-4 flex max-h-72 flex-wrap gap-2 overflow-y-auto pr-1">
                    {#each result.wordFrequencies as wordFreq, index}
                      <button
                        class={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-sm font-mono font-semibold transition ${index === 0 ? 'bg-violet-100 text-violet-700' : copiedWord === wordFreq.word ? 'bg-teal-500 text-white' : 'bg-slate-100 text-slate-700 hover:bg-orange-100 hover:text-orange-700'}`}
                        onclick={() => copyWord(wordFreq.word)}
                        type="button"
                      >
                        <span>{wordFreq.word}</span>
                        <span class="text-[11px] opacity-70">{wordFreq.frequency.toLocaleString()}</span>
                      </button>
                    {/each}
                  </div>
                {:else}
                  <div class="mt-4 rounded-2xl bg-slate-50 p-4 text-sm text-slate-500">
                    No matching words found for this pattern.
                  </div>
                {/if}
              </article>
            </section>

            <section class="rounded-[2rem] border border-slate-200 bg-white p-6">
              <h3 class="text-lg font-bold text-slate-900">Best letters to guess next</h3>
              <p class="mt-2 text-sm text-slate-500">
                Counts cover all {result.totalMatches.toLocaleString()} matches. Ranking weighs how likely a letter is
                (popularity-weighted) against how well it splits the matches.
              </p>
              {#if discriminatingLetters.length > 0}
                <div class="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {#each discriminatingLetters.slice(0, 10) as entry}
                    <div class="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                      <p class="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">{entry.letter}</p>
                      <p class="mt-2 text-2xl font-black text-slate-900">in {entry.count.toLocaleString()} of {result.totalMatches.toLocaleString()}</p>
                      <p class="mt-1 text-xs text-slate-500">
                        {Math.round(entry.probability * 100)}% of matches{#if entry.weightedProbability !== undefined}
                          · {Math.round(entry.weightedProbability * 100)}% popularity-weighted{/if}
                      </p>
                      <p class="mt-2 text-xs font-medium text-indigo-600">split {entry.infoGain.toFixed(2)} bits</p>
                    </div>
                  {/each}
                </div>
              {:else if guaranteedLetters.length === 0}
                <p class="mt-4 text-sm text-slate-500">No unguessed letters left in the matches.</p>
              {/if}
              {#if guaranteedLetters.length > 0}
                <div class="mt-5 rounded-3xl border border-teal-200 bg-teal-50 p-4">
                  <p class="text-sm font-semibold text-teal-800">
                    In every match — safe guess, but no information:
                    <span class="font-mono uppercase">{guaranteedLetters.map((entry) => entry.letter).join(' ')}</span>
                  </p>
                  <p class="mt-1 text-xs text-teal-700">
                    These letters cannot be wrong, but they do not narrow the matches down, so they are not ranked as best guesses.
                  </p>
                </div>
              {/if}
            </section>
          </div>
        {/if}
      </div>

      <aside class="space-y-6">
        <section class="rounded-[2rem] border border-slate-200 bg-white p-6">
          <h3 class="text-xl font-bold text-slate-900">How it works</h3>
          <div class="mt-5 space-y-4">
            <div class="rounded-2xl bg-orange-50 p-4">
              <p class="text-sm font-semibold text-orange-700">1. Match the pattern</p>
              <p class="mt-2 text-sm leading-7 text-slate-600">Known letters stay fixed. Unknown spots can be written as `_`, `?`, `-`, or `*`.</p>
            </div>
            <div class="rounded-2xl bg-rose-50 p-4">
              <p class="text-sm font-semibold text-rose-700">2. Exclude wrong letters</p>
              <p class="mt-2 text-sm leading-7 text-slate-600">Wrong guesses are removed from all blank positions, and blanks never repeat a letter already revealed in the pattern, so the candidate list narrows quickly.</p>
            </div>
            <div class="rounded-2xl bg-teal-50 p-4">
              <p class="text-sm font-semibold text-teal-700">3. Mark correct letters</p>
              <p class="mt-2 text-sm leading-7 text-slate-600">Tap letters in the grid (or type them) to mark guesses correct or wrong. Correct letters are kept in every match and never suggested again.</p>
            </div>
          </div>
        </section>

        {#if stats}
          <section class="rounded-[2rem] border border-slate-200 bg-white p-6">
            <h3 class="text-xl font-bold text-slate-900">Word lengths covered</h3>
            <div class="mt-4 flex flex-wrap gap-2">
              {#each stats.wordsByLength as entry}
                <span class="rounded-full bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">
                  {entry.length} letters: {entry.count.toLocaleString()}
                </span>
              {/each}
            </div>
          </section>
        {/if}
      </aside>
    </div>
  </div>
</section>
