<script lang="ts">
	import { watchLatest } from '#lib/diagram.remote.js';
	import DiagramView from '#lib/components/canvas/DiagramView.svelte';

	const diagram = $derived(await watchLatest());
</script>

<DiagramView {diagram} />
