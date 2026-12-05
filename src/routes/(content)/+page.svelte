<script lang="ts">
  import {
    generateSearchActionSchema,
    generateWebPageSchema
  } from '$lib/seo';
  import { GUIDES } from '$lib/content/guides';

  // Most useful evergreen guides for the homepage internal-link cluster.
  const popularGuides = GUIDES.filter((g) =>
    ['wordle', 'quordle', 'betweenle', 'semantle', 'colordle', 'nerdle'].some((kw) => g.slug.includes(kw))
  ).slice(0, 6);

  let { data } = $props<{ data: { todayStr: string; todayKey: string } }>();
  let todayStr = $derived(data.todayStr);
  let todayKey = $derived(data.todayKey);

  const answerTodayGames = [
    { name: 'Wordle Answer Today', href: '/wordle-answer-today', color: 'bg-teal-600', icon: 'W', isPopular: true },
    { name: 'Canuckle Answer Today', href: '/canuckle-answer-today', color: 'bg-rose-600', icon: 'Ca', isPopular: true },
    { name: 'Betweenle Answer Today', href: '/betweenle-answer-today', color: 'bg-indigo-600', icon: 'Bt', isPopular: true },
    { name: 'Colorfle Answer Today', href: '/colorfle-answer-today', color: 'bg-fuchsia-600', icon: 'Cf', isPopular: true },
    { name: 'Nerdle Answer Today', href: '/nerdle-answer-today', color: 'bg-teal-600', icon: 'Nd', isPopular: true },
    { name: 'Phoodle Answer Today', href: '/phoodle-answer-today', color: 'bg-orange-600', icon: 'P' },
    { name: 'Quordle Answer Today', href: '/quordle-answer-today', color: 'bg-blue-600', icon: 'Q', isPopular: true },
    { name: 'Colordle Answer Today', href: '/colordle-answer-today', color: 'bg-pink-600', icon: 'C' },
    { name: 'Countryle Answer Today', href: '/countryle-answer-today', color: 'bg-teal-600', icon: 'Cy' },
    { name: 'Framed Answer Today', href: '/framed-answer-today', color: 'bg-amber-600', icon: 'Fr' },
    { name: 'Semantle Answer Today', href: '/semantle-answer-today', color: 'bg-cyan-600', icon: 'S' },
    { name: 'Waffle Answer Today', href: '/waffle-answer-today', color: 'bg-amber-600', icon: 'W' },
    { name: 'Globle Answer Today', href: '/globle-answer-today', color: 'bg-sky-600', icon: 'G' },
    { name: 'Dotadle Answer Today', href: '/dotadle-answer-today-updated', color: 'bg-red-600', icon: 'D' },
    { name: 'LoLdle Answer Today', href: '/loldle-answer-today-updated', color: 'bg-violet-600', icon: 'L' },
    { name: 'Pokedle Answer Today', href: '/pokedle-answer-today-updated', color: 'bg-yellow-600', icon: 'P' },
    { name: 'Narutodle Answer Today', href: '/narutodle-answer-today-updated', color: 'bg-orange-600', icon: 'N' },
    { name: 'Smashdle Answer Today', href: '/smashdle-answer-today-updated', color: 'bg-red-600', icon: 'S' },
    { name: 'One Piecedle Answer Today', href: '/onepiecedle-answer-today-updated', color: 'bg-blue-600', icon: 'O' },
    { name: 'Contexto Answer Today', href: '/contexto-answer-today', color: 'bg-violet-600', icon: 'Cx' },
    { name: 'Searchle Answer Today', href: '/searchle-answer-today', color: 'bg-purple-600', icon: 'Se' },
    { name: 'Phrazle Answer Today', href: '/phrazle-answer-today', color: 'bg-teal-600', icon: 'Ph' },
    { name: 'Spotle Answer Today', href: '/spotle-answer-today', color: 'bg-teal-600', icon: 'Sp' },
    { name: 'Worgle Answer Today', href: '/worgle-answer-today', color: 'bg-slate-600', icon: 'Wo' },
    { name: 'Worldle Answer Today', href: '/worldle-answer-today', color: 'bg-sky-600', icon: 'Wr' },
    { name: 'Batter Up Answer Today', href: '/batterup-answer-today', color: 'bg-blue-600', icon: 'Bu' },
    { name: 'Marveldle Answer Today', href: '/marveldle-answer-today', color: 'bg-red-600', icon: 'Mv' },
  ];

  const solverTools = [
    { name: '5-Letter Wordle Solver', href: '/wordle-solver', color: 'bg-teal-600', icon: '5', isPopular: true },
    { name: 'Nerdle Solver', href: '/nerdle-solver', color: 'bg-teal-600', icon: 'Nd', isPopular: true },
    { name: 'Betweenle Solver', href: '/betweenle-solver', color: 'bg-indigo-600', icon: 'Bt', isPopular: true },
    { name: 'Colorfle Solver', href: '/colorfle-solver', color: 'bg-fuchsia-600', icon: 'Cf', isPopular: true },
    { name: 'Boggle Solver', href: '/boggle-solver', color: 'bg-teal-600', icon: 'Bg' },
    { name: 'Hangman Solver', href: '/hangman-solver', color: 'bg-orange-600', icon: 'H' },
    { name: 'Light Out Solver', href: '/light-out-solver', color: 'bg-teal-600', icon: 'Lo' },
    { name: 'Phoodle Solver', href: '/phoodle-solver', color: 'bg-orange-600', icon: 'Ph' },
    { name: 'Quordle Solver', href: '/quordle-solver', color: 'bg-blue-600', icon: 'Q' },
    { name: 'Squaredle Solver', href: '/squaredle-solver', color: 'bg-red-600', icon: 'Sq' },
    { name: 'Colordle Solver', href: '/colordle-solver', color: 'bg-pink-600', icon: 'C' },
    { name: 'Countryle Solver', href: '/countryle-solver', color: 'bg-teal-600', icon: 'Cy' },
    { name: 'Waffle Solver', href: '/waffle-solver', color: 'bg-amber-600', icon: 'W' },
    { name: 'Word Ladder Solver', href: '/word-ladder-solver', color: 'bg-violet-600', icon: 'WL' },
    { name: 'LoLdle Solver', href: '/loldle-solver', color: 'bg-violet-600', icon: 'L' },
    { name: 'Dotadle Solver', href: '/dotadle-solver', color: 'bg-red-600', icon: 'D' },
    { name: 'Pokedle Solver', href: '/pokedle-solver', color: 'bg-yellow-600', icon: 'P' },
    { name: 'Smashdle Solver', href: '/smashdle-solver', color: 'bg-rose-600', icon: 'S' },
    { name: 'Narutodle Solver', href: '/narutodle-solver', color: 'bg-orange-600', icon: 'N' },
    { name: 'Onepiecedle Solver', href: '/onepiecedle-solver', color: 'bg-blue-600', icon: 'O' },
    { name: 'Soundmap Solver', href: '/soundmap-solver', color: 'bg-teal-600', icon: 'SM' },
    { name: 'Searchle Solver', href: '/searchle-solver', color: 'bg-purple-600', icon: 'Se' },
    { name: 'Spotle Solver', href: '/spotle-solver', color: 'bg-teal-600', icon: 'S' },
  ];

  let jsonLd = $derived.by(() =>
    JSON.stringify([
      generateSearchActionSchema('https://wordauditor.com', 'https://wordauditor.com/?q={search_term_string}'),
      generateWebPageSchema(
        'WordAuditor Homepage',
        'Daily puzzle answers, solver tools, and Wordle resources for popular word and trivia games.',
        'https://wordauditor.com',
        {
          dateModified: todayKey
        }
      ),
    ])
  );
</script>

<svelte:head>
  <title>Daily Puzzle Answers, Solvers & Wordle Tools</title>
  <meta name="description" content="Daily answers, hints and solvers for Wordle, Quordle, Betweenle, Worldle, Colordle and 20+ more puzzle games, updated every day." />
  <link rel="canonical" href="https://wordauditor.com/" />
  <meta property="og:title" content="Daily Puzzle Answers, Solvers & Wordle Tools" />
  <meta property="og:description" content="Daily answers, hints and solvers for Wordle, Quordle, Betweenle, Worldle, Colordle and 20+ more puzzle games, updated every day." />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="https://wordauditor.com/" />
  <meta property="og:site_name" content="WordAuditor" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="Daily Puzzle Answers, Solvers & Wordle Tools" />
  <meta name="twitter:description" content="Daily answers, hints and solvers for Wordle, Quordle, Betweenle, Worldle, Colordle and 20+ more puzzle games, updated every day." />
  <meta name="twitter:image" content="https://wordauditor.com/wordauditor-logo.webp" />
  {@html `<script type="application/ld+json">${jsonLd}</script>`}
</svelte:head>

<!-- ═══════════════════════════════════════════════════════════
     HERO SECTION — Flat canvas, serif headline, search
     ═══════════════════════════════════════════════════════════ -->
<section>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-12 lg:pt-20 lg:pb-16">
    <header>
      <!-- Live badge -->
      <div class="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 mb-7">
        <span class="relative flex h-2 w-2">
          <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-teal-400 opacity-75"></span>
          <span class="relative inline-flex rounded-full h-2 w-2 bg-teal-600"></span>
        </span>
        <span class="font-mono text-[11px] uppercase tracking-[0.14em] text-slate-600 dark:text-slate-300">Updated on each game&apos;s daily reset</span>
      </div>

      <!-- Main heading -->
      <h1 class="font-display text-5xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-slate-900 dark:text-slate-50 mb-6 leading-[1.05]">
        Daily Puzzle Answers,<br />
        Solvers &amp; Wordle Tools<span class="text-teal-600 dark:text-teal-400">.</span>
      </h1>

      <p class="max-w-2xl text-base sm:text-xl text-slate-500 dark:text-slate-400 mb-10 leading-relaxed">
        Verified answers for Wordle, Quordle, Phoodle, and 20+ more daily games. Plus smart solvers when you need a hand.
      </p>

      <!-- CTA buttons -->
      <div class="flex flex-col sm:flex-row gap-3 mb-10">
        <a href="/today" class="group px-7 py-3.5 rounded-full bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold text-base hover:bg-slate-700 dark:hover:bg-slate-200 transition-colors duration-200 text-center">
          Today's Answers
          <span class="inline-block ml-2 group-hover:translate-x-0.5 transition-transform duration-200">&rarr;</span>
        </a>
        <a href="/solver" class="px-7 py-3.5 rounded-full bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-base border border-slate-300 dark:border-slate-700 hover:border-slate-900 dark:hover:border-slate-400 transition-colors duration-200 text-center">
          Browse Solvers
        </a>
      </div>

      <!-- Search bar -->
      <form class="flex max-w-2xl overflow-hidden rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800" data-card-filter-form>
        <div class="relative flex-1">
          <svg class="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
          <input
            type="search"
            aria-label="Search games, solvers and answers"
            placeholder="Search games, solvers, answers..."
            class="w-full bg-transparent pl-12 pr-5 py-4 text-base text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 outline-none"
            data-card-filter-input="home-search"
          />
        </div>
        <button
          type="submit"
          class="border-l border-slate-200 dark:border-slate-700 bg-teal-600 hover:bg-teal-500 dark:bg-teal-600 dark:hover:bg-teal-500 px-6 py-4 text-base font-semibold text-white transition-colors duration-200"
        >
          Search
        </button>
      </form>

      <!-- Trust badges -->
      <ul class="mt-10 flex flex-wrap gap-6 sm:gap-8" aria-label="WordAuditor trust signals">
        {#each [
          { label: '100% Free', icon: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z' },
          { label: '27 Games', icon: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10' },
          { label: 'Verified Daily', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z' },
        ] as badge}
          <li class="flex items-center gap-2">
            <svg class="w-5 h-5 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d={badge.icon} /></svg>
            <span class="font-mono text-[11px] font-medium uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400">{badge.label}</span>
          </li>
        {/each}
      </ul>
    </header>
  </div>
</section>

<!-- Game ticker: decorative marquee, the real links are in the grid below. -->
<div class="overflow-hidden border-y border-slate-200 bg-white py-3 dark:border-slate-800 dark:bg-slate-900" aria-hidden="true">
  <div class="animate-marquee flex w-max items-center gap-8 whitespace-nowrap font-mono text-xs uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
    {#each [...answerTodayGames, ...answerTodayGames] as game}
      <span>{game.name.replace(/ Answer Today$/, '')}</span>
      <span class="text-teal-600 dark:text-teal-400">•</span>
    {/each}
  </div>
</div>

<!-- ═══════════════════════════════════════════════════════════
     TODAY'S ANSWERS SECTION
     ═══════════════════════════════════════════════════════════ -->
<section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
  <header class="flex flex-col sm:flex-row sm:items-end sm:justify-between mb-10 gap-4">
    <div>
      <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-600 dark:text-slate-300 mb-4">
        <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
        01 · Updated for {todayStr}
      </div>
      <h2 class="font-display text-4xl sm:text-5xl font-bold text-slate-900 dark:text-slate-50 tracking-tight">Today's Answers</h2>
      <p class="mt-3 text-slate-500 dark:text-slate-400 max-w-xl">Verified answers for every daily puzzle, refreshed on each game&apos;s reset.</p>
    </div>
    <a href="/today" class="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white hover:text-teal-600 dark:hover:text-teal-400 transition-colors shrink-0">
      View all answers
      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg>
    </a>
  </header>
  <ul class="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5" aria-label="Today's answer pages">
    {#each answerTodayGames as game}
      <li
        data-card-filter-item="home-search"
        data-filter-section="answers"
        data-search-text={`${game.name} ${game.href}`}
      >
        <article class="h-full">
          <a
            href={game.href}
            class="group block h-full rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 transition-colors duration-200 hover:bg-[#eff2ff] dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700/60"
          >
            <div class="flex items-start justify-between mb-4">
              <div class="w-11 h-11 sm:w-12 sm:h-12 rounded-xl {game.color} flex items-center justify-center text-white text-lg sm:text-xl font-bold">
                {game.icon}
              </div>
              {#if game.isPopular}
                <span class="font-mono text-[10px] px-2 py-0.5 rounded-full border border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                  Popular
                </span>
              {/if}
            </div>
            <h3 class="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-tight">{game.name}</h3>
            <div class="mt-3 flex items-center font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
              Answer
              <svg class="w-3 h-3 ml-1.5 group-hover:translate-x-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
              </svg>
            </div>
          </a>
        </article>
      </li>
    {/each}
  </ul>
  <p class="mt-6 text-center text-slate-500" hidden data-card-filter-empty="home-search" data-empty-scope="answers">No answer pages matched your search.</p>
</section>

<!-- ═══════════════════════════════════════════════════════════
     SOLVER TOOLS SECTION — Subtle grid background
     ═══════════════════════════════════════════════════════════ -->
<section class="border-y border-slate-200 dark:border-slate-800 bg-white/50 dark:bg-slate-900/40">
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
    <header class="flex flex-col sm:flex-row sm:items-end sm:justify-between mb-10 gap-4">
      <div>
        <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-600 dark:text-slate-300 mb-4">
          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.384-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" /></svg>
          02 · Smart Tools
        </div>
        <h2 class="font-display text-4xl sm:text-5xl font-bold text-slate-900 dark:text-slate-50 tracking-tight">Solver Tools</h2>
        <p class="mt-3 text-slate-500 dark:text-slate-400 max-w-xl">Stuck? Enter your clues and let the solver narrow it down.</p>
      </div>
      <a href="/solver" class="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white hover:text-teal-600 dark:hover:text-teal-400 transition-colors shrink-0">
        View all solvers
        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg>
      </a>
    </header>
    <ul class="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5" aria-label="Solver tools">
      {#each solverTools as tool}
        <li
          data-card-filter-item="home-search"
          data-filter-section="solvers"
          data-search-text={`${tool.name} ${tool.href}`}
        >
          <article class="h-full">
            <a
              href={tool.href}
              class="group block h-full rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 transition-colors duration-200 hover:bg-[#eff2ff] dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700/60"
            >
              <div class="flex items-start justify-between mb-4">
                <div class="w-11 h-11 sm:w-12 sm:h-12 rounded-xl {tool.color} flex items-center justify-center text-white text-lg sm:text-xl font-bold">
                  {tool.icon}
                </div>
                {#if tool.isPopular}
                  <span class="font-mono text-[10px] px-2 py-0.5 rounded-full border border-slate-300 dark:border-slate-600 text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    Popular
                  </span>
                {/if}
              </div>
              <h3 class="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-50 leading-tight">{tool.name}</h3>
              <div class="mt-3 flex items-center font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                Solver
                <svg class="w-3 h-3 ml-1.5 group-hover:translate-x-0.5 transition-transform" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                </svg>
              </div>
            </a>
          </article>
        </li>
      {/each}
    </ul>
    <p class="mt-6 text-center text-slate-500" hidden data-card-filter-empty="home-search" data-empty-scope="solvers">No solver tools matched your search.</p>
  </div>
</section>

<!-- ═══════════════════════════════════════════════════════════
     WHY WORDAUDITOR — Feature cards
     ═══════════════════════════════════════════════════════════ -->
<section class="bg-slate-900 dark:bg-slate-950">
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
  <header class="mb-12">
    <p class="font-mono text-[11px] uppercase tracking-[0.16em] text-slate-400 mb-4">03 · Why WordAuditor</p>
    <h2 class="font-display text-4xl sm:text-5xl font-bold text-white tracking-tight">Why WordAuditor?</h2>
    <p class="mt-3 text-slate-400 max-w-xl">Built by puzzle players who got tired of bouncing between ten different sites.</p>
  </header>
  <ul class="grid grid-cols-1 md:grid-cols-3 gap-5" aria-label="Why WordAuditor">
    <li class="rounded-2xl border border-white/10 bg-white/5 p-6">
      <article>
        <div class="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center mb-4">
          <svg class="w-6 h-6 text-teal-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
        </div>
        <h3 class="text-lg font-bold text-white mb-2">Lightning Fast</h3>
        <p class="text-slate-400 text-sm leading-relaxed">Answers are verified and published as each puzzle rolls over. No unnecessary waiting.</p>
      </article>
    </li>
    <li class="rounded-2xl border border-white/10 bg-white/5 p-6">
      <article>
        <div class="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center mb-4">
          <svg class="w-6 h-6 text-amber-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
        </div>
        <h3 class="text-lg font-bold text-white mb-2">Verified Accurate</h3>
        <p class="text-slate-400 text-sm leading-relaxed">Every answer is pulled straight from each game's source data. When we say it's right, it's right.</p>
      </article>
    </li>
    <li class="rounded-2xl border border-white/10 bg-white/5 p-6">
      <article>
        <div class="w-12 h-12 rounded-xl bg-white/10 flex items-center justify-center mb-4">
          <svg class="w-6 h-6 text-sky-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.384-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z" /></svg>
        </div>
        <h3 class="text-lg font-bold text-white mb-2">40+ Solvers</h3>
        <p class="text-slate-400 text-sm leading-relaxed">Wordle, Quordle, Phoodle, Nerdle, Waffle, Boggle, Hangman — if it's a puzzle, we probably have a solver for it.</p>
      </article>
    </li>
  </ul>
  </div>
</section>

<!-- ═══════════════════════════════════════════════════════════
     READ THE GUIDES — evergreen strategy articles
     ═══════════════════════════════════════════════════════════ -->
<section class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
  <div class="flex flex-col sm:flex-row sm:items-end sm:justify-between mb-10 gap-4">
    <div>
      <div class="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-[11px] uppercase tracking-[0.14em] text-slate-600 dark:text-slate-300 mb-4">
        <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6.253v13m0-13C10.832 5.477 9.246 5 7.5 5S4.168 5.477 3 6.253v13C4.168 18.477 5.754 18 7.5 18s3.332.477 4.5 1.253m0-13C13.168 5.477 14.754 5 16.5 5c1.747 0 3.332.477 4.5 1.253v13C19.832 18.477 18.247 18 16.5 18c-1.746 0-3.332.477-4.5 1.253" /></svg>
        04 · Strategy
      </div>
      <h2 class="font-display text-4xl sm:text-5xl font-bold text-slate-900 dark:text-slate-50 tracking-tight">Read the Guides</h2>
      <p class="mt-3 text-slate-500 dark:text-slate-400 max-w-xl">Practical strategy breakdowns for the games you actually play. No filler.</p>
    </div>
    <a href="/guides" class="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white hover:text-teal-600 dark:hover:text-teal-400 transition-colors shrink-0">
      View all guides
      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg>
    </a>
  </div>

  <ul class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5" aria-label="Popular strategy guides">
    {#each popularGuides as guide}
      <li>
        <a
          href={`/guides/${guide.slug}`}
          class="group flex h-full flex-col rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/50 p-5 transition-colors duration-200 hover:bg-[#eff2ff] dark:hover:bg-slate-700/60"
        >
          <div class="flex items-start gap-3">
            <div class="shrink-0 w-10 h-10 rounded-lg {guide.gradient} flex items-center justify-center text-xl shadow-sm">
              <span aria-hidden="true">{guide.icon}</span>
            </div>
            <div class="min-w-0">
              <p class="font-mono text-[10px] uppercase tracking-[0.16em] text-teal-600 dark:text-teal-400 mb-0.5">{guide.group}</p>
              <h3 class="text-base font-bold text-slate-900 dark:text-slate-50 leading-snug group-hover:text-teal-700 dark:group-hover:text-teal-300 transition-colors">
                {guide.cardTitle}
              </h3>
            </div>
          </div>
          <p class="mt-3 flex-1 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">{guide.description}</p>
          <p class="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-teal-600 dark:text-teal-400 group-hover:gap-2 transition-all">
            Read guide
            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg>
          </p>
        </a>
      </li>
    {/each}
  </ul>
</section>

