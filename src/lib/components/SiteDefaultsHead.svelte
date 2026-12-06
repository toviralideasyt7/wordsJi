<script lang="ts">
  import { page } from '$app/state';
  import { generateOrganizationSchema, generateArticleSchema } from '$lib/seo';
  import { SATWIK_SAMANTA_AUTHOR_SAME_AS, SATWIK_SAMANTA_AUTHOR_URL } from '$lib/authors';

  const organizationSchema = generateOrganizationSchema();
  const currentUrl = $derived(`https://wordauditor.com${page.url.pathname}`);
  const currentTitle = $derived(page.data?.meta?.title ?? page.data?.title ?? '');
  const pathname = $derived(page.url.pathname);

  const isArticleRoute = $derived(
    pathname.endsWith('-answer-today') ||
      pathname.endsWith('-answer-today-updated') ||
      pathname.endsWith('-archive') ||
      pathname === '/today' ||
      pathname === '/archive' ||
      pathname === '/canuckle-archive' ||
      pathname.startsWith('/guides/')
  );

  const articleSchema = $derived(
    isArticleRoute && currentTitle
      ? generateArticleSchema({
          headline: currentTitle,
          description:
            (page.data?.meta?.description as string | undefined) ??
            'Daily puzzle answers, solver tools, archives, and strategy guides for Wordle and other popular puzzle games.',
          url: currentUrl,
          image: 'https://wordauditor.com/wordauditor-logo.webp',
          datePublished: (page.data?.publishedDate as string | undefined) ?? new Date().toISOString().split('T')[0],
          // Daily answer pages rebuild every puzzle day but set only publishedDate,
          // so falling straight through to the build date would report an edit that
          // did not happen. Prefer the puzzle date; guides still supply modifiedDate.
          dateModified:
            (page.data?.modifiedDate as string | undefined) ??
            (page.data?.publishedDate as string | undefined) ??
            new Date().toISOString().split('T')[0],
          authorName: 'Satwik Samanta',
          authorImage: 'https://wordauditor.com/satwik-samanta.webp',
          authorJobTitle: 'Founder, Builder and Editor',
          authorKnowsAbout: ['Wordle', 'Word Puzzles', 'Daily Puzzle Answers', 'Puzzle Solver Tools', 'Information Theory'],
          authorSameAs: SATWIK_SAMANTA_AUTHOR_SAME_AS,
          authorUrl: SATWIK_SAMANTA_AUTHOR_URL,
          // Optional enrichment: only routes that supply these emit them, so
          // every other page's Article JSON-LD is unchanged.
          wordCount: page.data?.wordCount as number | undefined,
          articleSection: page.data?.articleSection as string | undefined,
          keywords: page.data?.keywords as string[] | undefined
        })
      : null
  );
</script>

<svelte:head>
  <link rel="icon" href="/favicon.ico" sizes="any" />
  <link rel="icon" type="image/webp" href="/wordauditor-icon.webp" />
  <meta name="theme-color" content="#10b981" />
  <meta property="og:site_name" content="WordAuditor" />
  <meta property="og:locale" content="en_US" />
  <meta property="og:image" content="https://wordauditor.com/wordauditor-logo.webp" />
  <meta property="og:image:width" content="1069" />
  <meta property="og:image:height" content="310" />
  <meta property="og:image:alt" content="WordAuditor - Daily Puzzle Answers and Solver Tools" />
  <meta name="twitter:site" content="@WordAuditor" />
  <meta name="twitter:image" content="https://wordauditor.com/wordauditor-logo.webp" />
  <link rel="apple-touch-icon" href="/wordauditor-icon.webp" />
  <link rel="alternate" hreflang="en" href={currentUrl} />
  <link rel="alternate" hreflang="x-default" href={currentUrl} />
  <meta name="author" content="Satwik Samanta" />
  {@html `<script type="application/ld+json">${JSON.stringify(organizationSchema)}</script>`}
  {#if articleSchema}
    {@html `<script type="application/ld+json">${JSON.stringify(articleSchema)}</script>`}
  {/if}
</svelte:head>
