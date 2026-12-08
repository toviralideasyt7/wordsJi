<script lang="ts">
  import { page } from '$app/stores';
  import { tileGradient } from '$lib/tile';

  const navLinks = [
    { name: 'Home', href: '/', count: '', icon: 'home' },
    { name: "Today's Answers", href: '/today', count: '27', icon: 'calendar' },
    { name: 'Solvers', href: '/solver', count: '50', icon: 'wrench' },
    { name: 'Archives', href: '/archive', count: '20', icon: 'archive' },
    { name: 'Guides', href: '/guides', count: '20', icon: 'book' },
    { name: 'About', href: '/about', count: '', icon: 'info' },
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
    if (pathname === href || (href !== '/' && pathname.startsWith(href))) return true;
    if (href === '/today') return pathname.includes('-answer-today');
    if (href === '/solver') return pathname.endsWith('-solver');
    if (href === '/archive') return pathname.endsWith('-archive');
    return false;
  }
</script>

<!-- Desktop sidebar: fixed 256px rail (backbencher geometry), content is offset by the layout. -->
<aside class="fixed inset-y-0 left-0 z-40 hidden w-[256px] flex-col overflow-y-auto border-r border-[#e5e5e5] bg-[#f4f4f4] lg:flex">
  <div class="px-4 pb-3 pt-5">
    <a href="/" class="flex items-center gap-2" aria-label="WordAuditor home">
      <img src="/wordauditor-tile.webp" alt="" width="28" height="28" class="size-7 shrink-0 rounded-[6px]" />
      <span class="font-display text-[25px] font-semibold leading-none tracking-tight text-[#1a1a1a]">WordAuditor<span class="text-[#0038ff]">.</span></span>
    </a>
  </div>

  <div class="px-3 pb-2">
    <form action="/" method="get">
      <div class="flex h-10 w-full items-center gap-2.5 rounded-[10px] border border-[#d4d4d4] bg-white px-3 text-[13.5px] text-[#767676] shadow-[inset_0_-2px_0_rgba(26,26,26,0.1)] transition-colors focus-within:border-[#a8a8a8]">
        <svg class="size-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
        <input id="sidebar-search" type="search" name="q" placeholder="Search games" aria-label="Search games and solvers" class="w-full min-w-0 flex-1 bg-transparent text-[#1a1a1a] outline-none placeholder:text-[#a8a8a8]" />
        <span class="flex shrink-0 gap-0.5">
          <kbd class="inline-grid h-5 min-w-5 place-items-center rounded-md border border-[#d4d4d4] bg-[#1a1a1a0d] px-1 font-mono text-[10.5px] text-[#474747]">Ctrl</kbd>
          <kbd class="inline-grid h-5 min-w-5 place-items-center rounded-md border border-[#d4d4d4] bg-[#1a1a1a0d] px-1 font-mono text-[10.5px] text-[#474747]">K</kbd>
        </span>
      </div>
    </form>
  </div>

  <nav aria-label="Primary" class="flex-1 px-3 pb-4">
    <ul class="flex flex-col gap-0.5">
      {#each navLinks as link}
        {@const active = isActive($page.url.pathname, link.href)}
        <li>
          <a
            href={link.href}
            class="group flex h-10 items-center gap-2.5 rounded-[9px] px-2 text-sm font-medium transition {active
              ? 'bg-[#1a1a1a] text-white'
              : 'text-[#474747] hover:bg-[#1a1a1a0d] hover:text-[#1a1a1a]'}"
          >
            <span class="grid size-6 shrink-0 place-items-center">
              {#if link.icon === 'home'}
                <svg class="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10" /></svg>
              {:else if link.icon === 'calendar'}
                <svg class="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M8 2v4M16 2v4M3 9h18M5 4h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V6a2 2 0 012-2z" /></svg>
              {:else if link.icon === 'wrench'}
                <svg class="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M14.7 6.3a4.5 4.5 0 00-6 6L3 18l3 3 5.7-5.7a4.5 4.5 0 006-6L14 13l-3-3 3.7-3.7z" /></svg>
              {:else if link.icon === 'archive'}
                <svg class="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M3 3h18v5H3zM5 8v13h14V8M10 12h4" /></svg>
              {:else if link.icon === 'book'}
                <svg class="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6c-1.5-1.5-4-2-7-2v16c3 0 5.5.5 7 2 1.5-1.5 4-2 7-2V4c-3 0-5.5.5-7 2zM12 6v16" /></svg>
              {:else}
                <svg class="size-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8h.01M12 12v4M12 22a10 10 0 110-20 10 10 0 010 20z" /></svg>
              {/if}
            </span>
            <span class="flex-1 truncate">{link.name}</span>
            {#if link.count}
              <span class="font-mono text-[10.5px] tabular-nums {active ? 'text-[#f6f6f7]/60' : 'text-[#a8a8a8]'}">{link.count}</span>
            {/if}
          </a>
        </li>
      {/each}
    </ul>

    <p class="mb-1.5 mt-5 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#a8a8a8]">Popular today</p>
    <ul class="flex flex-col gap-0.5">
      {#each games as game}
        <li>
          <a href={game.href} class="group flex h-10 items-center gap-2.5 rounded-[9px] px-2 text-sm font-medium text-[#474747] transition hover:bg-[#1a1a1a0d] hover:text-[#1a1a1a]">
            <span class="flex size-6 shrink-0 items-center justify-center rounded-md {tileGradient(game.color)} text-[10px] font-bold text-white">{game.letter}</span>
            <span class="flex-1 truncate">{game.name} answer</span>
          </a>
        </li>
      {/each}
    </ul>
  </nav>

  <div class="flex items-center gap-1 border-t border-[#e5e5e5] p-3">
    <nav class="flex gap-1" aria-label="WordAuditor social links">
      <a href="https://www.facebook.com/wordsolverx/" target="_blank" rel="noopener noreferrer" class="grid size-9 place-items-center rounded-xl text-[#767676] transition hover:bg-[#1a1a1a0d] hover:text-[#1a1a1a]" aria-label="Facebook">
        <svg class="size-4" fill="currentColor" viewBox="0 0 24 24"><path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/></svg>
      </a>
      <a href="https://www.pinterest.com/wordsolverx/" target="_blank" rel="noopener noreferrer" class="grid size-9 place-items-center rounded-xl text-[#767676] transition hover:bg-[#1a1a1a0d] hover:text-[#1a1a1a]" aria-label="Pinterest">
        <svg class="size-4" fill="currentColor" viewBox="0 0 24 24"><path d="M12.017 0C5.396 0 .029 5.367.029 11.987c0 5.079 3.158 9.417 7.618 11.162-.105-.949-.199-2.403.041-3.439.219-.937 1.406-5.957 1.406-5.957s-.359-.72-.359-1.781c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 0 1 .083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.631-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12.017 24c6.624 0 11.99-5.367 11.99-11.988C24.007 5.367 18.641 0 12.017 0z"/></svg>
      </a>
      <a href="https://t.me/wordsolverx" target="_blank" rel="noopener noreferrer" class="grid size-9 place-items-center rounded-xl text-[#767676] transition hover:bg-[#1a1a1a0d] hover:text-[#1a1a1a]" aria-label="Telegram">
        <svg class="size-4" fill="currentColor" viewBox="0 0 24 24"><path d="M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.479.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z"/></svg>
      </a>
    </nav>
    <p class="ml-auto font-mono text-[10px] uppercase tracking-[0.14em] text-[#a8a8a8]">Verified daily</p>
  </div>
</aside>

<!-- Mobile header: sticky bar, same geometry as the reference (h-14, bg/75, blur). -->
<div class="sticky top-0 z-50 flex h-14 items-center justify-between border-b border-[#e5e5e5] bg-[#f4f4f4]/75 px-4 backdrop-blur-xl lg:hidden">
  <a href="/" class="flex items-center gap-2" aria-label="WordAuditor home">
    <img src="/wordauditor-tile.webp" alt="" width="28" height="28" class="size-7 rounded-[6px]" />
    <span class="font-display text-[25px] font-semibold leading-none tracking-tight text-[#1a1a1a]">WordAuditor<span class="text-[#0038ff]">.</span></span>
  </a>

  <div class="relative">
    <details class="mobile-nav">
      <summary class="cursor-pointer list-none rounded-lg p-2 text-[#474747] transition-colors hover:bg-[#1a1a1a0d] hover:text-[#1a1a1a]">
        <span class="sr-only">Toggle menu</span>
        <svg class="nav-icon-open h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" />
        </svg>
        <svg class="nav-icon-close h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" aria-hidden="true">
          <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
        </svg>
      </summary>
      <div class="absolute right-0 top-full mt-2 max-h-[calc(100vh-80px)] w-72 overflow-y-auto rounded-2xl border border-[#e5e5e5] bg-white p-2 shadow-[0_12px_32px_-16px_rgba(26,26,26,0.18)]">
        <nav aria-label="Mobile">
          <ul class="flex flex-col gap-0.5">
            {#each navLinks as link}
              {@const active = isActive($page.url.pathname, link.href)}
              <li>
                <a
                  href={link.href}
                  class="flex h-10 items-center gap-2.5 rounded-[9px] px-2 text-sm font-medium transition {active
                    ? 'bg-[#1a1a1a] text-white'
                    : 'text-[#474747] hover:bg-[#1a1a1a0d] hover:text-[#1a1a1a]'}"
                >
                  <span class="flex-1 truncate">{link.name}</span>
                  {#if link.count}
                    <span class="font-mono text-[10.5px] tabular-nums {active ? 'text-[#f6f6f7]/60' : 'text-[#a8a8a8]'}">{link.count}</span>
                  {/if}
                </a>
              </li>
            {/each}
          </ul>
        </nav>
        <p class="mb-1.5 mt-5 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#a8a8a8]">Popular today</p>
        <ul class="flex flex-col gap-0.5 pb-1">
          {#each games as game}
            <li>
              <a href={game.href} class="flex h-10 items-center gap-2.5 rounded-[9px] px-2 text-sm font-medium text-[#474747] transition hover:bg-[#1a1a1a0d] hover:text-[#1a1a1a]">
                <span class="flex size-6 shrink-0 items-center justify-center rounded-md {tileGradient(game.color)} text-[10px] font-bold text-white">{game.letter}</span>
                <span class="flex-1 truncate">{game.name} answer</span>
              </a>
            </li>
          {/each}
        </ul>
      </div>
    </details>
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
