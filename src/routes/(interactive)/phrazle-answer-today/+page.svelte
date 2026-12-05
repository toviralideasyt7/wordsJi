<script lang="ts">
  import AnswerPageMeta from '$lib/components/AnswerPageMeta.svelte';
  import Breadcrumbs from '$lib/components/Breadcrumbs.svelte';
  import InternalLinkSection from '$lib/components/InternalLinkSection.svelte';
  import KeepExploring from '$lib/components/KeepExploring.svelte';
  import AnswerArticle from '$lib/components/AnswerArticle.svelte';
  import { ARTICLE_CONTENT } from '$lib/content/registry';
  import AuthorCard from '$lib/components/AuthorCard.svelte';
  import FAQSection from '$lib/components/FAQSection.svelte';
  import UpdatedStamp from '$lib/components/UpdatedStamp.svelte';
  import VideoSection from '$lib/components/VideoSection.svelte';
  import AIHintCards from '$lib/components/AIHintCards.svelte';
  import FactBlock from '$lib/components/FactBlock.svelte';
  import PaaHints from '$lib/components/PaaHints.svelte';
  import type { AIHints } from '$lib/ai-hints';
  import { getMainDailyDateKey } from '$lib/main-daily-date';
  import { PAGE_LEVEL_DUPLICATE_SCHEMA_TYPES, stripStructuredDataTypes } from '$lib/seo';
  import {
    SATWIK_SAMANTA_AUTHOR_DESCRIPTION,
    SATWIK_SAMANTA_AUTHOR_IMAGE,
    SATWIK_SAMANTA_AUTHOR_NAME
  } from '$lib/authors';

  interface PhrazleAnswer {
    phrase: string;
    index: number;
  }

  interface PhrazleDayAnswers {
    date: string;
    morning: PhrazleAnswer;
    afternoon: PhrazleAnswer;
  }

  let {
    data
  }: {
    data: {
      video: { videoId: string | null; uploadDate: string | null };
      totalPhrases: number;
      todayAnswers: PhrazleDayAnswers;
      todayLabel: string;
      pageTitle: string;
      metaTitle: string;
      pageDescription: string;
      pageKeywords: string;
      faqs: { question: string; answer: string }[];
      updatedStamp: string;
      aiHints: AIHints;
      aiHintsAfternoon: AIHints;
      morningVowelCount: number;
      morningHasDouble: boolean;
      morningStartLetter: string;
      morningEndLetter: string;
      afternoonVowelCount: number;
      afternoonHasDouble: boolean;
      afternoonStartLetter: string;
      afternoonEndLetter: string;
      schemas: string;
    };
  } = $props();

  const todayKey = getMainDailyDateKey();
  const publishedDate = $derived(`${data.todayAnswers.date}T00:00:00Z`);
</script>

<svelte:head>
  <title>{data.metaTitle}</title>
  <meta name="description" content={data.pageDescription} />
  <meta name="keywords" content={data.pageKeywords} />
  <meta property="og:title" content={data.metaTitle} />
  <meta property="og:description" content={data.pageDescription} />
  <meta property="og:type" content="article" />
  <meta property="og:url" content="https://wordauditor.com/phrazle-answer-today" />
  <meta property="og:site_name" content="WordAuditor" />
  <meta property="og:image" content="https://wordauditor.com/images/phrazle-answer-today.webp" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content={data.metaTitle} />
  <meta name="twitter:description" content={data.pageDescription} />
  <link rel="canonical" href="https://wordauditor.com/phrazle-answer-today" />
  {@html `<script type="application/ld+json">${stripStructuredDataTypes(data.schemas, PAGE_LEVEL_DUPLICATE_SCHEMA_TYPES) ?? data.schemas}</script>`}
</svelte:head>

<AnswerPageMeta publishedDate={publishedDate} />
<noscript>
  <p>
    The Phrazle answers for today are:
    <strong>Morning: {data.todayAnswers.morning.phrase.toUpperCase()}</strong>
    and
    <strong>Afternoon: {data.todayAnswers.afternoon.phrase.toUpperCase()}</strong>.
  </p>
</noscript>

<div class="min-h-screen bg-slate-50">
  <section class="max-w-5xl mx-auto px-4 py-8">
    <Breadcrumbs />

    <div class="text-center mb-8">
      <div class="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-teal-100 text-teal-700 text-sm font-medium mb-4">
        <span>{data.totalPhrases.toLocaleString('en-US')} Phrase Library</span>
      </div>
      <h1 class="text-3xl md:text-4xl font-bold text-slate-900 mb-3">
        Phrazle Answer Today ({data.todayLabel})
      </h1>
      <p class="text-slate-600 max-w-xl mx-auto">
        Two phrases every day — morning and afternoon. Need an older one? Check the archive.
      </p>
    </div>

    <div class="mb-6">
      <UpdatedStamp stamp={data.updatedStamp} />
    </div>

    <div class="mt-8">
      <VideoSection
        videoId={data.video.videoId}
        gameName="Phrazle"
        dateStr={data.todayLabel}
        uploadDate={data.video.uploadDate}
      />
    </div>

    <p class="text-xs font-bold uppercase tracking-wider text-amber-600 mb-2">Morning phrase hints</p>
    <div class="mb-8">
      <AIHintCards gameName="Phrazle" answer={data.todayAnswers.morning.phrase} hints={data.aiHints} showAnswerReveal={false} />
    </div>

    <p class="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-2">Afternoon phrase hints</p>
    <div class="mb-8">
      <AIHintCards gameName="Phrazle" answer={data.todayAnswers.afternoon.phrase} hints={data.aiHintsAfternoon} showAnswerReveal={false} />
    </div>

    <div class="grid md:grid-cols-2 gap-6 mb-8">
      <div class="bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
        <div class="h-2 bg-gradient-to-r from-amber-400 to-orange-400"></div>
        <div class="p-6 text-center">
          <div class="text-xs uppercase tracking-wide text-amber-600 mb-2">Morning Puzzle</div>
          <div class="text-sm text-slate-500 mb-3">{data.todayAnswers.date}</div>
          <details class="phrazle-answer-details">
            <summary class="cursor-pointer list-none rounded-lg bg-amber-500 px-3 py-2 text-sm text-white hover:bg-amber-600">
              <span class="label-closed">Reveal Answer</span>
              <span class="label-open">Hide Answer</span>
            </summary>
            <div class="phrazle-answer-content mt-4">
              <div class="font-mono text-3xl font-bold text-amber-600 uppercase mb-2">
                {data.todayAnswers.morning.phrase}
              </div>
              <div class="text-xs text-slate-500 mb-4">Phrase #{data.todayAnswers.morning.index}</div>
              <button
                type="button"
                data-copy-value={data.todayAnswers.morning.phrase.toUpperCase()}
                data-copy-default="Copy"
                data-copy-success="Copied"
                class="px-3 py-2 rounded-lg border border-amber-200 text-sm"
              >
                Copy
              </button>
            </div>
          </details>
        </div>
      </div>

      <div class="bg-white border border-slate-200 rounded-2xl shadow-lg overflow-hidden">
        <div class="h-2 bg-gradient-to-r from-indigo-500 to-purple-500"></div>
        <div class="p-6 text-center">
          <div class="text-xs uppercase tracking-wide text-indigo-600 mb-2">Afternoon Puzzle</div>
          <div class="text-sm text-slate-500 mb-3">{data.todayAnswers.date}</div>
          <details class="phrazle-answer-details">
            <summary class="cursor-pointer list-none rounded-lg bg-indigo-500 px-3 py-2 text-sm text-white hover:bg-indigo-600">
              <span class="label-closed">Reveal Answer</span>
              <span class="label-open">Hide Answer</span>
            </summary>
            <div class="phrazle-answer-content mt-4">
              <div class="font-mono text-3xl font-bold text-indigo-600 uppercase mb-2">
                {data.todayAnswers.afternoon.phrase}
              </div>
              <div class="text-xs text-slate-500 mb-4">Phrase #{data.todayAnswers.afternoon.index}</div>
              <button
                type="button"
                data-copy-value={data.todayAnswers.afternoon.phrase.toUpperCase()}
                data-copy-default="Copy"
                data-copy-success="Copied"
                class="px-3 py-2 rounded-lg border border-indigo-200 text-sm"
              >
                Copy
              </button>
            </div>
          </details>
        </div>
      </div>
    </div>

    <p class="text-xs font-bold uppercase tracking-wider text-amber-600 mb-2">Morning phrase facts</p>
    <div class="mb-8">
      <FactBlock
        gameName="Phrazle"
        puzzleNumber={String(data.todayAnswers.morning.index ?? '')}
        dateLong={data.todayLabel}
        firstLetter={data.morningStartLetter ?? ''}
        lastLetter={data.morningEndLetter ?? ''}
        vowelCount={data.morningVowelCount ?? 0}
        repeatText={data.morningHasDouble ? 'Yes' : 'No'}
      />
    </div>

    <div class="mb-8">
      <PaaHints gameName="Phrazle" hints={data.aiHints} />
    </div>

    <p class="text-xs font-bold uppercase tracking-wider text-indigo-600 mb-2">Afternoon phrase facts</p>
    <div class="mb-8">
      <FactBlock
        gameName="Phrazle"
        puzzleNumber={String(data.todayAnswers.afternoon.index ?? '')}
        dateLong={data.todayLabel}
        firstLetter={data.afternoonStartLetter ?? ''}
        lastLetter={data.afternoonEndLetter ?? ''}
        vowelCount={data.afternoonVowelCount ?? 0}
        repeatText={data.afternoonHasDouble ? 'Yes' : 'No'}
      />
    </div>

    <div class="mb-8">
      <PaaHints gameName="Phrazle" hints={data.aiHintsAfternoon} />
    </div>

    <div class="bg-white border border-slate-200 rounded-2xl p-6 mb-8">
      <h2 class="text-xl font-bold text-slate-900">Need an older Phrazle answer?</h2>
      <p class="mt-3 text-slate-600">
        Past morning and afternoon phrase pairs now live on the dedicated archive page instead of this today page.
      </p>
      <div class="mt-5 flex flex-wrap gap-3">
        <a
          href="/phrazle-archive"
          class="inline-flex items-center rounded-xl bg-teal-600 px-4 py-3 text-sm font-semibold text-white hover:bg-teal-700"
        >
          Open Phrazle Archive
        </a>
      </div>
    </div>

    <KeepExploring slug="phrazle" puzzleDate={data.todayAnswers?.date} />

    <div class="mt-12">
      <div class="mt-12">
  <AnswerArticle content={ARTICLE_CONTENT['phrazle-answer-today']} vars={{ date: data.todayAnswers?.date ?? '' }}
    verified={publishedDate}
  />
</div>

<AuthorCard
        name={SATWIK_SAMANTA_AUTHOR_NAME}
        image={SATWIK_SAMANTA_AUTHOR_IMAGE}
        description={SATWIK_SAMANTA_AUTHOR_DESCRIPTION}
      />

      <InternalLinkSection currentGame="Phrazle" />
    </div>

    <article class="mx-auto max-w-5xl px-4 pb-12 space-y-8">
      <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm">
        <h2 class="text-3xl font-black tracking-tight text-slate-900">What is Phrazle?</h2>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          Phrazle is a daily word puzzle that takes the Wordle formula and scales it up from single words to complete phrases. Instead of guessing a five-letter word, you guess a multi-word phrase — typically a common saying, idiomatic expression, or well-known phrase.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          The game uses the same color feedback system (teal for correct, yellow for present, dark for absent), but applies it to an entire phrase instead of a single word. The result is a puzzle that feels familiar but plays very differently.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          The game launched in early 2022 and runs two puzzles per day: a morning puzzle and an afternoon puzzle. That double-daily format gives players twice the daily engagement of most Wordle-style games. Each phrase is drawn from a curated library of approximately {data.totalPhrases.toLocaleString('en-US')} entries, which includes idioms, famous quotes, movie titles, song lyrics, and common expressions.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          Today&apos;s morning phrase is Phrase #{data.todayAnswers.morning.index} and the afternoon phrase is Phrase #{data.todayAnswers.afternoon.index}.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          The challenge in Phrazle is fundamentally different from single-word games. You are not just matching letters — you are predicting which words appear in the phrase, which word goes where, and where the spaces fall. A wrong-space guess can throw off your entire deduction because the letter tiles shift to wrong positions.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          That added complexity makes Phrazle one of the harder daily word games, and it rewards players who think in terms of common English phrases rather than individual words.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          Phrazle has built a dedicated following among word-game enthusiasts who find Wordle too easy or too short. One Wordle takes about two minutes. Two Phrazle puzzles can take 10 to 20 minutes depending on difficulty. That longer engagement window makes Phrazle feel more substantial — less like a quick distraction and more like a genuine brain workout.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          The community around Phrazle is smaller than Wordle&apos;s but notably passionate, with players sharing strategies for handling the space problem and debating whether certain phrases should count as valid answers.
        </p>
      </section>

      <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm">
        <h2 class="text-3xl font-black tracking-tight text-slate-900">How Phrazle Works</h2>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          Each Phrazle puzzle presents a grid with blank tiles representing each character of the hidden phrase, including spaces between words. You type your guess and submit it. The game then colors each character: teal for correct position, yellow for present but misplaced, and dark for absent entirely.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          The twist is that spaces count as characters too — if you guess the wrong number of words, the entire grid shifts and the feedback becomes much harder to interpret.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          The morning puzzle releases early in the day and the afternoon puzzle follows several hours later. Both are tracked independently with their own sequential phrase numbers. There is no shared streak between the two — solving the morning puzzle does not affect your afternoon performance, and vice versa.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          That separation means you can treat each puzzle as a standalone challenge without worrying about carry-over consequences.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          This page displays both today&apos;s phrases directly — the morning answer is shown in the amber card and the afternoon answer in the indigo card above. Each phrase is shown with a reveal/hide toggle and a copy button for sharing.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          If you want to browse older phrases, the Phrazle archive page has the complete phrase history searchable by date and phrase number.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          The phrase library of {data.totalPhrases.toLocaleString('en-US')} entries is the backbone of Phrazle. It includes a wide range of phrase types: common idioms (BREAK A LEG, PIECE OF CAKE), famous quotes (TO BE OR NOT), song lyrics (YESTERDAY ONCE MORE), movie titles, TV catchphrases, and everyday expressions (GOOD MORNING, NICE TO MEET).
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          That variety keeps the game fresh — you never know whether today&apos;s puzzle will be a proverb, a pop culture reference, or a mundane conversational phrase.
        </p>
      </section>

      <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm">
        <h2 class="text-3xl font-black tracking-tight text-slate-900">Today&apos;s Phrazle Answers</h2>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          The Phrazle answers for today, {data.todayAnswers.date}, are shown in the cards above.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          The morning puzzle answer is <strong class="text-slate-900">{data.todayAnswers.morning.phrase.toUpperCase()}</strong> (Phrase #{data.todayAnswers.morning.index}) and the afternoon puzzle answer is <strong class="text-slate-900">{data.todayAnswers.afternoon.phrase.toUpperCase()}</strong> (Phrase #{data.todayAnswers.afternoon.index}).
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          If you have not tried today&apos;s puzzles yet, we recommend playing them first before scrolling to the answers. Phrazle is at its most satisfying when you solve it through deduction — the moment when the tiles all turn teal is genuinely thrilling.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          But if you are stuck on your last attempt or just want to verify what you already guessed, the answers are right here.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          For older Phrazle answers, use the archive link on this page. The Phrazle archive contains every morning and afternoon pair since the game launched, searchable by date. It is a useful tool for studying common phrase patterns and understanding what types of phrases the game favors.
        </p>
        <p class="mt-4 text-lg leading-8 text-slate-600">
          After a week of browsing the archive, you will notice recurring structures and word choices that make future puzzles easier.
        </p>
      </section>

      <section class="rounded-2xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm">
        <h2 class="text-3xl font-black tracking-tight text-slate-900">Strategy Tips for Phrazle</h2>
        <div class="mt-6 space-y-6">
          <div class="rounded-2xl bg-slate-50 p-6">
            <h3 class="text-xl font-bold text-slate-900">Guess the word count first</h3>
            <p class="mt-2 text-base leading-7 text-slate-600">
          Before worrying about specific letters, figure out how many words the phrase contains. Look at the total grid length and the space positions if any are revealed. Getting the word count right is the single most important first step because everything else builds on it.
        </p>
        <p class="mt-2 text-base leading-7 text-slate-600">
          A two-word phrase and a four-word phrase with the same total length will produce completely different feedback for the same guess.
        </p>
          </div>
          <div class="rounded-2xl bg-slate-50 p-6">
            <h3 class="text-xl font-bold text-slate-900">Think in common phrase structures</h3>
            <p class="mt-2 text-base leading-7 text-slate-600">
          Most Phrazle answers follow predictable English patterns: article + noun + preposition + noun (THE CAT ON THE MAT), adjective + noun (DEEP BLUE SEA), or verb + object (BREAK A LEG). If you identify the structural pattern early, you can fill in likely words for each position.
        </p>
        <p class="mt-2 text-base leading-7 text-slate-600">
          Structural guessing is more efficient than letter-by-letter guessing when you are dealing with multi-word phrases.
        </p>
          </div>
          <div class="rounded-2xl bg-slate-50 p-6">
            <h3 class="text-xl font-bold text-slate-900">Use short filler words strategically</h3>
            <p class="mt-2 text-base leading-7 text-slate-600">
          Words like A, AN, THE, IN, ON, AT, OF, and TO appear frequently in English phrases. If you have a two-letter gap, one of these is a strong candidate. Including them in early guesses gives you letter information that transfers across multiple positions in the phrase.
        </p>
        <p class="mt-2 text-base leading-7 text-slate-600">
          THE alone accounts for a huge percentage of phrase starts.
        </p>
          </div>
          <div class="rounded-2xl bg-slate-50 p-6">
            <h3 class="text-xl font-bold text-slate-900">Beware the space shift trap</h3>
            <p class="mt-2 text-base leading-7 text-slate-600">
          If you guess a three-word phrase and the answer is actually four words, every letter after your guessed space will be in the wrong position. The feedback becomes misleading because correct letters appear misplaced when the real issue is your word count.
        </p>
        <p class="mt-2 text-base leading-7 text-slate-600">
          Confirm the word count before drawing conclusions from the feedback. This is the number one mistake new Phrazle players make.
        </p>
          </div>
          <div class="rounded-2xl bg-slate-50 p-6">
            <h3 class="text-xl font-bold text-slate-900">Learn common Phrazle answers</h3>
            <p class="mt-2 text-base leading-7 text-slate-600">
          The phrase library has {data.totalPhrases.toLocaleString('en-US')} entries, but certain phrases appear more often than random selection would predict. Common idioms, movie titles, and well-known expressions make up the bulk of the answer pool.
        </p>
        <p class="mt-2 text-base leading-7 text-slate-600">
          Browsing the archive for a week will give you a strong sense of what the game considers fair game. Pay special attention to three-word phrases — they show up disproportionately often.
        </p>
          </div>
          <div class="rounded-2xl bg-slate-50 p-6">
            <h3 class="text-xl font-bold text-slate-900">Use process of elimination on uncommon letters</h3>
            <p class="mt-2 text-base leading-7 text-slate-600">
          Letters like Q, X, Z, J, and V appear far less often in common phrases than in random word games. If your first few guesses eliminate most common letters and you are left with unusual ones, the phrase is probably a proper noun or a less common expression.
        </p>
        <p class="mt-2 text-base leading-7 text-slate-600">
          Phrazle does include some proper nouns (movie titles, band names), so do not rule them out.
        </p>
          </div>
        </div>
      </section>

    </article>
  </section>

  <FAQSection faqs={data.faqs} />
</div>

<style>
  .phrazle-answer-details summary::-webkit-details-marker {
    display: none;
  }

  .phrazle-answer-details .label-open {
    display: none;
  }

  .phrazle-answer-content {
    filter: blur(10px);
    user-select: none;
    transition: filter 0.3s ease;
  }

  .phrazle-answer-details[open] .label-closed {
    display: none;
  }

  .phrazle-answer-details[open] .label-open {
    display: inline;
  }

  .phrazle-answer-details[open] .phrazle-answer-content {
    filter: none;
    user-select: auto;
  }
</style>
