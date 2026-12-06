<script lang="ts">
	import type { MarkdownSummary } from '#lib/markdown/schema.js';
	import ArtifactSheet from '#lib/components/common/ArtifactSheet.svelte';

	let { doc }: { doc: MarkdownSummary } = $props();
</script>

<ArtifactSheet artifact={doc}>
	<div
		class="pointer-events-none prose prose-sm max-w-none [mask-image:linear-gradient(to_bottom,black_70%,transparent)] px-5 py-4 prose-squim select-none"
		aria-hidden="true"
		inert
	>
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- rendered on the server with raw HTML escaped -->
		{@html doc.preview}
	</div>
	<p class="sr-only">Markdown document</p>
</ArtifactSheet>
