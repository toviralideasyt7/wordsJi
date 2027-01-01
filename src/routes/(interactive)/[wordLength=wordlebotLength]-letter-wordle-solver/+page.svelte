<script lang="ts">
  import AuthorCard from '$lib/components/AuthorCard.svelte';
  import { SATWIK_SAMANTA_AUTHOR_NAME, SATWIK_SAMANTA_AUTHOR_IMAGE, SATWIK_SAMANTA_AUTHOR_DESCRIPTION } from '$lib/authors';
	import WordlebotPage from '$lib/components/wordlebot/WordlebotPage.svelte';

	let {
		data
	}: {
		data: {
			config: import('$lib/wordlebot-wasm/types').WordlebotPageConfig;
			article?: import('$lib/content/registry').StaticArticleContent;
		};
	} = $props();
</script>

<WordlebotPage config={data.config} article={data.article} />
