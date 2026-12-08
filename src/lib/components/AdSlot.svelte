<script lang="ts">
  import { AD_SLOTS, type AdSlotName } from '$lib/ads';

  let { name }: { name: AdSlotName } = $props();

  const slotId = $derived(AD_SLOTS[name]);
</script>

{#if slotId}
  <section aria-label="Advertisement" class="mx-auto w-full max-w-[1200px] px-4 sm:px-8">
    <div class="overflow-hidden rounded-xl border border-[#e5e5e5] bg-white px-4 py-3">
      <p class="mb-2 text-center font-mono text-[10px] uppercase tracking-[0.16em] text-[#a8a8a8]">Advertisement</p>
      <ins
        class="adsbygoogle"
        style="display:block"
        data-ad-client="ca-pub-8421191784631095"
        data-ad-slot={slotId}
        data-ad-format="auto"
        data-full-width-responsive="true"
      ></ins>
      {@html '<script>(adsbygoogle = window.adsbygoogle || []).push({});</script>'}
    </div>
  </section>
{/if}
