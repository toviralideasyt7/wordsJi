<script lang="ts">
        import { onMount } from 'svelte';
        import { onVisible } from '$lib/on-visible';
        import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
        import { GAME_SOLVER_CONFIGS, getSolverCrossLinks } from '$lib/game-dle/config';
        import { closestGameDleMatches,
                displayGameDleName, filterGameDleCandidates, suggestGameDleGuess } from '$lib/game-dle/filter';
        import { matchesSearchText } from '$lib/text-search';
        import { gameSolverSeoContent } from '$lib/game-dle/seo-content';
        import type {
                AttributeConfig,
                CharacterRecord,
                FeedbackState,
                GuessFeedback,
                SolverGameKey
        } from '$lib/game-dle/types';
        import {
                generateBreadcrumbSchema,
                generateSoftwareApplicationSchema,
                generateWebApplicationSchema,
                generateWebPageSchema
        } from '$lib/seo';

        let { gameKey }: { gameKey: SolverGameKey } = $props();

        // Yellow (partial) only exists for list attributes; scalar attributes
        // are match/wrong, numeric attributes add higher/lower.
        const arrayStates: FeedbackState[] = [null, 'green', 'yellow_up', 'red'];
        const scalarStates: FeedbackState[] = [null, 'green', 'red'];
        const numericStates: FeedbackState[] = [null, 'green', 'yellow_up', 'yellow_down', 'red'];

        let characters = $state<CharacterRecord[]>([]);
        let loading = $state(true);
        let errorMessage = $state<string | null>(null);
        let searchQuery = $state('');
        let showSuggestions = $state(false);
        let guesses = $state<GuessFeedback[]>([]);
        let showHowTo = $state(true);
        let showAllCandidates = $state(false);
        let solverRoot = $state<HTMLElement | null>(null);

        const config = $derived(GAME_SOLVER_CONFIGS[gameKey]);
        const seoContent = $derived(gameSolverSeoContent[gameKey]);
        const crossLinks = $derived(getSolverCrossLinks(gameKey));
        const pageUrl = $derived(`https://wordauditor.com${config.route}`);
        const pageTitle = $derived(seoContent.title);
        const pageDescription = $derived(seoContent.description);
        const pageKeywords = $derived(config.keywords.join(', '));
        const solverOgImage = $derived(`https://wordauditor.com/og/${config.key}-solver.svg`);

        const breadcrumbSchema = $derived(
                generateBreadcrumbSchema([
                        { name: 'Home', url: 'https://wordauditor.com' },
                        { name: 'Solver Tools', url: 'https://wordauditor.com/solver' },
                        { name: config.name }
                ])
        );
        const webApplicationSchema = $derived(
                generateWebApplicationSchema(
                        `${config.name} Solver`,
                        `${config.description} Filter candidates with exact game feedback and solve faster.`
                )
        );
        const softwareSchema = $derived(
                generateSoftwareApplicationSchema(`${config.name} Solver`, 'GameApplication', 'Any')
        );
        const webPageSchema = $derived(generateWebPageSchema(pageTitle, pageDescription, pageUrl));

        async function loadCharacters(dataFile: string): Promise<void> {
                loading = true;
                errorMessage = null;
                searchQuery = '';
                guesses = [];
                showHowTo = true;

                try {
                        const response = await fetch(dataFile);
                        if (!response.ok) {
                                throw new Error(`Could not fetch data: ${response.status}`);
                        }
                        const data = (await response.json()) as unknown;
                        characters = Array.isArray(data) ? (data as CharacterRecord[]) : [];
                } catch (error) {
                        console.error(`Failed loading ${dataFile}`, error);
                        errorMessage = 'Failed to load game data. Please refresh and try again.';
                        characters = [];
                } finally {
                        loading = false;
                }
        }

        onMount(() =>
                // Data file loads when the solver approaches the viewport,
                // not on mount (Wordle-family gate).
                onVisible(solverRoot, () => void loadCharacters(config.dataFile))
        );

        const suggestions = $derived.by(() => {
                if (!searchQuery.trim()) {
                        return [] as CharacterRecord[];
                }

                return characters
                        .filter((character) => {
                                const rawName = character[config.nameKey];
                                return typeof rawName === 'string' && (matchesSearchText(rawName, searchQuery) || matchesSearchText(displayGameDleName(rawName), searchQuery));
                        })
                        .slice(0, 10);
        });

        const candidates = $derived(
                filterGameDleCandidates(characters, config.attributes, guesses)
        );

        const guessedNames = $derived.by(() => {
                return new Set(
                        guesses
                                .map((guess) => guess.character[config.nameKey])
                                .filter((name): name is string => typeof name === 'string')
                );
        });

        const remainingCandidates = $derived(
                candidates.filter((candidate) => {
                        const candidateName = candidate[config.nameKey];
                        return typeof candidateName === 'string' ? !guessedNames.has(candidateName) : true;
                })
        );

        // Cap rendered candidate buttons (was up to ~173 DOM buttons before
        // any guess); full count stays in the heading, rest behind Show all.
        const CANDIDATE_RENDER_CAP = 50;
        const visibleCandidates = $derived(
                showAllCandidates
                        ? remainingCandidates
                        : remainingCandidates.slice(0, CANDIDATE_RENDER_CAP)
        );

        const progress = $derived.by(() => {
                if (characters.length === 0) {
                        return 0;
                }
                const eliminatedCount = characters.length - candidates.length;
                return Math.round((eliminatedCount / characters.length) * 100);
        });

        // Entropy suggestion at any pool size (was null above 20 candidates).
        const suggestion = $derived(
                remainingCandidates.length > 1
                        ? suggestGameDleGuess(remainingCandidates, config.attributes)
                        : null
        );
        const bestGuess = $derived(suggestion?.character ?? null);

        // Zero candidates is never a dead end: closest matches + the tile
        // whose relaxation restores candidates.
        const closest = $derived(
                guesses.length > 0 && remainingCandidates.length === 0
                        ? closestGameDleMatches(characters, config.attributes, guesses, config.nameKey)
                        : null
        );

        function getDisplayName(character: CharacterRecord): string {
                const value = character[config.nameKey];
                return typeof value === 'string' ? displayGameDleName(value) : 'Unknown';
        }

        function handleSelectCharacter(character: CharacterRecord): void {
                guesses = [
                        ...guesses,
                        {
                                character,
                                feedback: {},
                                collapsed: false
                        }
                ];
                searchQuery = '';
                showSuggestions = false;
                showHowTo = false;
        }

        function cycleFeedback(current: FeedbackState, attr: AttributeConfig): FeedbackState {
                const isNumeric = attr.type === 'number' || attr.key === 'release_date';
                const states = isNumeric ? numericStates : attr.type === 'array' ? arrayStates : scalarStates;
                const currentIndex = states.findIndex((item) => item === current);
                const nextIndex = (currentIndex + 1) % states.length;
                return states[nextIndex] ?? null;
        }

        function handleFeedback(guessIndex: number, attrKey: string, nextState: FeedbackState): void {
                guesses = guesses.map((guess, index) => {
                        if (index !== guessIndex) {
                                return guess;
                        }
                        return {
                                ...guess,
                                feedback: {
                                        ...guess.feedback,
                                        [attrKey]: nextState
                                }
                        };
                });
        }

        function removeGuess(indexToRemove: number): void {
                guesses = guesses.filter((_, index) => index !== indexToRemove);
        }

        function toggleGuess(indexToToggle: number): void {
                guesses = guesses.map((guess, index) => {
                        if (index !== indexToToggle) {
                                return guess;
                        }
                        return {
                                ...guess,
                                collapsed: !guess.collapsed
                        };
                });
        }

        function resetAll(): void {
                guesses = [];
                searchQuery = '';
                showSuggestions = false;
                showHowTo = true;
        }

        function formatAttributeValue(value: unknown, attr: AttributeConfig): string {
                if (value === null || value === undefined) {
                        return 'None';
                }

                if (Array.isArray(value)) {
                        const mapped = value.map((entry) => {
                                if (entry === null || entry === undefined) {
                                        return 'None';
                                }
                                if (typeof entry === 'object') {
                                        const nameField = (entry as { name?: unknown }).name;
                                        return nameField ? String(nameField) : JSON.stringify(entry);
                                }
                                return String(entry);
                        });

                        if (mapped.length === 0 || (mapped.length === 1 && mapped[0] === 'None')) {
                                return 'None';
                        }
                        return mapped.join(', ');
                }

                if (attr.key === 'release_date' && typeof value === 'string') {
                        return value.split('-')[0] ?? value;
                }

                if (attr.key === 'bounty' && typeof value === 'number') {
                        return value.toLocaleString('en-US');
                }

                return String(value);
        }

        function formatPreviewValue(value: unknown): string {
                if (value === null || value === undefined) {
                        return 'None';
                }

                if (Array.isArray(value)) {
                        if (value.length === 0) {
                                return 'None';
                        }
                        const normalized = value
                                .map((entry) => {
                                        if (entry === null || entry === undefined) {
                                                return 'None';
                                        }
                                        if (typeof entry === 'object') {
                                                const nameField = (entry as { name?: unknown }).name;
                                                return nameField ? String(nameField) : 'Item';
                                        }
                                        return String(entry);
                                })
                                .filter(Boolean);
                        if (normalized.length === 0) {
                                return 'None';
                        }
                        const short = normalized.slice(0, 2).join(', ');
                        return normalized.length > 2 ? `${short}...` : short;
                }

                if (typeof value === 'number' && value >= 10000) {
                        return value.toLocaleString('en-US');
                }

                return String(value);
        }

        function getFeedbackColorClass(state: FeedbackState): string {
                switch (state) {
                        case 'green':
                                return 'bg-teal-50 border-teal-400 shadow-sm';
                        case 'yellow_up':
                        case 'yellow_down':
                                return 'bg-amber-50 border-amber-400 shadow-sm';
                        case 'red':
                                return 'bg-red-50 border-red-400 shadow-sm';
                        default:
                                return 'bg-slate-50 border-slate-200';
                }
        }

        function getFeedbackButtonClass(state: FeedbackState): string {
                switch (state) {
                        case 'green':
                                return 'bg-teal-500 hover:bg-teal-600 text-white border-teal-600';
                        case 'yellow_up':
                                return 'bg-amber-400 hover:bg-amber-500 text-amber-950 border-amber-500';
                        case 'yellow_down':
                                return 'bg-amber-600 hover:bg-amber-700 text-white border-amber-700';
                        case 'red':
                                return 'bg-red-500 hover:bg-red-600 text-white border-red-600';
                        default:
                                return 'bg-slate-100 hover:bg-slate-200 text-slate-600 border-slate-300';
                }
        }

        function feedbackText(state: FeedbackState, isNumeric: boolean): string {
                if (state === 'green') {
                        return 'Match';
                }
                if (state === 'red') {
                        return 'Wrong';
                }
                if (state === 'yellow_up') {
                        return isNumeric ? 'Higher' : 'Partial';
                }
                if (state === 'yellow_down') {
                        return 'Lower';
                }
                return 'Tap';
        }

        function feedbackSymbol(state: FeedbackState): string {
                if (state === 'green') {
                        return 'OK';
                }
                if (state === 'yellow_up') {
                        return 'UP';
                }
                if (state === 'yellow_down') {
                        return 'DN';
                }
                if (state === 'red') {
                        return 'NO';
                }
                return '--';
        }

</script>

<svelte:head>
        <title>{pageTitle}</title>
        <meta name="description" content={pageDescription} />
        <meta name="keywords" content={pageKeywords} />
        <link rel="canonical" href={pageUrl} />
        <meta property="og:title" content={pageTitle} />
        <meta property="og:description" content={pageDescription} />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:site_name" content="WordAuditor" />
        <meta property="og:image" content={solverOgImage} />
        <meta property="og:image:alt" content={`${config.name} Solver Tool`} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={pageTitle} />
        <meta name="twitter:description" content={pageDescription} />
        <meta name="twitter:image" content={solverOgImage} />
        {@html `<script type="application/ld+json">${JSON.stringify({
                '@context': 'https://schema.org',
                '@graph': [webPageSchema, webApplicationSchema, softwareSchema, breadcrumbSchema]
        })}</script>`}
</svelte:head>

<div class="min-h-screen py-8" bind:this={solverRoot}>
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <Breadcrumbs hideSchema={true} />

                <section class="rounded-3xl bg-white border border-slate-200 p-6 md:p-8 mb-8">
                        <div class="flex flex-wrap items-center justify-between gap-4 mb-5">
                                <div>
                                        <p
                                                class="inline-flex items-center rounded-full bg-teal-100 text-teal-700 px-3 py-1 text-xs font-semibold uppercase tracking-wide"
                                        >
                                                Solver Tool
                                        </p>
                                        <h1 class="mt-3 text-3xl md:text-4xl font-bold tracking-tight text-slate-900">
                                                {config.name} Solver
                                        </h1>
                                        <p class="mt-2 text-slate-600 max-w-3xl">{config.description}</p>
                                </div>
                                <a
                                        href={config.answerRoute}
                                        class="inline-flex items-center rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors"
                                >
                                        View Today's Answer
                                </a>
                        </div>

                        <div class="flex flex-wrap gap-2">
                                {#each crossLinks as link}
                                        <a
                                                href={link.href}
                                                class="inline-flex items-center rounded-full border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:border-slate-400 hover:text-slate-900 transition-colors"
                                        >
                                                {link.label} Solver
                                        </a>
                                {/each}
                        </div>
                </section>

                <section class="rounded-3xl border border-slate-200 bg-white p-5 md:p-6 mb-8" style="min-height: 580px;">
                        {#if loading}
                                <div class="h-[540px] flex flex-col items-center justify-center gap-3">
                                        <div class="w-10 h-10 rounded-full border-4 border-slate-300 border-t-slate-700 animate-spin"></div>
                                        <p class="text-sm text-slate-600">Loading {config.name} characters...</p>
                                </div>
                        {:else if errorMessage}
                                <div class="h-[540px] flex flex-col items-center justify-center gap-3">
                                        <p class="text-red-600 font-medium">{errorMessage}</p>
                                        <button
                                                type="button"
                                                onclick={() => void loadCharacters(config.dataFile)}
                                                class="inline-flex items-center rounded-lg bg-red-600 px-4 py-2 text-white text-sm font-semibold hover:bg-red-700 transition-colors"
                                        >
                                                Retry
                                        </button>
                                </div>
                        {:else}
                                <div class="space-y-4">
                                        <div class="flex gap-2">
                                                <div class="relative flex-1">
                                                        <input
                                                                type="text"
                                                                placeholder={`Type ${config.name} character name to guess...`}
                                                                value={searchQuery}
                                                                oninput={(event) => {
                                                                        searchQuery = (event.currentTarget as HTMLInputElement).value;
                                                                        showSuggestions = true;
                                                                }}
                                                                onfocus={() => {
                                                                        showSuggestions = true;
                                                                }}
                                                                onblur={() => {
                                                                        setTimeout(() => {
                                                                                showSuggestions = false;
                                                                        }, 160);
                                                                }}
                                                                class="w-full h-12 rounded-xl border-2 border-slate-200 px-4 text-base focus:outline-none focus:ring-2 focus:ring-blue-200 focus:border-blue-400"
                                                        />
                                                        {#if showSuggestions && suggestions.length > 0}
                                                                <div
                                                                        class="absolute left-0 right-0 top-full mt-1 rounded-xl border-2 border-blue-200 bg-white overflow-hidden z-30"
                                                                >
                                                                        {#each suggestions.slice(0, 8) as suggestion, index}
                                                                                <button
                                                                                        type="button"
                                                                                        onmousedown={(event) => {
                                                                                                event.preventDefault();
                                                                                                handleSelectCharacter(suggestion);
                                                                                        }}
                                                                                        class="w-full text-left px-4 py-3 border-b border-slate-100 last:border-0 hover:bg-blue-50 transition-colors text-sm font-medium text-slate-800"
                                                                                >
                                                                                        <span class="inline-block w-6 text-slate-400">{index + 1}.</span>
                                                                                        {getDisplayName(suggestion)}
                                                                                </button>
                                                                        {/each}
                                                                </div>
                                                        {/if}
                                                </div>
                                                <button
                                                        type="button"
                                                        onclick={resetAll}
                                                        class="shrink-0 h-12 rounded-xl border-2 border-slate-300 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                                                >
                                                        Reset
                                                </button>
                                        </div>

                                        {#if showHowTo && guesses.length === 0}
                                                <div class="rounded-2xl border-2 border-blue-200 bg-white p-4">
                                                        <h2 class="text-base font-bold text-blue-900 mb-3">How to Use This Solver</h2>
                                                        <div class="grid grid-cols-1 md:grid-cols-4 gap-3 text-sm text-slate-700">
                                                                <div class="rounded-xl bg-white/80 p-3 border border-blue-100">
                                                                        <p class="font-semibold">1. Search</p>
                                                                        <p class="text-xs mt-1">Type a character name and select it as your guess.</p>
                                                                </div>
                                                                <div class="rounded-xl bg-white/80 p-3 border border-blue-100">
                                                                        <p class="font-semibold">2. Compare</p>
                                                                        <p class="text-xs mt-1">Match each attribute with game feedback.</p>
                                                                </div>
                                                                <div class="rounded-xl bg-white/80 p-3 border border-blue-100">
                                                                        <p class="font-semibold">3. Update</p>
                                                                        <p class="text-xs mt-1">Tap buttons to cycle Match/Partial/Wrong.</p>
                                                                </div>
                                                                <div class="rounded-xl bg-white/80 p-3 border border-blue-100">
                                                                        <p class="font-semibold">4. Solve</p>
                                                                        <p class="text-xs mt-1">Candidates automatically narrow after each guess.</p>
                                                                </div>
                                                        </div>
                                                </div>
                                        {/if}

                                        {#if guesses.length > 0}
                                                <div class="rounded-2xl border border-blue-200 bg-white p-3">
                                                        <div class="flex items-center justify-between text-sm mb-2">
                                                                <span class="font-medium text-slate-700">Progress</span>
                                                                <span class="font-bold text-blue-700">{progress}% eliminated</span>
                                                        </div>
                                                        <div class="h-2 rounded-full bg-slate-200 overflow-hidden">
                                                                <div
                                                                        class="h-full bg-blue-600 transition-all duration-300"
                                                                        style={`width: ${progress}%`}
                                                                ></div>
                                                        </div>
                                                        <div class="mt-2 text-right text-xs text-slate-600">
                                                                <strong class="text-slate-800">{remainingCandidates.length}</strong> candidates left
                                                        </div>
                                                </div>
                                        {/if}

                                        {#if guesses.length > 0}
                                                <div class="space-y-2">
                                                        <div class="flex items-center justify-between">
                                                                <h3 class="text-base font-bold text-slate-800">Your Guesses ({guesses.length})</h3>
                                                                <p class="text-xs text-slate-500">Click card header to collapse/expand</p>
                                                        </div>
                                                        {#each guesses as guess, guessIndex}
                                                                {@const feedbackCount = Object.values(guess.feedback).filter((item) => item).length}
                                                                {@const totalAttrs = config.attributes.length}
                                                                <div class="rounded-2xl border-2 border-blue-200 overflow-hidden shadow-sm">
                                                                        <div
                                                                                role="button"
                                                                                tabindex="0"
                                                                                onclick={() => toggleGuess(guessIndex)}
                                                                                onkeydown={(event) => {
                                                                                        if (event.key === 'Enter' || event.key === ' ') {
                                                                                                event.preventDefault();
                                                                                                toggleGuess(guessIndex);
                                                                                        }
                                                                                }}
                                                                                class="w-full px-3 py-3 bg-white flex items-center justify-between text-left cursor-pointer"
                                                                        >
                                                                                <div>
                                                                                        <p class="font-bold text-slate-900">{getDisplayName(guess.character)}</p>
                                                                                        <p class="text-xs text-slate-600">{feedbackCount}/{totalAttrs} attributes marked</p>
                                                                                </div>
                                                                                <div class="flex items-center gap-2">
                                                                                        <button
                                                                                                type="button"
                                                                                                onclick={(event) => {
                                                                                                        event.stopPropagation();
                                                                                                        removeGuess(guessIndex);
                                                                                                }}
                                                                                                class="rounded-lg border border-red-200 bg-red-50 px-2 py-1 text-xs font-semibold text-red-700 hover:bg-red-100 transition-colors"
                                                                                        >
                                                                                                Remove
                                                                                        </button>
                                                                                        <span class="text-xs font-semibold text-slate-500">{guess.collapsed ? 'Expand' : 'Collapse'}</span>
                                                                                </div>
                                                                        </div>

                                                                        {#if !guess.collapsed}
                                                                                <div class="p-3 space-y-2 bg-white">
                                                                                        {#each config.attributes as attr}
                                                                                                {@const value = guess.character[attr.key]}
                                                                                                {@const isNumeric = attr.type === 'number' || attr.key === 'release_date'}
                                                                                                {@const feedback = guess.feedback[attr.key] ?? null}
                                                                                                <div class={`rounded-xl border-2 p-2.5 ${getFeedbackColorClass(feedback)}`}>
                                                                                                        <div class="flex items-center justify-between gap-2">
                                                                                                                <div class="min-w-0">
                                                                                                                        <p class="text-xs text-slate-500">{attr.label}</p>
                                                                                                                        <p class="text-sm font-semibold text-slate-800 truncate">
                                                                                                                                {formatAttributeValue(value, attr)}
                                                                                                                        </p>
                                                                                                                </div>
                                                                                                                <button
                                                                                                                        type="button"
                                                                                                                        onclick={() =>
                                                                                                                                handleFeedback(
                                                                                                                                        guessIndex,
                                                                                                                                        attr.key,
                                                                                                                                        cycleFeedback(feedback, attr)
                                                                                                                                )}
                                                                                                                        class={`rounded-lg border px-2 py-1 text-xs font-semibold transition-colors ${getFeedbackButtonClass(feedback)}`}
                                                                                                                >
                                                                                                                        {feedbackSymbol(feedback)} {feedbackText(feedback, isNumeric)}
                                                                                                                </button>
                                                                                                        </div>
                                                                                                </div>
                                                                                        {/each}
                                                                                </div>
                                                                        {/if}
                                                                </div>
                                                        {/each}
                                                </div>
                                        {/if}

                                        {#if bestGuess}
                                                <div class="rounded-2xl border-2 border-amber-300 bg-white p-4">
                                                        <div class="flex flex-wrap items-center justify-between gap-3">
                                                                <div>
                                                                        <p class="text-xs uppercase font-bold tracking-wide text-amber-700">Suggested next guess</p>
                                                                        <p class="text-lg font-black text-slate-900">{getDisplayName(bestGuess)}</p>
                                                                </div>
                                                                <button
                                                                        type="button"
                                                                        onclick={() => handleSelectCharacter(bestGuess)}
                                                                        class="rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-600 transition-colors"
                                                                >
                                                                        Use Suggestion
                                                                </button>
                                                        </div>
                                                </div>
                                        {/if}

                                        <div class="flex items-center justify-between gap-2">
                                                <h3 class="text-lg font-bold text-slate-800">Possible Answers ({remainingCandidates.length})</h3>
                                                {#if guesses.length === 0}
                                                        <p class="text-xs text-slate-500">Start by searching your first guess above</p>
                                                {/if}
                                        </div>

                                        <div class="max-h-[540px] overflow-y-auto pr-1">
                                                {#if remainingCandidates.length > 0}
                                                        <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-2">
                                                                {#each visibleCandidates as candidate}
                                                                        <button
                                                                                type="button"
                                                                                onclick={() => handleSelectCharacter(candidate)}
                                                                                class="rounded-xl border-2 border-slate-200 bg-white text-left p-2.5 hover:border-blue-400 hover:shadow-md transition-all"
                                                                        >
                                                                                <p class="font-semibold text-sm text-slate-800 truncate">
                                                                                        {getDisplayName(candidate)}
                                                                                </p>
                                                                                <div class="mt-1.5 space-y-0.5">
                                                                                        {#each config.attributes.slice(0, 3) as attr}
                                                                                                <p class="text-[11px] text-slate-600 truncate">
                                                                                                        <span class="text-slate-500">{attr.label}:</span>
                                                                                                        <span class="ml-1 font-medium">{formatPreviewValue(candidate[attr.key])}</span>
                                                                                                </p>
                                                                                        {/each}
                                                                                </div>
                                                                        </button>
                                                                {/each}
                                                        </div>
                                                        {#if remainingCandidates.length > CANDIDATE_RENDER_CAP}
                                                                <button
                                                                        type="button"
                                                                        onclick={() => (showAllCandidates = !showAllCandidates)}
                                                                        class="mt-3 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:border-blue-400 hover:text-blue-600 transition-colors"
                                                                >
                                                                        {showAllCandidates
                                                                                ? 'Show fewer'
                                                                                : `Show all ${remainingCandidates.length} candidates`}
                                                                </button>
                                                        {/if}
                                                {:else}
                                                        <div class="rounded-2xl border border-amber-300 bg-amber-50 p-5">
                                                                <p class="text-slate-800 font-semibold">No candidate matches every entered clue.</p>
                                                                <p class="text-sm text-slate-600 mt-1">
                                                                        A tile may have been misread, or the game's data may differ from this database.
                                                                        {#if closest && closest.relaxOptions.length > 0}
                                                                                Relaxing <strong>{closest.relaxOptions[0].label}</strong> would leave {closest.relaxOptions[0].candidateCount} candidate{closest.relaxOptions[0].candidateCount === 1 ? '' : 's'} — re-check that tile first.
                                                                        {/if}
                                                                </p>
                                                                {#if closest && closest.matches.length > 0}
                                                                        <p class="text-sm font-semibold text-slate-800 mt-4">Closest matches</p>
                                                                        <div class="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                                                {#each closest.matches as match}
                                                                                        <button
                                                                                                type="button"
                                                                                                onclick={() => handleSelectCharacter(match.character)}
                                                                                                class="rounded-xl border border-amber-200 bg-white text-left p-3 hover:border-amber-400 transition-all"
                                                                                        >
                                                                                                <p class="font-semibold text-sm text-slate-800">{getDisplayName(match.character)}</p>
                                                                                                <p class="text-xs text-slate-500 mt-0.5">
                                                                                                        Matches {match.matched}/{match.total} entered clues{#if match.failedLabels.length > 0} — differs on {match.failedLabels.join(', ')}{/if}
                                                                                                </p>
                                                                                        </button>
                                                                                {/each}
                                                                        </div>
                                                                {/if}
                                                        </div>
                                                {/if}
                                        </div>
                                </div>
                        {/if}
                </section>

        </div>
</div>
