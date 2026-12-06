<script lang="ts">
	import { watchDiagram } from '#lib/diagram.remote.js';
	import DiagramView from '#lib/components/canvas/DiagramView.svelte';

	let { params } = $props();

	const diagram = $derived(await watchDiagram(params.id));
</script>

{#key params.id}
	<DiagramView {diagram} />
{/key}
