<script lang="ts">
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import FAQSection from '$lib/components/FAQSection.svelte';
  import { generateWebPageSchema } from '$lib/seo';
  import { GUIDES } from '$lib/content/guides';
  import { countArticleWords, estimateReadingMinutes } from '$lib/content/article-metrics';

  const formatGuideDate = (iso: string) =>
    new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });

  const guideReadingMinutes = (slug: string) => {
    const guide = GUIDES.find((g) => g.slug === slug);
    return guide ? estimateReadingMinutes(countArticleWords(guide.body)) : 5;
  };

  // Full strategy articles, grouped for display on the hub.
  const guideGroups = (() => {
    const order = ['Wordle Core', 'Word Lists', 'Multi-Board', 'Non-Word Games', 'Getting Better'];
    const map = new Map<string, typeof GUIDES>();
    for (const g of GUIDES) {
      if (!map.has(g.group)) map.set(g.group, [] as unknown as typeof GUIDES);
      (map.get(g.group) as unknown as typeof GUIDES[number][]).push(g);
    }
    return order
      .filter((k) => map.has(k))
      .map((k) => ({ title: k, items: map.get(k) as unknown as typeof GUIDES }));
  })();

  const faqs = [
    {
      question: 'What\'s the best Wordle starting word?',
      answer: 'Words like "CRANE", "SLATE", "CRATE", and "TRACE" are popular because they contain common letters in good positions. The ideal starting word has a mix of vowels and common consonants. Our Wordle Solver can show you the mathematically best options based on letter frequency.'
    },
    {
      question: 'How is Quordle different from Wordle?',
      answer: 'Quordle gives you nine guesses to solve four Wordle puzzles at the same time. Each guess applies to all four boards. The key strategy is to use your first few guesses to gather information across all boards, then solve them one by one.'
    },
    {
      question: 'What kinds of words appear in Phoodle?',
      answer: 'Phoodle uses food-related words including ingredients (like "flour", "basil"), cooking terms (like "grill", "whisk"), dishes (like "pasta", "curry"), and kitchen items. Thinking about food categories can help narrow down possibilities.'
    },
    {
      question: 'How do I get better at Semantle?',
      answer: 'Semantle is about word meaning, not spelling. Start with common words and pay attention to the similarity score. Words with scores above 30 are getting "warm." Think about synonyms, related concepts, and word associations rather than letter patterns.'
    },
    {
      question: 'Is there a strategy for Colordle?',
      answer: 'Yes! Learn to recognize common color names and their hex codes. Colors like "Crimson", "Navy", and "Forest Green" appear often. Also, pay attention to the RGB hints — they tell you whether you\'re too red, too green, or too blue.'
    }
  ];
</script>

<svelte:head>
  <title>Guides & Strategies - Expert Tips for Word Puzzles</title>
  <meta name="description" content="Guides and strategies for Wordle, Quordle, Phoodle, Waffle, Colordle and Semantle to sharpen your daily solving." />
  <link rel="canonical" href="https://wordauditor.com/guides" />
  <meta property="og:title" content="Guides & Strategies - Expert Tips for Word Puzzles" />
  <meta property="og:description" content="Read practical puzzle guides, strategy tips, and improvement advice for Wordle, Quordle, Phoodle, Waffle, Colordle, and Semantle." />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="https://wordauditor.com/guides" />
  <meta property="og:site_name" content="WordAuditor" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="Guides & Strategies - Expert Tips for Word Puzzles" />
  <meta name="twitter:description" content="Improve your puzzle solving with practical guides and strategy breakdowns from WordAuditor." />
  <meta name="twitter:image" content="https://wordauditor.com/wordauditor-logo.webp" />
  {@html `<script type="application/ld+json">${JSON.stringify({
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'CollectionPage',
        'name': 'Puzzle Guides & Strategies',
        'description': 'Expert guides for word puzzle games',
        'url': 'https://wordauditor.com/guides'
      },
      {
        ...generateWebPageSchema(
          'Puzzle Guides & Strategies',
          'Strategy articles and learning content for daily puzzle fans.',
          'https://wordauditor.com/guides'
        )
      }
    ]
  })}</script>`}
</svelte:head>
<div class="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
  <Breadcrumbs />

  <!-- Page header -->
  <div class="mb-10">
    <p class="font-mono text-[11px] font-medium uppercase tracking-[0.16em] text-[#767676]">
      Guides · {GUIDES.length} articles
    </p>
    <h1 class="mt-3 font-display text-4xl font-semibold leading-[1.05] tracking-tight text-[#1a1a1a] sm:text-5xl">
      Puzzle Guides &amp; Strategy
    </h1>
    <p class="mt-4 max-w-2xl text-lg leading-relaxed text-[#474747]">
      Practical strategy breakdowns for the games you actually play — starting words, elimination
      logic, and the habits that turn near-misses into streaks. No filler, no generic advice.
    </p>

    <!-- Group jump links -->
    <nav class="mt-7 flex flex-wrap gap-2" aria-label="Guide groups">
      <a href="#all-guides" class="rounded-full bg-[#1a1a1a] px-4 py-2 text-[13px] font-semibold text-white">
        All guides · {GUIDES.length}
      </a>
      {#each guideGroups as group}
        <a
          href={`#group-${group.title.toLowerCase().replaceAll(' ', '-')}`}
          class="rounded-full border border-[#1a1a1a1a] bg-white px-4 py-2 text-[13px] font-semibold text-[#1a1a1a] transition-colors hover:border-[#0038ff] hover:text-[#0038ff]"
        >
          {group.title} · {group.items.length}
        </a>
      {/each}
    </nav>
  </div>

  <!-- Guide groups -->
  <div id="all-guides" class="space-y-14">
    {#each guideGroups as group}
      <section id={`group-${group.title.toLowerCase().replaceAll(' ', '-')}`} class="scroll-mt-28">
        <div class="mb-5 flex items-baseline gap-3">
          <h2 class="font-display text-2xl font-semibold tracking-tight text-[#1a1a1a] sm:text-3xl">{group.title}</h2>
          <span class="font-mono text-[11px] uppercase tracking-[0.16em] text-[#767676]">{group.items.length} guides</span>
        </div>
        <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {#each group.items as guide}
            <a
              href={`/guides/${guide.slug}`}
              class="group flex flex-col rounded-[10px] border border-[#1a1a1a1a] bg-white p-5 transition-colors hover:border-[#0038ff]"
            >
              <div class="mb-3 flex items-center justify-between gap-3">
                <span class="font-mono text-[10.5px] font-medium uppercase tracking-[0.16em] text-[#767676]">{group.title}</span>
                <span class="font-mono text-[10.5px] uppercase tracking-[0.16em] text-[#767676]">{guideReadingMinutes(guide.slug)} min</span>
              </div>
              <h3 class="font-display text-xl font-semibold leading-snug tracking-tight text-[#1a1a1a] group-hover:text-[#0038ff]">
                {guide.cardTitle}
              </h3>
              <p class="mt-2 line-clamp-3 flex-1 text-sm leading-relaxed text-[#474747]">{guide.description}</p>
              <div class="mt-4 flex items-center justify-between border-t border-[#1a1a1a1a] pt-3.5">
                <span class="text-xs text-[#767676]">{formatGuideDate(guide.publishedDate)}</span>
                <span class="inline-flex items-center gap-1.5 text-sm font-semibold text-[#0038ff]">
                  Read guide
                  <svg class="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14 5l7 7m0 0l-7 7m7-7H3" />
                  </svg>
                </span>
              </div>
            </a>
          {/each}
        </div>
      </section>
    {/each}
  </div>

  <div class="mt-16">
    <FAQSection title="Frequently Asked Questions" {faqs} />
  </div>
</div>
