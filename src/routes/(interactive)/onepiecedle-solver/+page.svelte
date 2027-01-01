<script lang="ts">
  // Article arrives from the server load (see +page.server.ts) instead of importing the registry.
  let { data } = $props();
  import AuthorCard from '$lib/components/AuthorCard.svelte';
  import StaticArticle from '$lib/components/StaticArticle.svelte';
  import { SATWIK_SAMANTA_AUTHOR_NAME, SATWIK_SAMANTA_AUTHOR_IMAGE, SATWIK_SAMANTA_AUTHOR_DESCRIPTION } from '$lib/authors';
        import GameDleSolverPage from '$lib/components/GameDleSolverPage.svelte';
</script>

<GameDleSolverPage gameKey="onepiecedle" />


<div class="mx-auto max-w-4xl px-4 pb-16">
  <StaticArticle content={data.article} />

  <AuthorCard
    name={SATWIK_SAMANTA_AUTHOR_NAME}
    image={SATWIK_SAMANTA_AUTHOR_IMAGE}
    description={SATWIK_SAMANTA_AUTHOR_DESCRIPTION}
  />
</div>