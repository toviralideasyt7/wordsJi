<script lang="ts">
  import { page } from '$app/stores';

  const navLinks = [
    { name: 'Home', href: '/', count: '' },
    { name: "Today's Answers", href: '/today', count: '27' },
    { name: 'Solvers', href: '/solver', count: '51' },
    { name: 'Archives', href: '/archive', count: '20' },
    { name: 'Guides', href: '/guides', count: '22' },
    { name: 'About', href: '/about', count: '' },
  ];

  const games = [
    { name: 'Wordle', href: '/wordle-answer-today', color: 'bg-green-600', letter: 'W' },
    { name: 'Quordle', href: '/quordle-answer-today', color: 'bg-violet-600', letter: 'Q' },
    { name: 'Contexto', href: '/contexto-answer-today', color: 'bg-orange-600', letter: 'C' },
    { name: 'Waffle', href: '/waffle-answer-today', color: 'bg-amber-600', letter: 'W' },
    { name: 'Globle', href: '/globle-answer-today', color: 'bg-sky-600', letter: 'G' },
    { name: 'Nerdle', href: '/nerdle-answer-today', color: 'bg-indigo-600', letter: 'N' },
    { name: 'Semantle', href: '/semantle-answer-today', color: 'bg-rose-600', letter: 'S' },
    { name: 'Worldle', href: '/worldle-answer-today', color: 'bg-emerald-600', letter: 'W' },
  ];

  function isActive(pathname: string, href: string) {
    return pathname === href || (href !== '/' && pathname.startsWith(href));
  }
</script>

<!-- Desktop sidebar: fixed rail, content column is offset by the layout. -->
<aside class="fixed inset-y-0 left-0 z-40 hidden w-[260px] flex-col overflow-y-auto border-r border-slate-200 bg-[#f4f4f4] px-5 py-6 lg:flex dark:border-slate-800 dark:bg-slate-900">
  <a href="/" class="flex items-center gap-2.5" aria-label="WordAuditor home">
    <span class="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-slate-900 dark:bg-white">
      <span class="font-display text-lg font-bold leading-none text-white dark:text-slate-900">w</span>
    </span>
    <span class="font-display text-[1.45rem] font-bold leading-none tracking-tight text-slate-900 dark:text-white">WordAuditor</span>
  </a>
  <p class="mt-3 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">Daily answers · Solvers · Guides</p>

  <form action="/" method="get" class="mt-5">
    <div class="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 transition-colors focus-within:border-slate-400">
      <svg class="h-4 w-4 shrink-0 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
      <input id="sidebar-search" type="search" name="q" placeholder="Search games & solvers" aria-label="Search games and solvers" class="w-full min-w-0 bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400" />
      <kbd class="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">Ctrl K</kbd>
    </div>
  </form>

  <nav aria-label="Primary" class="mt-8">
    <ul class="space-y-1">
      {#each navLinks as link}
        {@const active = isActive($page.url.pathname, link.href)}
        <li>
          <a
            href={link.href}
            class="flex items-center justify-between rounded-lg px-3 py-2 text-[0.9rem] font-medium transition-colors {active
              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
              : 'text-slate-600 hover:bg-white hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white'}"
          >
            {link.name}
            {#if link.count}
              <span class="font-mono text-[10px] {active ? 'text-slate-300 dark:text-slate-500' : 'text-slate-400'}">{link.count}</span>
            {/if}
          </a>
        </li>
      {/each}
    </ul>
  </nav>

  <p class="mt-9 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">Popular today</p>
  <ul class="mt-3 space-y-1">
    {#each games as game}
      <li>
        <a href={game.href} class="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 transition-colors hover:bg-white dark:hover:bg-slate-800">
          <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-md {game.color} text-[10px] font-bold text-white">{game.letter}</span>
          <span class="text-sm text-slate-600 group-hover:text-slate-900 dark:text-slate-400 dark:group-hover:text-white">{game.name} answer</span>
        </a>
      </li>
    {/each}
  </ul>

  <div class="mt-auto border-t border-slate-200 pt-4 dark:border-slate-800">
    <nav class="flex gap-2" aria-label="WordAuditor social links">
      <a href="https://www.facebook.com/wordsolverx/" target="_blank" rel="noopener noreferrer" class="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-400 transition-colors hover:border-slate-900 hover:text-slate-900 dark:border-slate-700 dark:hover:border-white dark:hover:text-white" aria-label="Facebook">
        <svg class="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
      </a>
      <a href="https://www.pinterest.com/wordsolverx/" target="_blank" rel="noopener noreferrer" class="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-400 transition-colors hover:border-slate-900 hover:text-slate-900 dark:border-slate-700 dark:hover:border-white dark:hover:text-white" aria-label="Pinterest">
        <svg class="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 0 1 .083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12.017 24c6.624 0 11.99-5.367 11.99-11.988C24.007 5.367 18.641 0 12.017 0z"/></svg>
      </a>
      <a href="https://t.me/wordsolverx" target="_blank" rel="noopener noreferrer" class="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-400 transition-colors hover:border-slate-900 hover:text-slate-900 dark:border-slate-700 dark:hover:border-white dark:hover:text-white" aria-label="Telegram">
        <svg class="h-3.5 w-3.5" fill="currentColor" viewBox="0 0 24 24"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.479.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>
      </a>
    </nav>
    <p class="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-slate-400">Answers verified daily</p>
  </div>
</aside>

<!-- Mobile top bar: the sidebar collapses to a bar + CSS-only menu. -->
<div class="sticky top-0 z-50 border-b border-slate-200 bg-[#f4f4f4]/90 backdrop-blur-md lg:hidden dark:border-slate-800 dark:bg-slate-900/90">
  <div class="flex h-[58px] items-center justify-between px-4">
    <a href="/" class="flex items-center gap-2.5" aria-label="WordAuditor home">
      <span class="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-900 dark:bg-white">
        <span class="font-display text-base font-bold leading-none text-white dark:text-slate-900">w</span>
      </span>
      <span class="font-display text-xl font-bold leading-none tracking-tight text-slate-900 dark:text-white">WordAuditor</span>
    </a>

    <div class="relative">
      <details class="mobile-nav">
        <summary class="cursor-pointer list-none rounded-lg p-2 text-slate-600 transition-colors hover:bg-white hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white">
          <span class="sr-only">Toggle menu</span>
          <svg class="nav-icon-open h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          <svg class="nav-icon-close h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true">
            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
          </svg>
        </summary>
        <div class="absolute right-0 top-full mt-2 max-h-[calc(100vh-80px)] w-72 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-800">
          <nav aria-label="Mobile">
            <ul class="space-y-0.5">
              {#each navLinks as link}
                {@const active = isActive($page.url.pathname, link.href)}
                <li>
                  <a
                    href={link.href}
                    class="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors {active
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-700'}"
                  >
                    {link.name}
                    {#if link.count}
                      <span class="font-mono text-[10px] text-slate-400">{link.count}</span>
                    {/if}
                  </a>
                </li>
              {/each}
            </ul>
          </nav>
          <p class="px-3 pb-1 pt-4 font-mono text-[10px] uppercase tracking-[0.18em] text-slate-400">Popular today</p>
          <ul class="space-y-0.5 pb-1">
            {#each games as game}
              <li>
                <a href={game.href} class="flex items-center gap-2.5 rounded-lg px-2 py-2 transition-colors hover:bg-slate-100 dark:hover:bg-slate-700">
                  <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-md {game.color} text-[10px] font-bold text-white">{game.letter}</span>
                  <span class="text-sm text-slate-600 dark:text-slate-300">{game.name} answer</span>
                </a>
              </li>
            {/each}
          </ul>
        </div>
      </details>
    </div>
  </div>
</div>

<style>
  details summary::-webkit-details-marker {
    display: none;
  }
  .mobile-nav .nav-icon-close {
    display: none;
  }
  .mobile-nav[open] .nav-icon-open {
    display: none;
  }
  .mobile-nav[open] .nav-icon-close {
    display: block;
  }
</style>
