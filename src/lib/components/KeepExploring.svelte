<script lang="ts">
  import { parseArchiveDateKey, toArchiveDateKey } from '$lib/archive-page';
  import { KEEP_EXPLORING_CONFIG, type KeepExploringSlug } from '$lib/keep-exploring';

  interface ExploreCard {
    title: string;
    sub: string;
    href: string;
    icon: 'calendar' | 'solver' | 'archive' | 'today';
  }

  let {
    slug,
    puzzleDate = null
  }: {
    slug: KeepExploringSlug;
    /**
     * The page's own puzzle date (YYYY-MM-DD) — the same date the page rendered
     * as "today". The "yesterday" link is derived from it by subtracting one
     * day, never hardcoded. When it is missing or invalid the yesterday card is
     * omitted rather than guessed.
     */
    puzzleDate?: string | null;
  } = $props();

  const config = $derived(KEEP_EXPLORING_CONFIG[slug]);
  const gameName = $derived(config.gameName);

  const puzzleDay = $derived(parseArchiveDateKey(puzzleDate ?? ''));

  function shiftDaysUTC(day: Date, delta: number): Date {
    const d = new Date(day.getTime());
    d.setUTCDate(d.getUTCDate() + delta);
    return d;
  }

  function formatLongUTC(day: Date): string {
    return day.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC'
    });
  }

  const yesterday = $derived(puzzleDay ? shiftDaysUTC(puzzleDay, -1) : null);

  const cards = $derived.by((): ExploreCard[] => {
    const list: ExploreCard[] = [];

    if (config.datedArchive && config.archiveHref && yesterday) {
      // The archive page renders any past day's answer via ?date=, so
      // yesterday's answer is one click away without a per-day page.
      list.push({
        title: `Yesterday's ${gameName} answer`,
        sub: formatLongUTC(yesterday),
        href: `${config.archiveHref}?date=${toArchiveDateKey(yesterday)}`,
        icon: 'calendar'
      });
    } else if (config.archiveHref) {
      // No dated pages, but the game archive lists every past answer by date —
      // yesterday's answer is in there.
      list.push({
        title: `Yesterday's ${gameName} answer`,
        sub: `Find it in the ${gameName} archive`,
        href: config.archiveHref,
        icon: 'calendar'
      });
    }

    list.push({
      title: config.solverLabel,
      sub: config.solverSub,
      href: config.solverHref,
      icon: 'solver'
    });

    if (config.archiveHref) {
      if (config.datedArchive) {
        // Yesterday already has its own card above, so the archive card is
        // for browsing the full history.
        list.push({
          title: `${gameName} archive`,
          sub: 'Every past answer, date by date',
          href: config.archiveHref,
          icon: 'archive'
        });
      } else {
        // Yesterday points at the archive already — this card goes to the
        // all-games today hub instead.
        list.push({
          title: `Today's answers`,
          sub: 'Every game, updated daily',
          href: '/today',
          icon: 'today'
        });
      }
    } else {
      // Games with neither dated pages nor their own archive.
      list.push({
        title: `Today's answers`,
        sub: 'Every game, updated daily',
        href: '/today',
        icon: 'today'
      });
      list.push({
        title: 'Archive hub',
        sub: 'Past answers for every game',
        href: '/archive',
        icon: 'archive'
      });
    }

    return list;
  });

  // Slim footer link to the /today hub, unless a card already covers it.
  const showTodayStrip = $derived(!cards.some((card) => card.href === '/today'));
</script>

<section aria-label="Keep exploring" class="mt-12">
  <h2 class="mb-4 font-display text-xl font-semibold tracking-tight text-[#1a1a1a]">Keep exploring</h2>
  <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
    {#each cards as card}
      <a
        href={card.href}
        class="group flex items-start gap-4 rounded-[10px] border border-[#1a1a1a1a] bg-white p-5 transition-colors hover:border-[#0038ff]"
      >
        <span aria-hidden="true" class="flex size-10 shrink-0 items-center justify-center rounded-[8px] bg-[#f4f4f4] text-[#1a1a1a]">
          {#if card.icon === 'calendar'}
            <svg class="size-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
          {:else if card.icon === 'solver'}
            <svg class="size-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" /></svg>
          {:else if card.icon === 'archive'}
            <svg class="size-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" /></svg>
          {:else}
            <svg class="size-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 3v1m0 16v1m9-9h-1M4 12H3m14.5-6.5l-.7.7M6.2 17.8l-.7.7m12 0l-.7-.7M6.2 6.2l-.7-.7M16 12a4 4 0 11-8 0 4 4 0 018 0z" /></svg>
          {/if}
        </span>
        <span>
          <span class="block text-[15px] font-semibold leading-snug text-[#1a1a1a] group-hover:text-[#0038ff]">{card.title}</span>
          <span class="mt-1 block text-sm leading-relaxed text-[#767676]">{card.sub}</span>
        </span>
      </a>
    {/each}
  </div>
  {#if showTodayStrip}
    <p class="mt-4 text-sm text-[#474747]">
      Playing more than one game?
      <a href="/today" class="font-semibold text-[#0038ff] hover:underline">See all of today's answers →</a>
    </p>
  {/if}
</section>
