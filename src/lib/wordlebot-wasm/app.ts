import {
        getBestLengthForWordlebotGame,
        getWordlebotGame,
        resolveMaxGuesses,
        WORDLEBOT_GAMES
} from './game-config';
import { getCanucklePagePath, getWordlebotSolverPath } from './routes';
import {
        fallbackSuggestions,
        isAllowedGuess,
        orderSuggestionsForDisplay,
        shouldUseWasmFallback,
        solveInTypeScript,
        zeroCandidateMessage
} from './solver-fixes';
import type {
        CanuckleData,
        CanucklePuzzle,
        CanuckleSolverData,
        SolverDataset,
        SolverResponse,
        SolverState,
        SolverTurn,
        WordlebotAppPageConfig,
        WordlebotGameSlug
} from './types';

// One WASM instance per solver key. The promise is cached rather than the resolved function:
// the page warms this on first intent and the mounted app asks for it again a moment later, and
// the value cache let both calls instantiate (and fetch 569 KB of) the same module.
const solverFnCache = new Map<string, Promise<(request: unknown) => unknown>>();
let canuckleDataPromise: Promise<CanuckleData> | null = null;
let canuckleSolverDataPromise: Promise<CanuckleSolverData> | null = null;

function required<T extends Element>(root: ParentNode, selector: string) {
        const node = root.querySelector(selector);
        if (!node) {
                throw new Error(`Missing expected element: ${selector}`);
        }
        return node as T;
}

function escapeHtml(value: string) {
        return String(value)
                .replaceAll('&', '&amp;')
                .replaceAll('<', '&lt;')
                .replaceAll('>', '&gt;')
                .replaceAll('"', '&quot;')
                .replaceAll("'", '&#39;');
}

function renderError(target: HTMLElement, message: string) {
        target.innerHTML = `
                <div class="solver-page">
                        <div class="solver-container">
                                <section class="results-panel">
                                        <p class="loading-card">${escapeHtml(message)}</p>
                                </section>
                        </div>
                </div>
        `;
}

function scheduleWhenIdle(task: () => void, timeout = 1800) {
        if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
                const idleId = window.requestIdleCallback(task, { timeout });
                return () => window.cancelIdleCallback(idleId);
        }

        const timerId = globalThis.setTimeout(task, 350);
        return () => globalThis.clearTimeout(timerId);
}

function renderInitialResultsPlaceholder(container: HTMLElement) {
        container.classList.remove('results-stale');
        container.innerHTML = `
                <div class="loading-card">
                        Solver ready. Suggestions will appear in a moment, or click
                        <strong>calculate next guess</strong>.
                </div>
        `;
}

export function mountWordlebotApp(target: HTMLElement, config: WordlebotAppPageConfig) {
        let destroyed = false;
        // Must be initialized before the early `return` below: function
        // declarations after it hoist, but a `let` there never executes
        // and solveAndRender would TDZ-crash.
        let solveToken = 0;

        void (async () => {
                try {
                        if (config.pageType === 'canuckle-daily') {
                                await renderCanuckleDaily();
                                return;
                        }

                        if (config.pageType === 'canuckle-archive') {
                                await renderCanuckleArchive();
                                return;
                        }

                        await renderSolver(config.game, config.wordLength);
                } catch (error) {
                        if (!destroyed) {
                                renderError(
                                        target,
                                        error instanceof Error ? error.message : 'The WASM solver could not load.'
                                );
                        }
                }
        })();

        return () => {
                destroyed = true;
        };

        async function renderSolver(requestedGame: WordlebotGameSlug, preferredLength?: number) {
                // Hub cards link e.g. /spotle-wordle-solver?game=thirdle so the
                // 3-letter Thirdle mode is reachable without hunting the game
                // dropdown (which used to navigate back to the same page).
                const params = new URLSearchParams(window.location.search);
                const paramGame = params.get('game');
                const gameSlug: WordlebotGameSlug =
                        paramGame && WORDLEBOT_GAMES.some((game) => game.slug === paramGame)
                                ? (paramGame as WordlebotGameSlug)
                                : requestedGame;
                const paramLength = Number(params.get('length'));
                const gameConfig = getWordlebotGame(gameSlug);
                const wordLength = getBestLengthForWordlebotGame(
                        gameSlug,
                        Number.isInteger(paramLength) && paramLength > 0
                                ? paramLength
                                : (preferredLength ?? 5)
                );
                const dataset = await getDatasetForGame(gameSlug, wordLength);
                if (destroyed) return;

                // Hardle boards saved by the old tile-colour UI encode swapped
                // colours, not counts; version the key so they are not silently
                // reinterpreted as correct-spot/wrong-spot totals.
                const storageKey =
                        gameSlug === 'hardle'
                                ? `wordlebot-wasm:${gameSlug}:${wordLength}:counts`
                                : `wordlebot-wasm:${gameSlug}:${wordLength}`;
                const saved = readState(storageKey, wordLength, gameConfig.boards);
                const state: SolverState = {
                        game: gameSlug,
                        gameName: gameConfig.name,
                        boards: gameConfig.boards,
                        wordLength,
                        feedbackMode: gameConfig.feedback,
                        description: gameConfig.description,
                        dataset,
                        bank: saved.bank ?? 'restricted',
                        hardMode: saved.hardMode ?? false,
                        maxGuesses: resolveMaxGuesses(gameSlug, saved.maxGuesses),
                        warmleDistance: saved.warmleDistance ?? 3,
                        turns: saved.turns ?? []
                };

                const extraSetting = gameConfig.supportsWarmleDistance
                        ? `
                                        <label>
                                                Warmle distance
                                                <select id="warmle-distance">
                                                        ${[1, 2, 3]
                                                                .map(
                                                                        (value) => `
                                                                                <option value="${value}" ${value === state.warmleDistance ? 'selected' : ''}>${value}</option>
                                                                        `
                                                                )
                                                                .join('')}
                                                </select>
                                        </label>
                                `
                        : '';

                const bankOptions =
                        state.game === 'canuckle'
                                ? `
                                                <option value="restricted" ${state.bank === 'restricted' ? 'selected' : ''}>Curated Canuckle answers</option>
                                                <option value="complete" ${state.bank === 'complete' ? 'selected' : ''}>Accepted Canuckle words</option>
                                        `
                                : `
                                                <option value="restricted" ${state.bank === 'restricted' ? 'selected' : ''}>Most likely answers</option>
                                                <option value="complete" ${state.bank === 'complete' ? 'selected' : ''}>All possible answers</option>
                                        `;

                const subtitle =
                        state.game === 'wordle'
                                ? `${state.wordLength}-letter clue filtering with ranked next guesses, hard mode support, and fast answer narrowing.`
                                : state.game === 'canuckle'
                                        ? 'Canadian-themed answer filtering with ranked next guesses and direct links to the Canuckle today and archive pages.'
                                        : `${state.gameName} clue filtering with fast next-guess ranking and responsive board updates.`;

                const solverTitle =
                        state.game === 'wordle'
                                ? `${state.wordLength}-Letter Wordle Solver`
                                : state.game === 'spotle'
                                        ? 'Spotle Wordle Solver'
                                        : `${state.gameName} Solver`;

                const headerClass =
                        state.game === 'wordle'
                                ? 'top-of-screen is-wordle'
                                : state.game === 'canuckle'
                                        ? 'top-of-screen is-canuckle'
                                        : 'top-of-screen';

                const solverContainerClass =
                        state.game === 'wordle'
                                ? 'solver-container wordle-solver-container'
                                : state.game === 'canuckle'
                                        ? 'solver-container canuckle-solver-container'
                                        : 'solver-container';

                target.innerHTML = `
                        <div class="solver-page">
                                <div class="${solverContainerClass}" style="--word-length: ${state.wordLength}">
                                        <section class="settings-card">
                                                <div class="settings-grid">
                                                        <label>
                                                                Game
                                                                <select id="game-select">
                                                                        ${WORDLEBOT_GAMES.map(
                                                                                (game) => `
                                                                                        <option value="${game.slug}" ${game.slug === state.game ? 'selected' : ''}>${escapeHtml(game.slug === 'spotle' ? 'Spotle (Wordle)' : game.name)}</option>
                                                                                `
                                                                        ).join('')}
                                                                </select>
                                                        </label>
                                                        <label>
                                                                Word length
                                                                <select id="length-select">
                                                                        ${(state.game === 'spotle' || state.game === 'thirdle'
                                                                                ? [5, 3]
                                                                                : gameConfig.lengths
                                                                        )
                                                                                .map(
                                                                                        (length) => `
                                                                                                <option value="${length}" ${length === state.wordLength ? 'selected' : ''}>${length}${state.game === 'spotle' && length === 3 ? ' (Thirdle)' : ''}${state.game === 'thirdle' && length === 5 ? ' (Spotle)' : ''}</option>
                                                                                        `
                                                                                )
                                                                                .join('')}
                                                                </select>
                                                        </label>
                                                        <label>
                                                                Answers
                                                                <select id="bank-select">${bankOptions}</select>
                                                        </label>
                                                        <label>
                                                                Max guesses
                                                                <select id="max-select">
                                                                        ${Array.from({ length: 19 }, (_, index) => index + 3)
                                                                                .map(
                                                                                        (value) => `
                                                                                                <option value="${value}" ${value === state.maxGuesses ? 'selected' : ''}>${value}</option>
                                                                                        `
                                                                                )
                                                                                .join('')}
                                                                </select>
                                                        </label>
                                                        ${extraSetting}
                                                        <label class="hard-mode-row">
                                                                <span>Hard mode</span>
                                                                <input id="hard-toggle" type="checkbox" ${state.hardMode ? 'checked' : ''} />
                                                        </label>
                                                </div>
                                        </section>

                                        <section class="guesses-panel">
                                                <div class="guess-entry">
                                                        <input id="guess-input" maxlength="${state.wordLength}" autocomplete="off" autocapitalize="characters" inputmode="text" spellcheck="false" placeholder="ENTER YOUR GUESS" aria-label="Enter your ${state.wordLength}-letter guess" aria-describedby="guess-error" />
                                                        <button id="add-guess" class="main-action" type="button">Add guess</button>
                                                </div>
                                                <p id="guess-error" class="guess-error" role="alert" hidden></p>
                                                <p class="hint-text">${escapeHtml(hintTextForGame(state))}</p>
                                                <section id="boards" class="boards"></section>
                                                <div class="next-previous-buttons">
                                                        <button id="solve-button" type="button">calculate next guess</button>
                                                        <button id="undo-button" type="button">remove last guess</button>
                                                        <button id="reset-button" type="button">reset</button>
                                                </div>
                                        </section>

                                        <section id="results" class="results-panel" aria-live="polite" aria-busy="false">
                                                <div class="loading-card"><div class="loading-spinner"></div>Calculating suggestions...</div>
                                        </section>
                                </div>
                        </div>
                `;

                const guessInput = required<HTMLInputElement>(target, '#guess-input');
                const boardsContainer = required<HTMLElement>(target, '#boards');
                const resultsContainer = required<HTMLElement>(target, '#results');

                bindRouting(gameConfig, state.wordLength);
                bindControls({
                        state,
                        storageKey,
                        guessInput,
                        boardsContainer,
                        resultsContainer
                });

                drawBoards(boardsContainer, state, storageKey, resultsContainer);
                renderInitialResultsPlaceholder(resultsContainer);
                resultsContainer.dataset.initialSolvePending = 'true';
                scheduleWhenIdle(() => {
                        if (destroyed || resultsContainer.dataset.initialSolvePending !== 'true') return;
                        resultsContainer.dataset.initialSolvePending = 'false';
                        void solveAndRender(state, resultsContainer);
                });
        }

        async function renderCanuckleDaily() {
                const data = await getCanuckleData();
                if (destroyed) return;

                const visibleDateKey = config.pageType === 'canuckle-daily' ? config.visibleDateKey : getLocalDateKey();
                const visiblePuzzles = getVisibleCanucklePuzzles(data, visibleDateKey);
                const today = visiblePuzzles.find((puzzle) => puzzle.date === visibleDateKey) ?? visiblePuzzles.at(-1);

                if (!today) {
                        renderError(target, 'Canuckle data is not available right now.');
                        return;
                }

						target.innerHTML = `
							<div class="solver-page">
								<div class="solver-container canuckle-daily-container">
									<div class="canuckle-plain">
										<h2 class="canuckle-h2">Puzzle #${today.index}</h2>
										<p class="canuckle-date">${escapeHtml(formatCanuckleDate(today.date))}</p>

										<h3 class="canuckle-h3">Answer</h3>
										<div class="canuckle-answer-reveal">
											<p class="canuckle-answer-word">${escapeHtml(today.answer.toUpperCase())}</p>
											<p class="canuckle-answer-note">Puzzle #${today.index} · ${escapeHtml(formatCanuckleDate(today.date))}</p>
										</div>

										<h3 class="canuckle-h3">Canadian Fact</h3>
										<div class="canuckle-fact-text">${renderCanuckleFact(today)}</div>
									</div>
								</div>
							</div>
						`;
        }

        async function renderCanuckleArchive() {
                const data = await getCanuckleData();
                if (destroyed) return;

                const visibleDateKey = config.pageType === 'canuckle-archive' ? config.visibleDateKey : getLocalDateKey();
                const archive = [...getVisibleCanucklePuzzles(data, visibleDateKey)].reverse();
                const archiveState = { query: '', visibleCount: 250 };

                target.innerHTML = `
                        <div class="solver-page">
                                <div class="solver-container canuckle-archive-container">
                                        <section class="settings-card archive-toolbar">
                                                <div class="archive-toolbar-top">
                                                        <p class="archive-toolbar-copy">Browse ${archive.length} visible Canuckle archive entries without leaving the main archive page.</p>
                                                        <div class="archive-toolbar-actions">
                                                                <a class="subtle-link-button" href="${getCanucklePagePath('today')}">See answer today</a>
                                                                <a class="main-action button-link" href="${getCanucklePagePath('solver')}">Open solver</a>
                                                        </div>
                                                </div>
                                                <label class="archive-search">
                                                        <span>Search archive</span>
                                                        <input id="archive-search" type="search" placeholder="Search by puzzle, date, answer, or fact" />
                                                </label>
                                                <p id="archive-summary" class="hint-text"></p>
                                        </section>

                                        <section id="archive-results" class="results-panel archive-results"></section>
                                        <div class="archive-more-wrap">
                                                <button id="archive-more" class="subtle-link-button" type="button">Load more</button>
                                        </div>
                                </div>
                        </div>
                `;

                const searchInput = required<HTMLInputElement>(target, '#archive-search');
                const summary = required<HTMLElement>(target, '#archive-summary');
                const results = required<HTMLElement>(target, '#archive-results');
                const moreButton = required<HTMLButtonElement>(target, '#archive-more');

                const render = () => {
                        const filtered = archive.filter((puzzle) => matchesArchiveQuery(puzzle, archiveState.query));
                        const visible = filtered.slice(0, archiveState.visibleCount);

                        summary.textContent = `Showing ${visible.length} of ${filtered.length} archived puzzles.`;
                        results.innerHTML = visible
                                .map(
                                        (puzzle) => `
                                                <details class="archive-entry">
                                                        <summary>
                                                                <span class="archive-index">#${puzzle.index}</span>
                                                                <span class="archive-date">${escapeHtml(formatCanuckleDate(puzzle.date))}</span>
                                                                <span class="archive-answer-pill">${escapeHtml(puzzle.answer)}</span>
                                                        </summary>
                                                        <div class="archive-entry-body">
                                                                <div class="canuckle-fact">${renderCanuckleFact(puzzle)}</div>
                                                                <div class="archive-actions">
                                                                        <a class="subtle-link-button" href="${getCanucklePagePath('solver')}">Open Canuckle solver</a>
                                                                </div>
                                                        </div>
                                                </details>
                                        `
                                )
                                .join('');

                        moreButton.hidden = visible.length >= filtered.length;
                };

                searchInput.addEventListener('input', () => {
                        archiveState.query = searchInput.value.trim().toLowerCase();
                        archiveState.visibleCount = 250;
                        render();
                });

                moreButton.addEventListener('click', () => {
                        archiveState.visibleCount += 250;
                        render();
                });

                render();
        }

        function bindRouting(gameConfig: ReturnType<typeof getWordlebotGame>, currentLength: number) {
                required<HTMLSelectElement>(target, '#game-select').addEventListener('change', (event) => {
                        const nextGame = getWordlebotGame(
                                (event.currentTarget as HTMLSelectElement).value as WordlebotGameSlug
                        );
                        const length = getBestLengthForWordlebotGame(nextGame.slug, currentLength);
                        window.location.href = getWordlebotSolverPath(nextGame.slug, length);
                });

                required<HTMLSelectElement>(target, '#length-select').addEventListener('change', (event) => {
                        const length = Number((event.currentTarget as HTMLSelectElement).value);
                        if (gameConfig.slug === 'spotle' && length === 3) {
                                window.location.href = '/spotle-wordle-solver?game=thirdle';
                                return;
                        }
                        if (gameConfig.slug === 'thirdle' && length === 5) {
                                window.location.href = '/spotle-wordle-solver';
                                return;
                        }
                        window.location.href = getWordlebotSolverPath(gameConfig.slug, length);
                });
        }

        function bindControls({
                state,
                storageKey,
                guessInput,
                boardsContainer,
                resultsContainer
        }: {
                state: SolverState;
                storageKey: string;
                guessInput: HTMLInputElement;
                boardsContainer: HTMLElement;
                resultsContainer: HTMLElement;
        }) {
                required<HTMLSelectElement>(target, '#bank-select').addEventListener('change', (event) => {
                        state.bank = (event.currentTarget as HTMLSelectElement).value as 'restricted' | 'complete';
                        persistState(storageKey, state);
                        markResultsDirty(resultsContainer);
                });

                required<HTMLSelectElement>(target, '#max-select').addEventListener('change', (event) => {
                        state.maxGuesses = Number((event.currentTarget as HTMLSelectElement).value);
                        persistState(storageKey, state);
                        markResultsDirty(resultsContainer);
                });

                required<HTMLInputElement>(target, '#hard-toggle').addEventListener('change', (event) => {
                        state.hardMode = (event.currentTarget as HTMLInputElement).checked;
                        persistState(storageKey, state);
                        markResultsDirty(resultsContainer);
                });

                target.querySelector<HTMLSelectElement>('#warmle-distance')?.addEventListener('change', (event) => {
                        state.warmleDistance = Number((event.currentTarget as HTMLSelectElement).value);
                        persistState(storageKey, state);
                        markResultsDirty(resultsContainer);
                });

                const guessError = required<HTMLElement>(target, '#guess-error');
                const showGuessError = (message: string) => {
                        guessError.textContent = message;
                        guessError.hidden = false;
                        guessInput.setAttribute('aria-invalid', 'true');
                        guessInput.focus();
                        guessInput.select();
                };
                const clearGuessError = () => {
                        guessError.textContent = '';
                        guessError.hidden = true;
                        guessInput.removeAttribute('aria-invalid');
                };

                required<HTMLButtonElement>(target, '#add-guess').addEventListener('click', () => {
                        const guess = guessInput.value.trim().toUpperCase();
                        if (!guess) {
                                showGuessError(
                                        `Type a ${state.wordLength}-letter guess first, then click Add guess.`
                                );
                                return;
                        }
                        if (guess.length !== state.wordLength) {
                                showGuessError(
                                        `"${guess}" has ${guess.length} letter${guess.length === 1 ? '' : 's'} — this solver needs a ${state.wordLength}-letter word.`
                                );
                                return;
                        }
                        if (!isAllowedGuess(state.game, state.dataset, guess, state.turns.length)) {
                                showGuessError(
                                        `"${guess}" is not in this game's word list, so it cannot be added. Check the spelling or try another word.`
                                );
                                return;
                        }
                        if (state.turns.some((turn) => turn.guess === guess)) {
                                showGuessError(`"${guess}" is already on the board.`);
                                return;
                        }
                        if (state.turns.length >= state.maxGuesses) {
                                showGuessError(
                                        `You have reached the ${state.maxGuesses}-guess limit. Raise "Max guesses" above, remove the last guess, or reset.`
                                );
                                return;
                        }
                        clearGuessError();

                        state.turns.push({
                                guess,
                                feedback: Array.from({ length: state.boards }, () => defaultFeedbackForGame(state))
                        });
                        guessInput.value = '';
                        drawBoards(boardsContainer, state, storageKey, resultsContainer);
                        persistState(storageKey, state);
                        markResultsDirty(resultsContainer);
                });

                required<HTMLButtonElement>(target, '#solve-button').addEventListener('click', async () => {
                        persistState(storageKey, state);
                        await solveAndRender(state, resultsContainer);
                });

                required<HTMLButtonElement>(target, '#undo-button').addEventListener('click', async () => {
                        state.turns.pop();
                        drawBoards(boardsContainer, state, storageKey, resultsContainer);
                        persistState(storageKey, state);
                        await solveAndRender(state, resultsContainer);
                });

                required<HTMLButtonElement>(target, '#reset-button').addEventListener('click', async () => {
                        state.turns = [];
                        drawBoards(boardsContainer, state, storageKey, resultsContainer);
                        persistState(storageKey, state);
                        await solveAndRender(state, resultsContainer);
                });

                guessInput.addEventListener('input', () => {
                        guessInput.value = guessInput.value.replace(/[^a-z]/gi, '').toUpperCase().slice(0, state.wordLength);
                        if (!guessError.hidden) clearGuessError();
                });

                guessInput.addEventListener('keydown', (event) => {
                        if (event.key === 'Enter') {
                                event.preventDefault();
                                required<HTMLButtonElement>(target, '#add-guess').click();
                        }
                });
        }

        function drawBoards(
                container: HTMLElement,
                state: SolverState,
                storageKey: string,
                resultsContainer: HTMLElement
        ) {
                container.innerHTML = Array.from({ length: state.boards }, (_, boardIndex) => {
                        const boardTurns = state.turns
                                .map((turn, turnIndex) => buildBoardTurnMarkup(state, turn, turnIndex, boardIndex))
                                .join('');

                        return `
                                <article class="board-card">
                                        ${state.boards > 1 ? `<p class="board-label">Board ${boardIndex + 1}</p>` : ''}
                                        <div class="turn-stack">${boardTurns || '<div class="empty-card">No guesses yet.</div>'}</div>
                                </article>
                        `;
                }).join('');

                container.querySelectorAll<HTMLElement>('.tile').forEach((tile) => {
                        tile.addEventListener('click', () => {
                                const turnIndex = Number(tile.dataset.turn);
                                const boardIndex = Number(tile.dataset.board);
                                const letterIndex = Number(tile.dataset.letter);
                                const current = state.turns[turnIndex].feedback[boardIndex][letterIndex];
                                const next = nextColorForGame(state, current);
                                state.turns[turnIndex].feedback[boardIndex] = replaceAt(
                                        state.turns[turnIndex].feedback[boardIndex],
                                        letterIndex,
                                        next
                                );
                                tile.className = `tile color-${next.toLowerCase()}`;
                                tile.setAttribute(
                                        'aria-label',
                                        tileAriaLabel(state, state.turns[turnIndex].guess[letterIndex], next)
                                );
                                persistState(storageKey, state);
                                markResultsDirty(resultsContainer);
                        });
                });

                container.querySelectorAll<HTMLSelectElement>('.woodle-correct, .woodle-wrong').forEach((select) => {
                        select.addEventListener('change', () => {
                                const turnIndex = Number(select.dataset.turn);
                                const boardIndex = Number(select.dataset.board);
                                const turnRow = container.querySelector<HTMLElement>(
                                        `.woodle-row[data-turn="${turnIndex}"][data-board="${boardIndex}"]`
                                );
                                if (!turnRow) return;
                                const correct = Number(turnRow.querySelector<HTMLSelectElement>('.woodle-correct')?.value ?? '0');
                                const wrong = Number(turnRow.querySelector<HTMLSelectElement>('.woodle-wrong')?.value ?? '0');
                                const cappedWrong = Math.max(0, Math.min(state.wordLength - correct, wrong));
                                const wrongSelect = turnRow.querySelector<HTMLSelectElement>('.woodle-wrong');
                                if (wrongSelect) {
                                        // Rebuild so impossible totals (exact 5 +
                                        // misplaced 5) cannot even be selected.
                                        wrongSelect.innerHTML = buildCountOptions(
                                                state.wordLength - correct,
                                                cappedWrong
                                        );
                                        wrongSelect.value = String(cappedWrong);
                                }
                                state.turns[turnIndex].feedback[boardIndex] = buildWoodleFeedback(
                                        state.wordLength,
                                        correct,
                                        cappedWrong
                                );
                                persistState(storageKey, state);
                                markResultsDirty(resultsContainer);
                        });
                });
        }

        function buildBoardTurnMarkup(
                state: SolverState,
                turn: SolverTurn,
                turnIndex: number,
                boardIndex: number
        ) {
                if (state.feedbackMode === 'woodle' || state.feedbackMode === 'hardle') {
                        const feedback = turn.feedback[boardIndex] ?? defaultFeedbackForGame(state);
                        const correct = countFeedback(feedback, 'G');
                        const wrong = countFeedback(feedback, 'Y');
                        return `
                                <div class="woodle-row" data-turn="${turnIndex}" data-board="${boardIndex}">
                                        <div class="guess-row static-word">
                                                ${turn.guess
                                                        .split('')
                                                        .map((letter) => `<span class="tile static-tile" aria-label="${escapeHtml(letter)}">${escapeHtml(letter)}</span>`)
                                                        .join('')}
                                        </div>
                                        <div class="woodle-counts">
                                                <label>
                                                        ${state.feedbackMode === 'hardle' ? 'Correct spot' : 'Exact'}
                                                        <select class="woodle-correct" data-turn="${turnIndex}" data-board="${boardIndex}" aria-label="${state.feedbackMode === 'hardle' ? 'Letters in the correct spot' : 'Exact matches'}">
                                                                ${buildCountOptions(state.wordLength, correct)}
                                                        </select>
                                                </label>
                                                <label>
                                                        ${state.feedbackMode === 'hardle' ? 'Wrong spot' : 'Misplaced'}
                                                        <select class="woodle-wrong" data-turn="${turnIndex}" data-board="${boardIndex}" aria-label="${state.feedbackMode === 'hardle' ? 'Letters in the wrong spot' : 'Misplaced letters'}">
                                                                ${buildCountOptions(state.wordLength - correct, wrong)}
                                                        </select>
                                                </label>
                                        </div>
                                </div>
                        `;
                }

                return `
                        <div class="guess-row" data-turn="${turnIndex}" data-board="${boardIndex}">
                                ${turn.guess
                                        .split('')
                                        .map((letter, letterIndex) => {
                                                const color = turn.feedback[boardIndex]?.[letterIndex] ?? defaultFeedbackForGame(state)[letterIndex];
                                                return `
                                                        <button
                                                                class="tile color-${color.toLowerCase()}"
                                                                type="button"
                                                                data-turn="${turnIndex}"
                                                                data-board="${boardIndex}"
                                                                data-letter="${letterIndex}"
                                                                aria-label="${escapeHtml(tileAriaLabel(state, letter, color))}"
                                                        >${escapeHtml(letter)}</button>
                                                `;
                                        })
                                        .join('')}
                        </div>
                `;
        }

        async function solveAndRender(state: SolverState, container: HTMLElement) {
                const token = ++solveToken;
                container.dataset.initialSolvePending = 'false';
                container.classList.remove('results-stale');
                container.setAttribute('aria-busy', 'true');
                const solveButton = target.querySelector<HTMLButtonElement>('#solve-button');
                const solveButtonLabel = solveButton?.textContent ?? '';
                if (solveButton) {
                        solveButton.disabled = true;
                        solveButton.textContent = 'calculating…';
                }
                container.innerHTML = '<div class="loading-card"><div class="loading-spinner"></div>Calculating suggestions...</div>';

                // Yield to the browser so the loading spinner paints before the
                // synchronous solve blocks the main thread. Without this the old
                // results stay frozen on screen until compute finishes, making
                // the tool look unresponsive.
                await new Promise<void>((resolve) => {
                        if ('requestAnimationFrame' in window) {
                                requestAnimationFrame(() => setTimeout(resolve, 0));
                        } else {
                                setTimeout(resolve, 0);
                        }
                });

                try {
                        let response: SolverResponse;
                        let engine: 'typescript' | 'wasm' = 'typescript';
                        try {
                                // TypeScript engine first: the WASM xordle filter
                                // returns zero candidates for every state, and its
                                // full-game simulation takes ~68s on an 11-letter
                                // first calculate (22s at 4 letters). The TS engine
                                // filters identically (QA-verified counts) and ranks
                                // by expected remaining candidates in milliseconds.
                                response = solveInTypeScript(state);
                        } catch (tsError) {
                                // Telemetry: a TS-engine throw must never be silent.
                                // Count it, flag the container, and log the state
                                // shape so a regression is visible in the console
                                // and to QA drivers instead of hiding behind WASM.
                                const fallbackWindow = window as unknown as {
                                        __wordlebotWasmFallbacks?: number;
                                };
                                fallbackWindow.__wordlebotWasmFallbacks =
                                        (fallbackWindow.__wordlebotWasmFallbacks ?? 0) + 1;
                                container.dataset.wasmFallback = 'true';
                                console.warn('[wordlebot] TS engine failed; WASM fallback evaluated', {
                                        game: state.game,
                                        wordLength: state.wordLength,
                                        turns: state.turns.length,
                                        fallbacks: fallbackWindow.__wordlebotWasmFallbacks,
                                        error: tsError instanceof Error ? tsError.message : String(tsError)
                                });
                                if (!shouldUseWasmFallback(state)) {
                                        // Empty board: WASM full-game simulation is
                                        // the 22-68s freeze and cannot be interrupted
                                        // once started. Fail visibly instead.
                                        throw tsError;
                                }
                                const key = state.game === 'canuckle' ? 'canuckle' : `len${state.wordLength}`;
                                const solve = await getSolveFunction(key);
                                const fallbackStarted = performance.now();
                                engine = 'wasm';
                                response = solve({
                                        game: state.game,
                                        bank: state.bank,
                                        hardMode: state.hardMode,
                                        maxGuesses: state.maxGuesses,
                                        warmleDistance: state.warmleDistance,
                                        turns: state.turns
                                }) as SolverResponse;
                                console.warn('[wordlebot] WASM fallback solve finished', {
                                        game: state.game,
                                        wordLength: state.wordLength,
                                        turns: state.turns.length,
                                        elapsedMs: Math.round(performance.now() - fallbackStarted)
                                });
                        }

                        if (destroyed || token !== solveToken) return;

                        const normalized = orderSuggestionsForDisplay(response.suggestions, engine);
                        const suggestions = fallbackSuggestions({
                                ...response,
                                suggestions: normalized.suggestions
                        });
                        const total = response.totalLikely + response.totalUnlikely;
                        const hasGuesses = state.turns.length > 0;
                        const emptyMessage =
                                hasGuesses && total === 0
                                        ? zeroCandidateMessage(state)
                                        : 'No guesses available from the current state.';
                        container.innerHTML = `
                        ${hasGuesses ? `
                                <h2 class="possibilities total">${total} possibilit${pluralizePossibility(total)}</h2>
                                <h3 class="possibilities separated">
                                        ${response.totalLikely} probable answer${response.totalLikely === 1 ? '' : 's'},
                                        ${response.totalUnlikely} unlikely possibilit${response.totalUnlikely === 1 ? 'y' : 'ies'}.
                                </h3>
                        ` : ''}
                        <h3 class="mini-title">${hasGuesses ? 'Your best possible guesses are:' : 'Best starting words:'}</h3>
                        ${state.boards > 1 && hasGuesses ? `<p class="hint-text">${state.hardMode ? 'Hard mode is on: suggestions reuse every revealed hint on every unsolved board where a legal guess exists.' : 'Ranked for normal mode — a suggestion may not reuse every revealed hint. Turn on Hard mode above if your game requires that.'}</p>` : ''}
                        <ol class="suggestion-list">
                                ${suggestions
                                        .map(
                                                (suggestion) => `
                                                        <li class="suggestion-item">
                                                                <div class="suggestion-word-wrap">
                                                                        <button class="word-button" data-suggestion="${escapeHtml(suggestion.word)}" type="button">${escapeHtml(suggestion.word)}</button>
                                                                </div>
                                                                <div class="score-note">${escapeHtml(formatSuggestionScore(suggestion, state, response.boardCount, normalized.unit))}</div>
                                                        </li>
                                                `
                                        )
                                        .join('') || `<li class="suggestion-item"><div class="score-note">${escapeHtml(emptyMessage)}</div></li>`}
                        </ol>
                        ${hasGuesses && total === 0 ? `<p class="guess-error" role="alert">${escapeHtml(emptyMessage)}</p>` : ''}
                        ${hasGuesses ? `<div class="answers-section">
                                ${response.likelyAnswers
                                        .map(
                                                (answers, index) => {
                                                        const likely = answers;
                                                        const unlikely = response.unlikelyAnswers[index];
                                                        return `
                                                                <div class="candidate-group-open">
                                                                        ${response.boardCount > 1 ? `<p class="board-label">Board ${index + 1}: ${likely.length} probable, ${unlikely.length} unlikely</p>` : ''}
                                                                        <div class="candidate-columns">
                                                                                <div>
                                                                                        <p class="column-heading">Probable answers (${likely.length})</p>
                                                                                        <p>${likely.map(escapeHtml).join(', ') || 'None'}</p>
                                                                                </div>
                                                                                <div>
                                                                                        <p class="column-heading">Unlikely answers (${unlikely.length})</p>
                                                                                        <p>${unlikely.map(escapeHtml).join(', ') || 'None'}</p>
                                                                                </div>
                                                                        </div>
                                                                </div>
                                                        `;
                                                }
                                        )
                                        .join('')}
                        </div>` : ''}
                `;

                        container.querySelectorAll<HTMLButtonElement>('.word-button').forEach((button) => {
                                button.addEventListener('click', () => {
                                        const input = required<HTMLInputElement>(target, '#guess-input');
                                        input.value = button.dataset.suggestion ?? '';
                                        input.focus();
                                        // Auto-submit the guess to the board
                                        required<HTMLButtonElement>(target, '#add-guess').click();
                                });
                        });
                } catch (error) {
                        if (destroyed || token !== solveToken) return;
                        container.innerHTML = `
                                <div class="loading-card">
                                        <p role="alert">The solver could not calculate suggestions${error instanceof Error && error.message ? ` (${escapeHtml(error.message)})` : ''}. Your guesses are still on the board.</p>
                                        <button id="solve-retry" class="main-action" type="button">Try again</button>
                                </div>
                        `;
                        container
                                .querySelector<HTMLButtonElement>('#solve-retry')
                                ?.addEventListener('click', () => void solveAndRender(state, container));
                } finally {
                        if (token === solveToken) {
                                container.setAttribute('aria-busy', 'false');
                                if (solveButton) {
                                        solveButton.disabled = false;
                                        solveButton.textContent = solveButtonLabel;
                                }
                        }
                }
        }
}

async function getDatasetForGame(game: WordlebotGameSlug, length: number) {
        if (game === 'canuckle') {
                return getCanuckleSolverData();
        }

        // Fetch only the specific length dataset from static assets (87-510KB vs 2.96MB bundle)
        const { getWordDataForLength } = await import('./assets/generated/per-length/index.js');
        return getWordDataForLength(length);
}

async function getSolveFunction(key: string) {
        const cached = solverFnCache.get(key);
        if (cached) {
                return cached;
        }

        const pending = (async () => {
                let mod:
                        | {
                                        default: () => Promise<unknown>;
                                        solve: (request: unknown) => unknown;
                          }
                        | undefined;

                switch (key) {
                        case 'len3':
                                mod = await import('./assets/wasm/len3/solver_len3.js');
                                break;
                        case 'len4':
                                mod = await import('./assets/wasm/len4/solver_len4.js');
                                break;
                        case 'len5':
                                mod = await import('./assets/wasm/len5/solver_len5.js');
                                break;
                        case 'len6':
                                mod = await import('./assets/wasm/len6/solver_len6.js');
                                break;
                        case 'len7':
                                mod = await import('./assets/wasm/len7/solver_len7.js');
                                break;
                        case 'len8':
                                mod = await import('./assets/wasm/len8/solver_len8.js');
                                break;
                        case 'len9':
                                mod = await import('./assets/wasm/len9/solver_len9.js');
                                break;
                        case 'len10':
                                mod = await import('./assets/wasm/len10/solver_len10.js');
                                break;
                        case 'len11':
                                mod = await import('./assets/wasm/len11/solver_len11.js');
                                break;
                        case 'canuckle':
                                mod = await import('./assets/wasm/canuckle/solver_canuckle.js');
                                break;
                        default:
                                throw new Error(`Unknown solver key: ${key}`);
                }

                await mod.default();
                return mod.solve;
        })();

        solverFnCache.set(key, pending);

        try {
                return await pending;
        } catch (error) {
                // A failed load must not stay cached, or the retry could never recover.
                solverFnCache.delete(key);
                throw error;
        }
}

/**
 * Preload (without solving) the WASM solver module + dictionary dataset for a page's
 * game/length. Safe to call during browser idle: it only resolves dynamic imports and
 * caches them — it runs zero solve logic, so suggestions are unchanged. When the app
 * later mounts and calls solveAndRender(), the modules are already cached and the first
 * solve starts immediately instead of waiting on a cold import + dataset fetch.
 */
export async function preloadSolverAssets(config: WordlebotAppPageConfig) {
        try {
                if (config.pageType === 'canuckle-daily' || config.pageType === 'canuckle-archive') {
                        await getCanuckleData();
                        return;
                }
                const game = config.game;
                const gameConfig = getWordlebotGame(game);
                const length = getBestLengthForWordlebotGame(game, config.wordLength ?? gameConfig.lengths[0]);
                // The TypeScript engine solves from the dataset; the WASM
                // module is only a fallback and loads on demand if needed.
                await getDatasetForGame(game, length);
        } catch {
                // Preload is best-effort; real errors surface when the app actually mounts.
        }
}

async function getCanuckleSolverData() {
        if (!canuckleSolverDataPromise) {
                canuckleSolverDataPromise = import('./assets/generated/canuckle-solver-data.json').then(
                        (module) => module.default as CanuckleSolverData
                );
        }
        return canuckleSolverDataPromise;
}

async function getCanuckleData() {
        if (!canuckleDataPromise) {
                canuckleDataPromise = import('./assets/generated/canuckle-data.json').then(
                        (module) => module.default as CanuckleData
                );
        }
        return canuckleDataPromise;
}

function getVisibleCanucklePuzzles(data: CanuckleData, visibleDateKey: string = getLocalDateKey()) {
        return data.puzzles.filter((puzzle) => puzzle.date <= visibleDateKey);
}

function getLocalDateKey(date: Date = new Date()) {
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
                date.getDate()
        ).padStart(2, '0')}`;
}

function renderCanuckleFact(puzzle: CanucklePuzzle) {
        const text = puzzle.fact.join('');
        return escapeHtml(
                text
                        .replace(
                                /\s*Check out\s*Practice Mode\s*to play random Canuckle games for fun without affecting your stats or streak numbers!\s*/gi,
                                ''
                        )
                        .replace(
                                /\s*Practice Mode\s*to play random Canuckle games for fun without affecting your stats or streak numbers!\s*/gi,
                                ''
                        )
                        .replace(/\s*Check out\s*$/i, '')
                        .trim()
        );
}

function matchesArchiveQuery(puzzle: CanucklePuzzle, query: string) {
        if (!query) {
                return true;
        }

        const haystack = [`#${puzzle.index}`, puzzle.index, puzzle.answer, puzzle.date, ...puzzle.fact]
                .join(' ')
                .toLowerCase();

        return haystack.includes(query);
}

function formatCanuckleDate(isoDate: string) {
        return new Intl.DateTimeFormat(undefined, {
                month: 'short',
                day: 'numeric',
                year: 'numeric'
        }).format(new Date(`${isoDate}T12:00:00Z`));
}

function readState(key: string, wordLength: number, boards: number) {
        try {
                const parsed = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<SolverState>;
                const turns = Array.isArray(parsed.turns)
                        ? parsed.turns.filter(
                                        (turn) =>
                                                typeof turn?.guess === 'string' &&
                                                new RegExp(`^[A-Z]{${wordLength}}$`).test(turn.guess) &&
                                                Array.isArray(turn.feedback) &&
                                                turn.feedback.length === boards &&
                                                turn.feedback.every(
                                                        (feedback) =>
                                                                typeof feedback === 'string' &&
                                                                new RegExp(`^[BGYX]{${wordLength}}$`).test(feedback)
                                                )
                                )
                        : [];
                return {
                        bank: parsed.bank === 'complete' ? ('complete' as const) : undefined,
                        hardMode: typeof parsed.hardMode === 'boolean' ? parsed.hardMode : undefined,
                        maxGuesses:
                                typeof parsed.maxGuesses === 'number' &&
                                parsed.maxGuesses >= 3 &&
                                parsed.maxGuesses <= 21
                                        ? parsed.maxGuesses
                                        : undefined,
                        warmleDistance: [1, 2, 3].includes(parsed.warmleDistance as number)
                                ? parsed.warmleDistance
                                : undefined,
                        turns
                };
        } catch {
                return { turns: [] };
        }
}

function persistState(key: string, state: SolverState) {
        try {
                localStorage.setItem(
                        key,
                        JSON.stringify({
                                bank: state.bank,
                                hardMode: state.hardMode,
                                maxGuesses: state.maxGuesses,
                                warmleDistance: state.warmleDistance,
                                turns: state.turns
                        })
                );
        } catch {
                // Private mode / quota: the solver still works for this session.
        }
}

function markResultsDirty(container: HTMLElement) {
        if (!container.querySelector('.results-stale-note')) {
                container.insertAdjacentHTML(
                        'afterbegin',
                        `
                                <div class="results-stale-note">
                                        Board updated. Click <strong>calculate next guess</strong> to refresh these results.
                                </div>
                        `
                );
        }
        container.classList.add('results-stale');
}

function buildCountOptions(max: number, selected: number) {
        return Array.from({ length: max + 1 }, (_, value) => {
                const isSelected = value === selected ? 'selected' : '';
                return `<option value="${value}" ${isSelected}>${value}</option>`;
        }).join('');
}

function formatSuggestionScore(
        suggestion: SolverResponse['suggestions'][number],
        state: SolverState,
        boardCount: number,
        unit: 'guesses' | 'solve-rate' | 'score' = 'guesses'
) {
        if (suggestion.note) return suggestion.note;
        if (state.game === 'xordle') return `${suggestion.average.toFixed(3)} merge score`;
        // Multi-board WASM averages (61.946 "guesses" for Quordle/Octordle
        // starters) are not guess counts; label them as the ranking score
        // they are instead of inventing a unit.
        if (boardCount > 1) return `${suggestion.average.toFixed(3)} ranking score (lower is better)`;
        if (unit === 'solve-rate') return `${((1 - suggestion.wrong) * 100).toFixed(2)}% solve rate`;
        const turnsSoFar = state.turns.length;
        if (turnsSoFar === 0) return `${suggestion.average.toFixed(3)} guesses`;
        return `${Math.max(1, suggestion.average - turnsSoFar).toFixed(3)} guesses left`;
}

function tileAriaLabel(state: SolverState, letter: string, color: string) {
        const meaning =
                color === 'G'
                        ? state.game === 'canuckle'
                                ? 'red, correct letter in the correct place'
                                : 'green, correct letter in the correct place'
                        : color === 'Y'
                          ? state.feedbackMode === 'warmle'
                                  ? 'yellow, alphabetically close'
                                  : state.feedbackMode === 'peaks'
                                    ? 'yellow, answer letter is later in the alphabet'
                                    : 'yellow, letter is in the word but in a different place'
                          : color === 'X'
                            ? 'blank, clue hidden'
                            : state.feedbackMode === 'peaks'
                              ? 'gray, answer letter is earlier in the alphabet'
                              : 'gray, letter is not in the word';
        return `${letter}, ${meaning}. Tap to change colour.`;
}

function pluralizePossibility(count: number) {
        return count === 1 ? 'y' : 'ies';
}

function replaceAt(value: string, index: number, char: string) {
        return `${value.slice(0, index)}${char}${value.slice(index + 1)}`;
}

function countFeedback(feedback: string, char: string) {
        return feedback.split('').filter((value) => value === char).length;
}

function buildWoodleFeedback(wordLength: number, correct: number, wrong: number) {
        return `${'G'.repeat(correct)}${'Y'.repeat(wrong)}${'B'.repeat(
                Math.max(0, wordLength - correct - wrong)
        )}`;
}

function defaultFeedbackForGame(state: SolverState) {
        return 'B'.repeat(state.wordLength);
}

function colorOrderForGame(state: SolverState) {
        return state.feedbackMode === 'spotle' ? ['B', 'Y', 'G', 'X'] : ['B', 'Y', 'G'];
}

function nextColorForGame(state: SolverState, current: string) {
        const order = colorOrderForGame(state);
        return order[(order.indexOf(current) + 1) % order.length];
}

function hintTextForGame(state: SolverState) {
        if (state.game === 'canuckle') {
                return "Click tiles to cycle gray, yellow, and red after adding each guess. The answer bank uses Canuckle's Canadian-themed list.";
        }
        if (state.feedbackMode === 'woodle') {
                return 'After each guess, set how many letters are exact matches and how many are misplaced.';
        }
        if (state.feedbackMode === 'warmle') {
                return 'Enter the clue row Warmle gave you first — it can be random letters, not a real word. Click tiles to cycle between gray, yellow, and green. Yellow means alphabetically close, not misplaced.';
        }
        if (state.feedbackMode === 'peaks') {
                return 'Click tiles to cycle between gray, yellow, and green. Gray means the answer letter is earlier; yellow means later.';
        }
        if (state.feedbackMode === 'spotle') {
                return 'Click tiles to cycle gray, yellow, green, and blank after adding each guess.';
        }
        if (state.game === 'hardle') {
                return 'Hardle shows only two counts per guess, with no tile colours. After each guess, set how many letters are in the correct spot and how many are in the wrong spot. A starting clue row can be entered first even if it is not a real word.';
        }
        if (state.game === 'fibble') {
                return 'Enter the clue row Fibble gave you first — it does not need to be a real word. Click tiles to match the clue. In Fibble, one tile in each clue may be a lie.';
        }
        if (state.game === 'xordle') {
                return 'Enter the clue row Xordle gave you first — it does not need to be a real word. Click tiles to match the merged clue coming from the two hidden words.';
        }
        return 'Click tiles to cycle gray, yellow, and green after adding each guess.';
}
