<script lang="ts">
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import { generateWebPageSchema } from '$lib/seo';

  const archives = [
    { name: 'Wordle', href: '/wordle-answer-archive', description: 'Every NYT Wordle answer since June 2021', color: 'bg-teal-600', icon: 'Wd' },
    { name: 'Canuckle', href: '/canuckle-archive', description: 'Canuckle answer history with puzzle numbers, dates, and facts', color: 'bg-rose-600', icon: 'Ca' },
    { name: 'Quordle', href: '/quordle-archive', description: 'All four-word puzzle solutions', color: 'bg-blue-600', icon: 'Qd' },
    { name: 'Colorfle', href: '/colorfle-archive', description: 'Daily mixed color answer history', color: 'bg-fuchsia-600', icon: 'Cf' },
    { name: 'Colordle', href: '/colordle-archive', description: 'Complete daily color answer history', color: 'bg-indigo-600', icon: 'Cd' },
    { name: 'Countryle', href: '/countryle-archive', description: 'Past country answers with saved stats', color: 'bg-teal-600', icon: 'Cy' },
    { name: 'Framed', href: '/framed-archive', description: 'Past Framed movie titles by date', color: 'bg-amber-600', icon: 'Fr' },
    { name: 'Semantle', href: '/semantle-archive', description: 'Every secret word since launch', color: 'bg-purple-600', icon: 'Sm' },
    { name: 'Phoodle', href: '/phoodle-archive', description: 'All food word puzzle solutions', color: 'bg-orange-600', icon: 'Ph' },
    { name: 'Globle', href: '/globle-archive', description: 'Daily country answers since 2022', color: 'bg-sky-600', icon: 'Gb' },
    { name: 'Waffle', href: '/waffle-archive', description: 'Complete waffle grid puzzle history', color: 'bg-amber-600', icon: 'Wf' },
    { name: 'Worldle', href: '/worldle-archive', description: 'Country silhouette answers by date', color: 'bg-sky-600', icon: 'WL' },
    { name: 'Nerdle', href: '/nerdle-archive', description: 'Math equation answer history and puzzle dates', color: 'bg-teal-600', icon: 'Nd' },
    { name: 'Searchle', href: '/searchle-archive', description: 'Autocomplete puzzle answers and prompts', color: 'bg-purple-600', icon: 'Sr' },
    { name: 'Contexto', href: '/contexto-archive', description: 'Semantic answer words and game dates', color: 'bg-violet-600', icon: 'Cx' },
    { name: 'Phrazle', href: '/phrazle-archive', description: 'Morning and afternoon phrase archive', color: 'bg-teal-600', icon: 'Pz' },
    { name: 'Spotle', href: '/spotle-archive', description: 'Spotify artist answer history', color: 'bg-teal-600', icon: 'Sp' },
    { name: 'Worgle', href: '/worgle-archive', description: 'Deterministic daily answer history with puzzle numbers', color: 'bg-slate-600', icon: 'Wo' },
    { name: 'Batter Up', href: '/batterup-archive', description: 'Every Batter Up answer: game number, date, player, team and position', color: 'bg-blue-600', icon: 'Bu' },
    { name: 'Marveldle', href: '/marveldle-archive', description: 'Every Marveldle answer in Comics and MCU modes', color: 'bg-red-600', icon: 'Mv' },
  ];

  const archiveGroups: { title: string; blurb: string; names: string[] }[] = [
    { title: 'Word & Letter Games', blurb: 'Word, phrase and meaning archives.', names: ['Wordle', 'Canuckle', 'Quordle', 'Semantle', 'Phoodle', 'Contexto', 'Searchle', 'Phrazle', 'Worgle'] },
    { title: 'Colours, Numbers & Grids', blurb: 'Colour, equation and grid archives.', names: ['Colorfle', 'Colordle', 'Nerdle', 'Waffle'] },
    { title: 'World & Screen', blurb: 'Country, film and artist archives.', names: ['Countryle', 'Globle', 'Worldle', 'Framed', 'Spotle'] },
    { title: 'Character Games', blurb: 'Player and character archives.', names: ['Batter Up', 'Marveldle'] }
  ];
  const groupedArchives = archiveGroups
    .map((g) => ({ ...g, items: g.names.map((n) => archives.find((x) => x.name === n)).filter((x) => x !== undefined) }))
    .filter((g) => g.items.length > 0);
  const groupedArchiveNames = new Set(groupedArchives.flatMap((g) => g.names));
  const otherArchives = archives.filter((x) => !groupedArchiveNames.has(x.name));

  const archiveItemList = archives.map((archive, index) => ({
    '@type': 'ListItem',
    position: index + 1,
    name: `${archive.name} Archive`,
    url: `https://wordauditor.com${archive.href}`
  }));
</script>

<svelte:head>
  <title>Puzzle Answer Archives - Every Daily Game</title>
  <meta name="description" content="Browse past answers for Wordle, Canuckle, Quordle, Colordle, Waffle, Worldle, Nerdle, Contexto, Phrazle and 20+ more games." />
  <link rel="canonical" href="https://wordauditor.com/archive" />
  <meta property="og:title" content="Puzzle Answer Archive - All Solutions" />
  <meta property="og:description" content="Browse full answer history, archive calendars, and past solutions for Wordle, Canuckle, Quordle, Colordle, Semantle, Phoodle, Globle, Waffle, Worldle, Nerdle, Searchle, Contexto, Phrazle, and Spotle." />
  <meta property="og:url" content="https://wordauditor.com/archive" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="WordAuditor" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="Puzzle Answer Archive - All Solutions" />
  <meta name="twitter:description" content="Explore complete answer archives and calendar lookups for Wordle, Canuckle, and the most popular daily puzzle games." />
  <meta name="twitter:image" content="https://wordauditor.com/wordauditor-logo.webp" />
  {@html `<script type="application/ld+json">${JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "CollectionPage",
        "name": "Puzzle Answer Archive",
        "description": "Browse past answers for Wordle, Canuckle, Quordle, Colordle, Waffle, Worldle, Nerdle, Contexto, Phrazle and 20+ more games.",
        "url": "https://wordauditor.com/archive",
        "isPartOf": { "@type": "WebSite", "name": "WordAuditor", "url": "https://wordauditor.com" }
      },
      generateWebPageSchema(
        "Puzzle Answer Archive",
        "Archive hub for past puzzle answers, history pages, and answer calendars.",
        "https://wordauditor.com/archive"
      ),
      {
        "@type": "ItemList",
        "name": "Puzzle archive list",
        "itemListElement": archiveItemList
      }
    ]
  })}</script>`}
</svelte:head>

<div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
  <Breadcrumbs />

  <!-- Page header -->
  <header class="mb-12">
    <div class="flex items-center gap-3 mb-4">
      <div class="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-900/20 flex items-center justify-center">
        <svg class="w-5 h-5 text-teal-600 dark:text-teal-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" /></svg>
      </div>
<<<<<<< Updated upstream
      <span class="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-[#767676]">{archives.length} game archives</span>
=======
      <span class="rounded-full bg-[#ececec] px-3 py-1 text-[12.5px] font-medium text-[#1a1a1a]">{archives.length} game archives</span>
>>>>>>> Stashed changes
    </div>
    <h1 class="text-4xl sm:text-5xl font-extrabold text-slate-900 dark:text-slate-50 tracking-tight leading-[1.1]">
      Puzzle Answer Archives - Every Daily Game — Wordle, Quordle, Nerdle &amp; More
    </h1>
    <p class="mt-3 text-lg text-slate-500 dark:text-slate-400 max-w-2xl">
      Look up any past answer by date. Every archive links to a browsable history page with puzzle numbers.
    </p>
  </header>

  <!-- Archive groups, Toffeekit /tools pattern -->
  {#each groupedArchives as group}
    <section class="mb-12" aria-label={group.title}>
      <header class="mb-5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 class="font-display text-2xl font-semibold tracking-tight text-[#1a1a1a]">{group.title}</h2>
        <span class="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#767676]">{group.items.length} archives</span>
        <p class="w-full text-[15px] text-[#767676]">{group.blurb}</p>
      </header>
      <ul class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {#each group.items as archive}
      <li>
        <article class="h-full">
          <a
            href={archive.href}
            class="group relative block h-full bg-white dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:border-slate-300 dark:hover:border-slate-600"
          >
            <div class="p-5">
              <div class="flex items-start gap-4">
                <div class="flex-shrink-0 w-12 h-12 rounded-xl bg-[#1a1a1a] flex items-center justify-center text-white text-lg font-bold">
                  {archive.icon}
                </div>
                <div class="flex-1 min-w-0">
                  <h3 class="text-base font-bold text-slate-900 dark:text-slate-50 group-hover:text-[#0038ff] transition-colors">
                    {archive.name} Archive
                  </h3>
                  <p class="text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {archive.description}
                  </p>
                </div>
              </div>
              <div class="mt-4 flex items-center justify-end">
                <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                  Browse the full {archive.name} archive
                  <svg class="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/>
                  </svg>
                </span>
              </div>
            </div>
          </a>
        </article>
      </li>
        {/each}
      </ul>
    </section>
  {/each}
  {#if otherArchives.length > 0}
    <ul class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5" aria-label="More archive pages">
      {#each otherArchives as archive}
      <li>
        <article class="h-full">
          <a
            href={archive.href}
            class="group relative block h-full bg-white dark:bg-slate-800/60 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:border-slate-300 dark:hover:border-slate-600"
          >
            <div class="p-5">
              <div class="flex items-start gap-4">
                <div class="flex-shrink-0 w-12 h-12 rounded-xl bg-[#1a1a1a] flex items-center justify-center text-white text-lg font-bold">
                  {archive.icon}
                </div>
                <div class="flex-1 min-w-0">
                  <h3 class="text-base font-bold text-slate-900 dark:text-slate-50 group-hover:text-[#0038ff] transition-colors">
                    {archive.name} Archive
                  </h3>
                  <p class="text-sm text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    {archive.description}
                  </p>
                </div>
              </div>
              <div class="mt-4 flex items-center justify-end">
                <span class="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                  Browse the full {archive.name} archive
                  <svg class="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform duration-200" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7"/>
                  </svg>
                </span>
              </div>
            </div>
          </a>
        </article>
      </li>
      {/each}
    </ul>
  {/if}

  <!-- ═══════════════════════════════════════════════════
       SEO ARTICLE CONTENT — 1500+ words
       ═══════════════════════════════════════════════════ -->
  <article class="mt-16">
    <div class="prose prose-slate dark:prose-invert max-w-none prose-headings:scroll-mt-20">

      <h2 class="text-slate-900 dark:text-slate-50">Why Puzzle Archives Matter</h2>

      <p>
        Daily puzzle games are inherently ephemeral. Today's Wordle is tomorrow's old news, and if you miss a day there's no built-in way to go back and see what the answer was. That's where archives come in. They preserve the history of each game so you can look up any past puzzle by date, verify your memory, or settle an argument about what the answer was on that specific Tuesday three weeks ago.
      
      </p>
      <p>
        Archives also serve a practical purpose for players trying to improve. Looking back at past answers reveals patterns — letter frequencies, common word structures, game-specific quirks. If you notice that Wordle uses words ending in "CK" more often than you'd expect, you can adjust your guessing strategy accordingly. You can't spot those patterns without access to historical data.
      
      </p>
      <p>
        Beyond strategy, archives are a matter of record. Streak verification, statistical analysis, and casual curiosity all require looking up past answers. Some players maintain spreadsheets of their performance over time. Others just want to know what they missed while on vacation. Whatever the reason, the archive is the fastest path to the answer.
      

      </p>
      <h2 class="text-slate-900 dark:text-slate-50">How Each Archive Works</h2>

      <p>
        Every archive page on WordAuditor follows the same structure. You land on a calendar-style interface (or a scrollable list for games that don't use calendar dates). Pick the date you want, and the answer loads immediately. No page reloads for each date — the data is either embedded in the page or fetched in the background so browsing between dates feels instant.
      
      </p>
      <p>
        For Wordle specifically, the archive goes all the way back to puzzle #0 on June 19, 2021 (answer: "CIGAR"). The original Wordle answer list contains 2,315 words, and every one of them is indexed by both date and puzzle number. So if you know the puzzle number — maybe you screenshotted your result grid — you can jump directly to that answer without needing to figure out the date.
      
      </p>
      <p>
        Quordle's archive works similarly but shows all four daily words. The Quordle answer sequence is independent from Wordle's, so you'll find different words on the same date. Canuckle's archive adds an extra layer: each day's answer comes with a Canadian trivia fact, so the archive is useful for more than just the word itself.
      

      </p>
      <h2 class="text-slate-900 dark:text-slate-50">Wordle Archive: The Deepest History</h2>

      <p>
        The Wordle archive is by far the most-used archive on this site, and for good reason. Wordle has been running since mid-2021 with no gaps, which means there are over 1,500 puzzles in the history. The New York Times, which acquired Wordle in early 2022, has occasionally modified the answer list (removing words deemed insensitive), so the archive also serves as a record of these changes.
      
      </p>
      <p>
        Each Wordle archive entry shows the puzzle number, the date, the answer word, and the number of letters. That's it — no fluff. If you want context, the daily article attached to each answer-today page provides that, but the archive is built for speed. You want to know what Wordle #847 was? It's right there. No scrolling, no searching, no guessing at URLs.
      
      </p>
      <p>
        The Wordle archive is particularly useful for players who joined after the NYT acquisition. The early puzzles (pre-acquisition) used a different answer list than the current one, and some of those early words have been permanently removed from the active rotation. The archive preserves them all.
      

      </p>
      <h2 class="text-slate-900 dark:text-slate-50">Multi-Word Archives: Quordle, Phrazle, Octordle</h2>

      <p>
        Archives for multi-word puzzles show every word for a given date. Quordle displays four words, Phrazle displays two phrases (morning and afternoon), and Octordle shows eight words. The archive pages lay these out clearly so you can see at a glance whether your memory of "that day when all four Quordle words were short" matches reality.
      
      </p>
      <p>
        Multi-word archives are also useful for a different kind of analysis: difficulty trends. Some days the Quordle words are all common English words. Other days, one or two of them are obscure. By browsing the archive, you can get a sense of which days were genuinely hard versus which days just felt hard because you got unlucky with your starting words.
      

      </p>
      <h2 class="text-slate-900 dark:text-slate-50">Geography and Trivia Archives</h2>

      <p>
        Worldle, Globle, and Countryle all have country-based archives. These are particularly interesting because you can track geographic patterns. Did Worldle use African countries more often in 2023 than 2024? Are small island nations becoming more common? The archive lets you answer these questions by browsing chronologically.
      
      </p>
      <p>
        Framed's movie archive is sorted by date and shows the film title, release year, and director. Spotle's archive lists the artist and their most-played track. These archives turn each game's history into a browsable cultural catalog — part puzzle resource, part discovery tool for new movies and music.
      

      </p>
      <h2 class="text-slate-900 dark:text-slate-50">Semantic and Word Game Archives</h2>

      <p>
        Semantle and Contexto archives are the most unusual because the answers aren't just words — they're words with associated similarity scores. The archive shows not just what the secret word was, but how it related to common guesses. A day where the answer was "BANK" and the top guess was "MONEY" tells you something about how the semantic model clusters these concepts.
      
      </p>
      <p>
        Searchle's archive is similarly distinctive because it records Google autocomplete suggestions over time. Autocomplete changes as the web changes — a phrase that auto-completed one way in 2023 might not exist in 2024. The Searchle archive is a minor but real snapshot of how people were searching at different points in time.
      
      </p>
      <p>
        Worgle's archive is reliable — the same date always produces the same answer. Unlike some games that have changed their answer sources over time, Worgle doesn't have this problem.
      

      </p>
      <h2 class="text-slate-900 dark:text-slate-50">Technical Architecture of the Archives</h2>

      <p>
        Each archive page is built as a permanent, navigable resource. Instead of generating a separate URL for every single date (which would create thousands of nearly-identical pages), we build one archive page per game with embedded data and client-side navigation. This approach is better for site performance, better for search engine crawling, and better for users who want to browse multiple dates without bouncing between URLs.
      
      </p>
      <p>
        The archive data is stored in JSON files that get bundled at build time. For a game with 1,500 historical entries, the JSON file is typically under 50KB — small enough to load instantly but complete enough to cover the entire history. The client-side code handles date selection, display formatting, and any filtering the user wants to do.
      
      </p>
      <p>
        Some games (like Betweenle and Worgle) use puzzle numbers instead of calendar dates. The archive pages for these games provide both the puzzle number and the corresponding calendar date, so you can cross-reference either way. This matters because Betweenle's puzzle window doesn't align with midnight — a puzzle numbered "382" might correspond to different calendar dates depending on your time zone.
      

      </p>
      <h2 class="text-slate-900 dark:text-slate-50">Using Archives for Pattern Analysis</h2>

      <p>
        If you're the type of player who likes to optimize, the archives are a goldmine. You can track letter frequency over time, identify words that the game has already used (and therefore won't repeat), and spot trends in difficulty. Wordle, for example, has been getting moderately harder over time as the NYT curates the answer list more aggressively.
      
      </p>
      <p>
        The archive also helps with a specific strategic question: "has this word already been an answer?" If you're considering guessing "CRANE" and want to know if it was a past Wordle answer (which would mean it won't appear again), the archive tells you immediately. Not all puzzle games have this constraint — some do repeat words — but for those that don't, the archive eliminates an entire class of wasted guesses.
      
      </p>
    </div>

    <!-- CTA -->
    <div class="mt-14 flex flex-col sm:flex-row items-center justify-center gap-4">
      <a href="/today" class="inline-flex items-center gap-2 px-6 py-3 bg-teal-600 hover:bg-teal-500 text-white font-bold rounded-xl shadow-md shadow-teal-500/20 hover:-translate-y-0.5 transition-all text-sm">
        See Today's Answers
      </a>
      <a href="/wordle-solver" class="inline-flex items-center gap-2 px-6 py-3 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all text-sm">
        Try 5-Letter Wordle Solver
      </a>
    </div>
  </article>
</div>
