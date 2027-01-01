<script lang="ts">
  import AuthorCard from '$lib/components/AuthorCard.svelte';
  import StaticArticle from '$lib/components/StaticArticle.svelte';
  import { SATWIK_SAMANTA_AUTHOR_NAME, SATWIK_SAMANTA_AUTHOR_IMAGE, SATWIK_SAMANTA_AUTHOR_DESCRIPTION } from '$lib/authors';

  /**
   * Article content arrives from the server load (see +page.server.ts) instead of the client
   * importing the whole content registry.
   */
  let { data } = $props();
        import { onMount } from 'svelte';
        import {
                isCompleteEquation,
                normalizeEquationInput as normalizeNerdleInput
        } from '$lib/nerdle-input';
        import {
                PromiseCache,
                nerdleSolveKey,
                nerdleValidateKey
        } from '$lib/nerdle-solver-cache';
        import {
                NERDLE_MODE_CONFIG as MODE_CONFIG,
                NERDLE_MODE_ENTRIES as MODE_ENTRIES,
                nerdleDefaultFeedback,
                nerdleShouldSkipValidation,
                type NerdleFeedback as Feedback,
                type NerdleGameMode as GameMode
        } from '$lib/nerdle-modes';
        import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
        import {
                generateHowToSchema,
                generateBreadcrumbSchema,
                generateWebPageSchema,
                stripStructuredDataTypes
        } from '$lib/seo';

        // Modes live in $lib/nerdle-modes (incl. Instant clue mode).

        interface GuessRow {
                equation: string;
                /** feedback[boardIndex][charIndex] */
                feedback: Feedback[][];
        }

        interface BoardResult {
                suggestions: Suggestion[];
                remaining: number;
                total: number;
        }

        interface Suggestion {
                eq: string;
                entropy: number;
        }

        const NERDLE_SOLVER_API_URL = 'https://solver.nerdle.workers.dev';
        const SUPERSCRIPT_2 = '\u00B2';
        const SUPERSCRIPT_3 = '\u00B3';

        // Match the game's colours: green = correct, purple = present.
        const FEEDBACK_STYLES = {
                2: 'bg-green-600 border-green-700 text-white',
                1: 'bg-purple-500 border-purple-600 text-white',
                0: 'bg-slate-400 border-slate-500 text-white'
        } as const;

        const VALID_CHARS_BASIC = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '+', '-', '*', '/', '='];
        const VALID_CHARS_MAXI = [...VALID_CHARS_BASIC, '(', ')', SUPERSCRIPT_2, SUPERSCRIPT_3];
        let mode = $state<GameMode>('classic');
        let guesses = $state<GuessRow[]>([]);
        let currentInput = $state('');
        let copiedEq = $state<string | null>(null);
        let boardResults = $state<BoardResult[]>([]);
        let suggestionsStale = $state(false);
        let inputNotice = $state<string | null>(null);
        let isLoading = $state(true);
        let isCalculating = $state(false);
        let isCheckingGuess = $state(false);
        let loadError = $state<string | null>(null);
        let guessError = $state<string | null>(null);
        let requestToken = 0;
        // Memoized worker calls: starter suggestions per mode never change,
        // identical board states and already-validated equations must not
        // re-POST (mode switch back / Calculate / re-add were refetching).
        const solveCache = new PromiseCache<BoardResult>();
        const validateCache = new PromiseCache<boolean>();

        const currentMode = $derived(MODE_CONFIG[mode]);
        const targetLength = $derived(currentMode.length);
        const boardCount = $derived(currentMode.boards);
        const validChars = $derived(mode === 'maxi' ? VALID_CHARS_MAXI : VALID_CHARS_BASIC);
        const suggestions = $derived(boardResults[0]?.suggestions ?? []);
        const remaining = $derived(boardResults[0]?.remaining ?? 0);
        const totalCount = $derived(boardResults[0]?.total ?? 0);
        const topSuggestion = $derived(suggestions[0] ?? null);
        const moreSuggestions = $derived(suggestions.slice(1));
        const isDuplicateGuess = $derived(
                currentInput.length > 0 && guesses.some((guess) => guess.equation === currentInput)
        );
        const canAddGuess = $derived(
                isCompleteEquation(currentInput, targetLength) && !isDuplicateGuess
        );
        const modeSelectDisabled = $derived(guesses.length > 0 || isLoading || isCalculating);
        const keypadRows = $derived(
                mode === 'maxi'
                        ? [
                                        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
                                        ['+', '-', '*', '/', '=', '(', ')', SUPERSCRIPT_2, SUPERSCRIPT_3]
                                ]
                        : [
                                        ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'],
                                        ['+', '-', '*', '/', '=']
                                ]
        );
        const inputMessage: { tone: 'info' | 'warning' | 'success'; text: string } = $derived.by(() => {
                if (currentInput.length === 0) {
                        return currentMode.clue && guesses.length === 0
                                ? { tone: 'info', text: 'Enter the Instant clue row exactly as the game shows it, then set its tile colours.' }
                                : { tone: 'info', text: `Enter a ${targetLength}-character equation.` };
                }

                if (currentInput.endsWith('^')) {
                        return { tone: 'info', text: 'Type 2 or 3 to finish the power (² or ³).' };
                }

                if (currentInput.length < targetLength) {
                        return {
                                tone: 'info',
                                text: `${targetLength - currentInput.length} more character${targetLength - currentInput.length === 1 ? '' : 's'} needed.`
                        };
                }

                if (isCheckingGuess) {
                        return { tone: 'info', text: 'Checking this equation with the solver...' };
                }

                if (isDuplicateGuess) {
                        return { tone: 'warning', text: 'This equation is already in your guess list.' };
                }

                return { tone: 'success', text: currentMode.clue && guesses.length === 0 ? 'Ready to add the clue. Press Enter or tap Add Clue, then tap tiles to match the clue colours.' : 'Ready to add. Press Enter or tap Add Guess.' };
        });

        function getInputTileClass(length: number, filled: boolean): string {
                const size = length <= 6 ? 'w-12 h-14 text-2xl' : length <= 8 ? 'w-11 h-12 text-xl' : 'w-9 h-11 text-base';
                return `${size} rounded-lg border-2 font-bold flex items-center justify-center ${
                        filled ? 'bg-white border-teal-400 text-slate-900 shadow-sm' : 'bg-slate-100 border-slate-300 text-slate-300'
                }`;
        }

        function getGuessTileClass(length: number, feedback: Feedback): string {
                const size = length <= 6 ? 'w-11 h-12 text-xl' : length <= 8 ? 'w-10 h-11 text-lg' : 'w-9 h-10 text-base';
                return `${size} rounded-md border-2 font-bold flex items-center justify-center ${FEEDBACK_STYLES[feedback]}`;
        }

        function getSuggestionTileClass(length: number): string {
                const size = length <= 6 ? 'w-9 h-10 text-lg' : length <= 8 ? 'w-8 h-9 text-base' : 'w-7 h-8 text-sm';
                return `${size} rounded-md border-2 border-slate-300 bg-white text-slate-900 font-bold flex items-center justify-center`;
        }

        function normalizeEquationInput(value: string): string {
                const normalized = normalizeNerdleInput(value, {
                        maxi: mode === 'maxi',
                        targetLength
                });
                inputNotice = normalized.notice;
                return normalized.text;
        }

        function cycleFeedback(value: Feedback): Feedback {
                if (value === 0) return 2;
                if (value === 2) return 1;
                return 0;
        }

        function feedbackLabel(value: Feedback): string {
                if (value === 2) return 'Correct';
                if (value === 1) return 'Present';
                return 'Absent';
        }

        async function fetchSuggestions(currentGuesses: GuessRow[], nextMode: GameMode, token: number) {
                isCalculating = true;
                const config = MODE_CONFIG[nextMode];

                try {
                        const results = await Promise.all(
                                Array.from({ length: config.boards }, (_, boardIndex) => {
                                        const boardGuesses = currentGuesses.map((guess) => ({
                                                equation: guess.equation,
                                                feedback: guess.feedback[boardIndex] ??
                                                        new Array(config.length).fill(0)
                                        }));
                                        return solveCache.fetch(
                                                nerdleSolveKey(config.baseMode, boardGuesses),
                                                async () => {
                                                        const response = await fetch(`${NERDLE_SOLVER_API_URL}/solve`, {
                                                                method: 'POST',
                                                                headers: { 'Content-Type': 'application/json' },
                                                                body: JSON.stringify({
                                                                        mode: config.baseMode,
                                                                        guesses: boardGuesses
                                                                }),
                                                                signal: AbortSignal.timeout(15000)
                                                        });
                                                        const data = await response.json().catch(() => null);
                                                        if (!response.ok || !data?.success) {
                                                                throw new Error(
                                                                        data?.error ??
                                                                                data?.message ??
                                                                                `Solver request failed (${response.status}). Please try again.`
                                                                );
                                                        }
                                                        return {
                                                                suggestions: (data.suggestions ?? []) as Suggestion[],
                                                                remaining: (data.remaining ?? 0) as number,
                                                                total: (data.total ?? 0) as number
                                                        } satisfies BoardResult;
                                                }
                                        );
                                })
                        );

                        if (token !== requestToken || nextMode !== mode) {
                                return;
                        }

                        boardResults = results;
                        suggestionsStale = false;
                        loadError = null;
                } catch (error) {
                        if (token !== requestToken || nextMode !== mode) {
                                return;
                        }

                        boardResults = [];
                        loadError =
                                error instanceof Error && error.name === 'TimeoutError'
                                        ? 'The solver timed out. Check your connection and press Calculate again.'
                                        : error instanceof Error
                                          ? error.message
                                          : 'Failed to calculate suggestions.';
                } finally {
                        if (token === requestToken && nextMode === mode) {
                                isCalculating = false;
                        }
                }
        }

        function validateEquation(nextMode: GameMode, equation: string) {
                return validateCache.fetch(
                        nerdleValidateKey(MODE_CONFIG[nextMode].baseMode, equation),
                        () => validateEquationUncached(nextMode, equation)
                );
        }

        async function validateEquationUncached(nextMode: GameMode, equation: string) {
                const response = await fetch(`${NERDLE_SOLVER_API_URL}/validate`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ mode: MODE_CONFIG[nextMode].baseMode, equation }),
                        signal: AbortSignal.timeout(15000)
                });
                const data = await response.json().catch(() => null);

                if (!response.ok || !data?.success) {
                        throw new Error(
                                data?.error ??
                                        data?.message ??
                                        `Equation check failed (${response.status}). Please try again.`
                        );
                }

                return Boolean(data.valid);
        }

        async function loadModeData(nextMode: GameMode) {
                const token = ++requestToken;
                isLoading = true;
                loadError = null;
                currentInput = '';
                guesses = [];
                boardResults = [];
                suggestionsStale = false;
                inputNotice = null;
                guessError = null;

                try {
                        await fetchSuggestions([], nextMode, token);
                } catch (error) {
                        if (token === requestToken && nextMode === mode) {
                                loadError = error instanceof Error ? error.message : 'Failed to load mode data.';
                        }
                } finally {
                        if (token === requestToken && nextMode === mode) {
                                isLoading = false;
                        }
                }
        }

        function handleModeChange(value: string) {
                const nextMode = value as GameMode;
                if (nextMode === mode || modeSelectDisabled) {
                        return;
                }

                mode = nextMode;
                void loadModeData(nextMode);
        }

        function handleModeSelectChange(event: Event) {
                handleModeChange((event.target as HTMLSelectElement).value);
        }

        function handleEquationInput(value: string) {
                currentInput = normalizeEquationInput(value);
                loadError = null;
                guessError = null;
        }

        function handleEquationTextInput(event: Event) {
                handleEquationInput((event.target as HTMLInputElement).value);
        }

        function handleInputKeydown(event: KeyboardEvent) {
                if (event.key === 'Enter' && canAddGuess && !isCheckingGuess) {
                        event.preventDefault();
                        void addGuess(currentInput);
                }
        }

        async function addGuess(
                equation: string = currentInput,
                options: { skipValidation?: boolean } = {}
        ) {
                const nextMode = mode;
                const nextLength = targetLength;

                if (equation.length !== nextLength || guesses.some((guess) => guess.equation === equation)) {
                        return;
                }

                try {
                        // Instant clue rows are not valid equations, so
                        // /validate would reject them (valid:false) and
                        // Add silently did nothing. Skip it for clue rows.
                        if (!nerdleShouldSkipValidation(nextMode, guesses.length, options)) {
                                isCheckingGuess = true;
                                const valid = await validateEquation(nextMode, equation);
                                if (!valid) {
                                        guessError = `"${equation}" is not a valid ${MODE_CONFIG[nextMode].name} equation, so it was not added. Check the digits and operators against your game.`;
                                        loadError = guessError;
                                        return;
                                }
                        }

                        if (mode !== nextMode || guesses.some((guess) => guess.equation === equation)) {
                                return;
                        }

                        guesses = [
                                ...guesses,
                                {
                                        equation,
                                        feedback: Array.from(
                                                { length: MODE_CONFIG[nextMode].boards },
                                                () => nerdleDefaultFeedback(nextMode, guesses.length)
                                        )
                                }
                        ];
                        currentInput = '';
                        inputNotice = null;
                        loadError = null;
                        guessError = null;
                        suggestionsStale = true;
                } catch (error) {
                        guessError = error instanceof Error ? error.message : 'Failed to validate the equation.';
                        loadError = guessError;
                } finally {
                        isCheckingGuess = false;
                }
        }

        function toggleFeedback(guessIndex: number, boardIndex: number, charIndex: number) {
                guesses = guesses.map((guess, index) => {
                        if (index !== guessIndex) return guess;
                        const nextFeedback = guess.feedback.map((boardFeedback, b) => {
                                if (b !== boardIndex) return boardFeedback;
                                const next = [...boardFeedback];
                                next[charIndex] = cycleFeedback(next[charIndex]);
                                return next;
                        });
                        return { ...guess, feedback: nextFeedback };
                });
                suggestionsStale = true;
        }

        function clearInput() {
                currentInput = '';
                inputNotice = null;
        }

        function handleBackspace() {
                currentInput = currentInput.slice(0, -1);
        }

        function handleKeypadPress(character: string) {
                if (isCompleteEquation(currentInput, targetLength)) {
                        return;
                }

                handleEquationInput(`${currentInput}${character}`);
        }

        function removeLastGuess() {
                if (guesses.length === 0) return;
                guesses = guesses.slice(0, -1);
                suggestionsStale = true;
        }

        function resetSolver() {
                guesses = [];
                currentInput = '';
                inputNotice = null;
                loadError = null;
                guessError = null;
                // New token so an in-flight response cannot overwrite the
                // fresh board (N-02).
                void fetchSuggestions([], mode, ++requestToken);
        }

        function refreshSolver() {
                loadError = null;
                void fetchSuggestions(guesses, mode, ++requestToken);
        }

        function addCurrentGuess() {
                void addGuess(currentInput);
        }

        function addSuggestedGuess(equation: string) {
                void addGuess(equation, { skipValidation: true });
        }

        function getInputMessageClass(tone: 'info' | 'warning' | 'success'): string {
                if (tone === 'success') return 'mt-3 text-center text-sm text-teal-700';
                if (tone === 'warning') return 'mt-3 text-center text-sm text-amber-700';
                return 'mt-3 text-center text-sm text-slate-600';
        }

        async function copyEquation(equation: string) {
                try {
                        await navigator.clipboard.writeText(equation);
                        copiedEq = equation;
                        window.setTimeout(() => {
                                if (copiedEq === equation) copiedEq = null;
                        }, 1500);
                } catch {
                        copiedEq = null;
                }
        }

        onMount(() => {
                void loadModeData(mode);

                const handleKeyDown = (event: KeyboardEvent) => {
                        if (
                                event.target instanceof HTMLInputElement ||
                                event.target instanceof HTMLTextAreaElement ||
                                event.target instanceof HTMLSelectElement ||
                                event.target instanceof HTMLButtonElement ||
                                event.target instanceof HTMLAnchorElement ||
                                event.ctrlKey ||
                                event.metaKey ||
                                event.altKey
                        ) {
                                return;
                        }

                        if (event.key === 'Enter' && canAddGuess && !isCheckingGuess) {
                                void addGuess(currentInput);
                                return;
                        }

                        if (event.key === 'Backspace') {
                                handleBackspace();
                                return;
                        }

                        const typable = [...validChars, 'x', 'X', '^', '\u00D7', '\u00F7'];
                        if (typable.includes(event.key) && !isCompleteEquation(currentInput, targetLength)) {
                                handleEquationInput(`${currentInput}${event.key}`);
                        }
                };

                window.addEventListener('keydown', handleKeyDown);
                return () => window.removeEventListener('keydown', handleKeyDown);
        });


        const schemaItems = [
                {
                        '@type': 'WebApplication',
                        name: 'Nerdle Solver',
                        description:
                                'Nerdle solver for Micro, Mini, Midi, Classic, Maxi, Mini Bi, Quad, Speed, and Instant with direct worker solving and a Wordle-style interface.',
                        url: 'https://wordauditor.com/nerdle-solver',
                        applicationCategory: 'GameApplication',
                        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
                },
                generateHowToSchema('How to use the Nerdle solver', [
                        { name: 'Select your mode', text: 'Choose Micro, Mini, Midi, Classic, Maxi, Mini Bi, Quad, Speed, or Instant to match the Nerdle game you are playing. For Instant, enter the clue row and its tile colours.' },
                        { name: 'Enter your guess', text: 'Type or tap the equation you used in Nerdle and add it to the board.' },
                        { name: 'Set the feedback', text: 'Tap each tile to cycle through absent, present, and correct until it matches the result from the game.' },
                        { name: 'Get suggestions', text: 'Click Calculate Best Equation to get entropy-ranked suggestions, then use the top pick as your next guess.' }
                ]),
                generateBreadcrumbSchema([
                        { name: 'Home', url: 'https://wordauditor.com' },
                        { name: 'Solver', url: 'https://wordauditor.com/solver' },
                        { name: 'Nerdle Solver', url: 'https://wordauditor.com/nerdle-solver' }
                ]),
                generateWebPageSchema(
                        'Nerdle Solver',
                        'Solve Micro, Mini, Midi, Classic, Maxi, Mini Bi, Quad, Speed, and Instant Nerdle with entropy-ranked suggestions and direct worker solving.',
                        'https://wordauditor.com/nerdle-solver'
                )
        ];

        const jsonLd = JSON.stringify({
                '@context': 'https://schema.org',
                '@graph': schemaItems
        });
        const jsonLdScript = `<script type="application/ld+json">${stripStructuredDataTypes(jsonLd, ['FAQPage', 'HowTo']) ?? jsonLd}<\/script>`;
</script>

<svelte:head>
        <title>Nerdle Solver - Solve Micro, Mini, Midi, Classic, Maxi, Mini Bi, Quad, Speed and Instant</title>
        <meta
                name="description"
                content="Use the WordAuditor Nerdle solver for Micro, Mini, Midi, Classic, Maxi, Mini Bi, Quad, Speed, and Instant equations, with Wordle-style clue entry for every board."
        />
        <link rel="canonical" href="https://wordauditor.com/nerdle-solver" />
        <!--
          The first thing this page does on mount is POST to the solver worker on its own
          origin. Warming DNS + TLS during HTML parse takes that handshake off the critical
          path of the first suggestion request.
        -->
        <link rel="preconnect" href="https://solver.nerdle.workers.dev" crossorigin="anonymous" />
        <link rel="dns-prefetch" href="https://solver.nerdle.workers.dev" />
        <meta property="og:title" content="Nerdle Solver All Modes" />
        <meta
                property="og:description"
                content="Solve every Nerdle mode, including Instant clues, with the original logic and a cleaner Wordle-style layout."
        />
        <meta property="og:type" content="website" />
        <meta property="og:url" content="https://wordauditor.com/nerdle-solver" />
        <meta property="og:image" content="https://wordauditor.com/images/nerdle-solver.webp" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:image" content="https://wordauditor.com/images/nerdle-solver.webp" />
        <meta name="twitter:title" content="Nerdle Solver All Modes" />
        <meta
                name="twitter:description"
                content="Solve Nerdle equations with direct worker requests and a cleaner Wordle-style UI."
        />
        {@html jsonLdScript}
</svelte:head>

<section class="min-h-screen bg-white">
        <div class="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Breadcrumbs hideSchema={true} />
        </div>

        <!-- Hero banner section -->
        <section class="mx-auto max-w-5xl px-4 pb-8 sm:px-6 lg:px-8">
                <div class="rounded-[2rem] border border-white/10 bg-slate-900 px-6 py-8 text-white sm:px-10 sm:py-12">
                        <p class="inline-flex rounded-full bg-white/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-white/80 mb-4">
                                Math Puzzle Solver
                        </p>
                        <h1 class="text-4xl font-extrabold tracking-tight sm:text-5xl mb-4">Nerdle Solver</h1>
                        <p class="text-lg text-white/80 max-w-2xl leading-relaxed">
                                Solve Micro, Mini, Midi, Classic, Maxi, Mini Bi, Quad, Speed, and Instant Nerdle with entropy-ranked equation suggestions. Choose a mode, enter your guesses (or the Instant clue), and get the best next equation for every board.
                        </p>
                </div>
        </section>

        <!-- Intent split: answer-seekers go to the daily page, solvers stay -->
        <section class="mx-auto max-w-5xl px-4 pb-6 sm:px-6 lg:px-8">
                <div class="rounded-[10px] border border-[#e5e5e5] bg-white px-5 py-4 text-sm leading-relaxed text-[#474747]">
                        Looking for today's answer instead? For today's hints and the confirmed answer, see
                        <a href="/nerdle-answer-today" class="font-bold text-[#0038ff] underline-offset-4 hover:underline">Today's Nerdle Answer →</a>
                </div>
        </section>

        <!-- Short how-to -->
        <section class="mx-auto max-w-5xl px-4 pb-8 sm:px-6 lg:px-8">
                <div class="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
                        <h2 class="text-lg font-extrabold tracking-tight text-slate-900">How to use the Nerdle solver</h2>
                        <ol class="mt-3 list-decimal space-y-1.5 pl-5 text-sm leading-relaxed text-slate-600">
                                <li>Select your mode — Micro, Mini, Midi, Classic, Maxi, Mini Bi, Quad, Speed, or Instant — to match the Nerdle game you are playing.</li>
                                <li>Type the equation you used in Nerdle and tap each tile until the feedback matches your game.</li>
                                <li>Click Calculate Best Equation, then use the top pick as your next guess.</li>
                        </ol>
                </div>
        </section>

        <div class="max-w-7xl mx-auto py-4 px-4">
                <div class="max-w-2xl mx-auto">

                        {#if loadError}
                                <div class="mb-6 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-red-700 shadow-sm">
                                        <p class="font-bold">Something needs attention</p>
                                        <p class="mt-1 text-sm">{loadError}</p>
                                </div>
                        {/if}

                        {#if isLoading}
                                <div class="bg-white p-8 rounded-2xl border border-slate-200 text-center">
                                        <div class="w-10 h-10 mx-auto border-4 border-teal-200 border-t-teal-600 rounded-full animate-spin"></div>
                                        <p class="mt-4 text-lg font-semibold text-slate-800">Loading {currentMode.name} mode...</p>
                                        <p class="mt-1 text-slate-600">Getting the opening suggestions from the solver worker.</p>
                                </div>
                        {:else}
                                <div class="mb-8">
                                                <div class="bg-white p-6 rounded-2xl border border-slate-200">
                                                        <div class="block text-sm font-bold text-teal-800 uppercase tracking-wider mb-4">
                                                                Puzzle Mode
                                                        </div>
                                                        <div class="rounded-2xl bg-slate-100/90 p-1.5">
                                                                <div class="rounded-xl border border-slate-200 bg-white px-4 py-4">
                                                                        <label
                                                                                for="nerdle-mode"
                                                                                class="block text-xs font-bold uppercase tracking-wide text-slate-500 mb-2"
                                                                        >
                                                                                Select mode
                                                                        </label>
                                                                        <select
                                                                                id="nerdle-mode"
                                                                                class="w-full rounded-xl border-2 border-slate-200 bg-white px-4 py-3 text-base font-bold text-slate-800 shadow-sm outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-200"
                                                                                value={mode}
                                                                                onchange={handleModeSelectChange}
                                                                                disabled={modeSelectDisabled}
                                                                        >
                                                                                {#each MODE_ENTRIES as [modeKey, config]}
                                                                                        <option value={modeKey}>{config.name} ({config.length} chars{config.boards > 1 ? `, ${config.boards} boards` : ''})</option>
                                                                                {/each}
                                                                        </select>
                                                                </div>
                                                        </div>
                                                        <div class="mt-4 grid gap-3 sm:grid-cols-3">
                                                                <div class="rounded-xl border border-slate-100 bg-white px-4 py-4 text-center">
                                                                        <p class="text-xs font-bold uppercase tracking-wide text-slate-500">Current Mode</p>
                                                                        <p class="mt-2 text-xl font-black text-slate-900">{currentMode.name}</p>
                                                                </div>
                                                                <div class="rounded-xl border border-slate-100 bg-white px-4 py-4 text-center">
                                                                        <p class="text-xs font-bold uppercase tracking-wide text-slate-500">Equation Length</p>
                                                                        <p class="mt-2 text-xl font-black text-slate-900">{targetLength} chars</p>
                                                                </div>
                                                                <div class="rounded-xl border border-slate-100 bg-white px-4 py-4 text-center">
                                                                        <p class="text-xs font-bold uppercase tracking-wide text-slate-500">Equation Pool</p>
                                                                        <p class="mt-2 text-xl font-black text-slate-900">{totalCount.toLocaleString()}</p>
                                                                </div>
                                                        </div>
                                                        <div class="mt-4 rounded-xl border border-slate-100 bg-white/80 px-4 py-3 text-sm text-slate-600">
                                                                Start with an equation like
                                                                <span class="font-mono font-bold text-slate-900">{currentMode.example}</span>
                                                                and the worker will return ranked next guesses for the selected mode.
                                                                {#if boardCount > 1}
                                                                        {currentMode.name} plays {boardCount} boards at once: enter each guess once, set the feedback for every board, and suggestions are shown per board.
                                                                {/if}
                                                        </div>
                                                        {#if currentMode.clue}
                                                                <div class="mt-3 rounded-xl border border-amber-100 bg-amber-50/80 px-4 py-3 text-sm text-slate-600">
                                                                        Instant gives you a clue row and one guess: enter the clue exactly as shown (for example <span class="font-mono font-bold text-slate-900">-3164=/8</span>), add it, tap its tiles to match the clue colours, then Calculate — the solver returns the equation that fits.
                                                                </div>
                                                        {/if}
                                                        {#if guesses.length > 0}
                                                                <p class="mt-3 text-sm text-slate-500">
                                                                        Mode is locked while guesses are on the board so feedback stays comparable. Press Reset Solver to switch modes.
                                                                </p>
                                                        {/if}
                                                </div>
                                        </div>

                                <div class="mb-8 rounded-2xl border border-slate-200 bg-white p-6">
                                        <div class="flex flex-wrap items-start justify-between gap-4 mb-5">
                                                <div>
                                                        <div class="block text-sm font-bold text-slate-700 uppercase tracking-wider mb-1">
                                                                Enter Equation
                                                        </div>
                                                        <p class="text-sm text-slate-600">
                                                                Type or tap characters below, then add the equation to your board.
                                                        </p>
                                                </div>
                                                <div class="flex flex-wrap gap-2 text-xs font-bold uppercase tracking-wide">
                                                        <span class="rounded-full border border-teal-200 bg-teal-50 px-3 py-1.5 text-teal-700">
                                                                {currentMode.name}
                                                        </span>
                                                        <span class="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-700">
                                                                {targetLength} chars
                                                        </span>
                                                        <span class="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-700">
                                                                {remaining.toLocaleString()} remaining{boardCount > 1 ? ' (board 1)' : ''}
                                                        </span>
                                                </div>
                                        </div>

                                        <div class="relative w-full max-w-md mx-auto">
                                                <input
                                                        type="text"
                                                        value={currentInput}
                                                        oninput={handleEquationTextInput}
                                                        placeholder={currentMode.example}
                                                        class="w-full px-6 py-4 text-center text-3xl font-black tracking-widest bg-white rounded-2xl border-[3px] border-slate-300 focus:outline-none focus:border-teal-500 focus:ring-4 focus:ring-teal-200 transition-all hover:shadow-xl text-slate-900 font-mono"
                                                        maxlength={targetLength + 6}
                                                        autocomplete="off"
                                                        autocorrect="off"
                                                        autocapitalize="off"
                                                        spellcheck="false"
                                                        onkeydown={handleInputKeydown}
                                                />
                                                <button
                                                        type="button"
                                                        aria-label="Clear equation input"
                                                        onclick={clearInput}
                                                        class="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50"
                                                >
                                                        Clear
                                                </button>
                                        </div>
                                        <div class={getInputMessageClass(inputMessage.tone)}>
                                                {inputMessage.text}
                                        </div>
                                        {#if inputNotice}
                                                <div class="mt-1 text-center text-sm font-semibold text-amber-700" role="status">
                                                        {inputNotice}
                                                </div>
                                        {/if}
                                        {#if guessError}
                                                <div class="mt-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-center text-sm font-semibold text-red-700" role="alert">
                                                        {guessError}
                                                </div>
                                        {/if}
                                        {#if mode === 'maxi'}
                                                <div class="mt-1 text-center text-xs text-slate-500">
                                                        Type ^2 or ^3 for ² / ³, and x for × — both are converted for you.
                                                </div>
                                        {/if}
                                        <div class="mt-5 flex justify-center">
                                                <div class="flex flex-wrap justify-center gap-1.5 rounded-2xl bg-slate-50 px-4 py-4 border border-slate-200">
                                                        {#each Array.from({ length: targetLength }) as _, index}
                                                                <div class={getInputTileClass(targetLength, Boolean(currentInput[index]))}>
                                                                        {currentInput[index] || ''}
                                                                </div>
                                                        {/each}
                                                </div>
                                        </div>

                                        <div class="mt-6 space-y-2">
                                        {#each keypadRows as row, rowIndex}
                                                <div class="flex flex-wrap justify-center gap-2">
                                                        {#each row as key}
                                                                <button
                                                                        type="button"
                                                                        onclick={() => handleKeypadPress(key)}
                                                                        class={`min-w-12 rounded-xl border-2 px-3 py-3 text-sm font-bold shadow-sm transition-all ${
                                                                                key === '='
                                                                                        ? 'border-teal-300 bg-teal-50 text-teal-800 hover:bg-teal-100'
                                                                                        : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                                                                        }`}
                                                                >
                                                                        {key === SUPERSCRIPT_2 ? 'x^2' : key === SUPERSCRIPT_3 ? 'x^3' : key}
                                                                </button>
                                                        {/each}
                                                        {#if rowIndex === keypadRows.length - 1}
                                                                <button
                                                                        type="button"
                                                                        onclick={handleBackspace}
                                                                        class="rounded-xl border-2 border-red-200 bg-red-50 px-4 py-3 text-sm font-bold text-red-700 shadow-sm hover:bg-red-100"
                                                                >
                                                                        DEL
                                                                </button>
                                                        {/if}
                                                </div>
                                        {/each}
                                        </div>

                                        <div class="mt-6 flex justify-center gap-3 flex-wrap">
                                        <button
                                                onclick={addCurrentGuess}
                                                disabled={!canAddGuess || isCheckingGuess}
                                                class="flex items-center space-x-2 px-5 py-3 text-sm font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-xl transition-all shadow-sm hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                                <span>{isCheckingGuess ? 'Checking...' : currentMode.clue && guesses.length === 0 ? 'Add Clue' : 'Add Guess'}</span>
                                        </button>
                                        <button
                                                onclick={resetSolver}
                                                class="flex items-center space-x-2 px-5 py-3 text-sm font-bold text-red-600 hover:text-red-700 bg-white hover:bg-red-50 rounded-xl border-2 border-red-200 transition-all shadow-sm hover:shadow-md"
                                        >
                                                <span>Reset Solver</span>
                                        </button>
                                        </div>
                                </div>

                                {#if guesses.length > 0}
                                        <div class="mb-8 rounded-2xl border border-amber-200 bg-white p-6">
                                                <div class="flex flex-wrap items-start justify-between gap-3 mb-5">
                                                        <div>
                                                                <div class="block text-sm font-bold text-amber-800 uppercase tracking-wider mb-1">
                                                                        Set Nerdle Feedback
                                                                </div>
                                                                <p class="text-sm text-slate-600">
                                                                        Tap each tile until it matches the result from the game{boardCount > 1 ? ' on every board' : ''}.
                                                                </p>
                                                                <div class="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs font-semibold text-slate-600">
                                                                        <span class="inline-flex items-center gap-1.5"><span class="inline-block h-3.5 w-3.5 rounded bg-green-600"></span>Green = correct place</span>
                                                                        <span class="inline-flex items-center gap-1.5"><span class="inline-block h-3.5 w-3.5 rounded bg-purple-500"></span>Purple = in the equation, wrong place</span>
                                                                        <span class="inline-flex items-center gap-1.5"><span class="inline-block h-3.5 w-3.5 rounded bg-slate-400"></span>Gray = not in the equation</span>
                                                                </div>
                                                        </div>
                                                        <button
                                                                onclick={removeLastGuess}
                                                                class="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50"
                                                        >
                                                                Remove Last Entry
                                                        </button>
                                                </div>
                                                <div class="space-y-4">
                                                        {#each guesses as guess, guessIndex}
                                                                <div class="rounded-2xl border border-amber-100 bg-white/90 p-4">
                                                                        {#each guess.feedback as boardFeedback, boardIndex}
                                                                                {#if boardCount > 1}
                                                                                        <p class="mb-1 mt-2 text-center text-xs font-bold uppercase tracking-wide text-slate-500">Board {boardIndex + 1}</p>
                                                                                {/if}
                                                                                <div class="flex justify-center gap-1.5 flex-wrap">
                                                                                        {#each guess.equation.split('') as char, charIndex}
                                                                                                <button
                                                                                                        type="button"
                                                                                                        aria-label={`Board ${boardIndex + 1}, position ${charIndex + 1}, ${char}, ${feedbackLabel(boardFeedback[charIndex])}. Tap to change.`}
                                                                                                        onclick={() => toggleFeedback(guessIndex, boardIndex, charIndex)}
                                                                                                        class={getGuessTileClass(targetLength, boardFeedback[charIndex])}
                                                                                                >
                                                                                                        {char}
                                                                                                </button>
                                                                                        {/each}
                                                                                </div>
                                                                                <div class="mt-2 text-center text-xs text-slate-500">
                                                                                        {#each boardFeedback as value, feedbackIndex}
                                                                                                <span class="inline-block mx-1">{feedbackIndex + 1}: {feedbackLabel(value)}</span>
                                                                                        {/each}
                                                                                </div>
                                                                        {/each}
                                                                </div>
                                                        {/each}
                                                </div>
                                        </div>
                                {/if}

                                <div class="mb-8">
                                        <button
                                                onclick={refreshSolver}
                                                disabled={isCalculating}
                                                class="w-full max-w-md mx-auto flex items-center justify-center gap-3 py-5 px-8 bg-slate-900 hover:from-teal-700 hover:via-teal-700 hover:to-teal-700 text-white font-black text-2xl rounded-2xl transition-all transform active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none"
                                        >
                                                {#if isCalculating}
                                                        <div class="w-7 h-7 border-4 border-white border-t-transparent rounded-full animate-spin"></div>
                                                {:else}
                                                        {guesses.length > 0 ? 'Calculate Best Equation' : 'Get Opening Suggestions'}
                                                {/if}
                                        </button>
                                </div>

                                <div class="bg-white p-6 rounded-2xl border border-slate-200">
                                        <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
                                                <div>
                                                        <h3 class="text-2xl font-black text-slate-900">Solver Suggestions{boardCount > 1 ? ' — Board 1' : ''}</h3>
                                                        <p class="text-slate-600 mt-1">{suggestions.length} shown - {remaining.toLocaleString()} possible equations</p>
                                                        <p class="text-slate-500 mt-1 text-sm">
                                                                These are the top {suggestions.length} ranked next guesses, not the full candidate list — with {remaining.toLocaleString()} equations left, the answer may not be among them yet. Keep entering feedback to narrow it down.
                                                        </p>
                                                        {#if suggestionsStale}
                                                                <p class="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800" role="status">
                                                                        Your guesses/feedback changed since these suggestions were calculated — they are stale. Press Calculate Best Equation for fresh ones.
                                                                </p>
                                                        {/if}
                                                </div>
                                                <div class="grid grid-cols-2 gap-2 text-center">
                                                        <div class="rounded-xl bg-slate-50 px-4 py-3 border border-slate-200">
                                                                <p class="text-xs font-bold uppercase tracking-wide text-slate-500">Remaining</p>
                                                                <p class="mt-1 text-xl font-black text-slate-900">{remaining.toLocaleString()}</p>
                                                        </div>
                                                        <div class="rounded-xl bg-slate-50 px-4 py-3 border border-slate-200">
                                                                <p class="text-xs font-bold uppercase tracking-wide text-slate-500">Pool</p>
                                                                <p class="mt-1 text-xl font-black text-slate-900">{totalCount.toLocaleString()}</p>
                                                        </div>
                                                </div>
                                        </div>

                                        {#if isCalculating}
                                                <div class="rounded-xl border border-slate-200 bg-white px-5 py-10 text-center">
                                                        <div class="w-10 h-10 mx-auto border-4 border-teal-200 border-t-teal-600 rounded-full animate-spin"></div>
                                                        <p class="mt-4 text-base font-semibold text-slate-700">Calculating best equation…</p>
                                                        <p class="mt-1 text-sm text-slate-500">Ranking next guesses from the solver worker.</p>
                                                </div>
                                        {:else if topSuggestion}
                                                <div class="rounded-2xl border border-teal-200 bg-white p-5 mb-4">
                                                        <div class="flex items-center justify-between gap-3 mb-4">
                                                                <div>
                                                                        <p class="text-sm font-bold uppercase tracking-wide text-teal-700">Top Pick</p>
                                                                        <p class="text-xl font-black text-slate-900 mt-1">{topSuggestion.eq}</p>
                                                                        <p class="mt-1 text-sm text-slate-600">Best next guess for the current board.</p>
                                                                </div>
                                                                <div class="rounded-xl bg-white border border-teal-100 px-4 py-2 text-right">
                                                                        <p class="text-xs font-bold uppercase tracking-wide text-slate-500">Entropy</p>
                                                                        <p class="text-lg font-black text-slate-900 mt-1">{topSuggestion.entropy.toFixed(2)}</p>
                                                                </div>
                                                        </div>
                                                        <div class="flex justify-center gap-1 mb-4">
                                                                {#each topSuggestion.eq.split('') as char}
                                                                        <div class={getSuggestionTileClass(targetLength)}>{char}</div>
                                                                {/each}
                                                        </div>
                                                        <div class="grid gap-3 sm:grid-cols-2">
                                                                <button
                                                                        onclick={() => addSuggestedGuess(topSuggestion.eq)}
                                                                        class="rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold px-4 py-3 transition-all"
                                                                >
                                                                        Use This Guess
                                                                </button>
                                                                <button
                                                                        onclick={() => void copyEquation(topSuggestion.eq)}
                                                                        class="rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold px-4 py-3 transition-all"
                                                                >
                                                                        {copiedEq === topSuggestion.eq ? 'Copied' : 'Copy Equation'}
                                                                </button>
                                                        </div>
                                                </div>

                                                {#if moreSuggestions.length > 0}
                                                        <div class="space-y-3">
                                                                {#each moreSuggestions as item, index}
                                                                        <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
                                                                                <div class="flex items-center gap-3">
                                                                                        <div class="w-10 text-center text-sm font-black text-slate-500">#{index + 2}</div>
                                                                                        <div class="flex flex-1 flex-wrap items-center justify-center gap-1">
                                                                                                {#each item.eq.split('') as char}
                                                                                                        <div class={getSuggestionTileClass(targetLength)}>{char}</div>
                                                                                                {/each}
                                                                                        </div>
                                                                                </div>
                                                                                <div class="mt-3 flex flex-wrap items-center justify-between gap-3">
                                                                                        <div class="rounded-full bg-white border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600">
                                                                                                Entropy {item.entropy.toFixed(2)}
                                                                                        </div>
                                                                                        <div class="flex gap-2">
                                                                                                <button
                                                                                                        onclick={() => addSuggestedGuess(item.eq)}
                                                                                                        class="rounded-lg bg-white border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100"
                                                                                                >
                                                                                                        Use
                                                                                                </button>
                                                                                                <button
                                                                                                        onclick={() => void copyEquation(item.eq)}
                                                                                                        class="rounded-lg bg-white border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700 hover:bg-slate-100"
                                                                                                >
                                                                                                        {copiedEq === item.eq ? 'Copied' : 'Copy'}
                                                                                                </button>
                                                                                        </div>
                                                                                </div>
                                                                        </div>
                                                                {/each}
                                                        </div>
                                                {/if}
                                        {:else}
                                                <div class="rounded-xl border border-dashed border-slate-300 bg-slate-50 px-5 py-10 text-center">
                                                        <p class="text-lg font-bold text-slate-900">No suggestions yet</p>
                                                        <p class="text-slate-600 mt-2">Get the opening suggestions or add feedback to narrow the equation pool.</p>
                                                </div>
                                        {/if}
                                </div>

                                {#each boardResults.slice(1) as boardResult, extraIndex}
                                        <div class="bg-white p-6 rounded-2xl border border-slate-200 mt-6">
                                                <h3 class="text-2xl font-black text-slate-900">Solver Suggestions — Board {extraIndex + 2}</h3>
                                                <p class="text-slate-600 mt-1">{boardResult.suggestions.length} shown - {boardResult.remaining.toLocaleString()} possible equations on this board</p>
                                                {#if suggestionsStale}
                                                        <p class="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-800" role="status">
                                                                Stale — press Calculate Best Equation after setting feedback for every board.
                                                        </p>
                                                {/if}
                                                <div class="mt-4 space-y-3">
                                                        {#each boardResult.suggestions as item, index}
                                                                <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
                                                                        <div class="flex items-center gap-3">
                                                                                <span class="w-10 text-center text-sm font-black text-slate-500">#{index + 1}</span>
                                                                                <span class="font-mono text-lg font-bold text-slate-900">{item.eq}</span>
                                                                                <span class="rounded-full bg-white border border-slate-200 px-3 py-1 text-xs font-bold text-slate-600">Entropy {item.entropy.toFixed(2)}</span>
                                                                        </div>
                                                                        <div class="flex gap-2">
                                                                                <button onclick={() => addSuggestedGuess(item.eq)} class="rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold px-4 py-2 transition-all">Use</button>
                                                                                <button onclick={() => void copyEquation(item.eq)} class="rounded-lg border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold px-4 py-2 transition-all">{copiedEq === item.eq ? 'Copied' : 'Copy'}</button>
                                                                        </div>
                                                                </div>
                                                        {/each}
                                                </div>
                                        </div>
                                {/each}
                        {/if}
                </div>
        </div>

        <div class="mx-auto max-w-5xl px-4 py-12 sm:px-6 lg:px-8 space-y-10">
                

                <div class="rounded-3xl border border-slate-200 bg-white p-2">
                </div>

                <section class="rounded-3xl bg-slate-100 p-8 text-center space-y-6">
                        <h2 class="text-2xl font-bold text-slate-900">More Solvers</h2>
                        <div class="flex flex-wrap justify-center gap-3">
                                <a href="/wordle-solver" class="px-5 py-2.5 bg-white rounded-xl font-semibold text-slate-700 shadow-sm hover:shadow-md transition-shadow">Wordle Solver</a>
                                <a href="/waffle-solver" class="px-5 py-2.5 bg-white rounded-xl font-semibold text-slate-700 shadow-sm hover:shadow-md transition-shadow">Waffle Solver</a>
                                <a href="/boggle-solver" class="px-5 py-2.5 bg-white rounded-xl font-semibold text-slate-700 shadow-sm hover:shadow-md transition-shadow">Boggle Solver</a>
                                <a href="/hangman-solver" class="px-5 py-2.5 bg-white rounded-xl font-semibold text-slate-700 shadow-sm hover:shadow-md transition-shadow">Hangman Solver</a>
                                <a href="/squaredle-solver" class="px-5 py-2.5 bg-white rounded-xl font-semibold text-slate-700 shadow-sm hover:shadow-md transition-shadow">Squaredle Solver</a>
                        </div>
                </section>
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
