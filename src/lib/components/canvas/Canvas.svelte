<script lang="ts" module>
	export const presentingControls =
		'opacity-40 transition-opacity duration-200 focus-within:opacity-100 hover:opacity-100 motion-reduce:transition-none';
</script>

<script lang="ts">
	import { Tween } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';
	import { on } from 'svelte/events';
	import { resolve } from '$app/paths';
	import type { SceneDiff } from '#lib/diagram/diff.js';
	import type { DiagramView } from '#lib/diagram/schema.js';
	import { metrics } from '#lib/diagram/theme.js';
	import Download from '~icons/carbon/download';
	import FitToScreen from '~icons/carbon/fit-to-screen';
	import PresentationFile from '~icons/carbon/presentation-file';
	import Close from '~icons/carbon/close';
	import Button from '#lib/components/common/Button.svelte';
	import DiagramSvg from './DiagramSvg.svelte';
	import ArtifactActions from '#lib/components/common/ArtifactActions.svelte';
	import ArtifactPeople from '#lib/components/common/ArtifactPeople.svelte';

	type ViewBox = { x: number; y: number; w: number; h: number };

	let {
		diagram,
		diff,
		presenting = $bindable(false)
	}: { diagram: DiagramView; diff?: SceneDiff; presenting?: boolean } = $props();

	const MAX_FIT_ZOOM = 1.4;
	const MIN_ZOOM = 0.1;
	const MAX_ZOOM = 6;
	const PAN_BUTTONS = [0, 1];

	let clientWidth = $state(0);
	let clientHeight = $state(0);
	let svg = $state<SVGSVGElement>();

	const svgHref = $derived(
		resolve('/(app)/[id=artifactId].svg', { id: diagram.id }) +
			(diagram.canEdit ? `?revision=${diagram.n}` : '')
	);

	const fitted = Tween.of(
		() => {
			const { width, height } = diagram.layout;
			const contentW = width + 2 * metrics.margin;
			const contentH = height + 2 * metrics.margin;
			const w = Math.max(contentW, clientWidth / MAX_FIT_ZOOM);
			const h = Math.max(contentH, clientHeight / MAX_FIT_ZOOM);

			return { x: (width - w) / 2, y: (height - h) / 2, w, h };
		},
		{ duration: 450, easing: cubicOut }
	);

	// Once the user pans or zooms, new revisions stop re-fitting the view until they reset it.
	let camera = $state<ViewBox | null>(null);
	let panFrom = $state<{ x: number; y: number } | null>(null);

	const view = $derived(camera ?? fitted.current);

	function zoom(event: WheelEvent) {
		const ctm = svg?.getScreenCTM();
		if (!ctm) return;

		event.preventDefault();

		const pixels = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
		const factor = Math.min(
			Math.max(Math.exp(-pixels * 0.002), MIN_ZOOM / ctm.a),
			MAX_ZOOM / ctm.a
		);
		const anchor = new DOMPoint(event.clientX, event.clientY).matrixTransform(ctm.inverse());

		camera = {
			x: anchor.x - (anchor.x - view.x) / factor,
			y: anchor.y - (anchor.y - view.y) / factor,
			w: view.w / factor,
			h: view.h / factor
		};
	}

	function startPan(event: PointerEvent) {
		if (!PAN_BUTTONS.includes(event.button)) return;

		event.preventDefault();
		(event.currentTarget as Element).setPointerCapture(event.pointerId);
		panFrom = { x: event.clientX, y: event.clientY };
	}

	function pan(event: PointerEvent) {
		const scale = svg?.getScreenCTM()?.a;
		if (!panFrom || !scale) return;

		camera = {
			...view,
			x: view.x - (event.clientX - panFrom.x) / scale,
			y: view.y - (event.clientY - panFrom.y) / scale
		};
		panFrom = { x: event.clientX, y: event.clientY };
	}

	function endPan() {
		panFrom = null;
	}

	function present() {
		presenting = true;
		camera = null;
		// Browsers without element fullscreen (iPhone Safari) still get the chrome-free view.
		document.documentElement.requestFullscreen?.().catch(() => {});
	}

	function stopPresenting() {
		presenting = false;
		if (document.fullscreenElement) document.exitFullscreen();
	}
</script>

<svelte:document
	onfullscreenchange={() => {
		if (!document.fullscreenElement) presenting = false;
	}}
	onkeydown={(event) => {
		if (presenting && event.key === 'Escape') stopPresenting();
	}}
/>

<div
	class={['size-full', panFrom ? 'cursor-grabbing' : 'cursor-grab']}
	bind:clientWidth
	bind:clientHeight
	{@attach (node) => on(node, 'wheel', zoom, { passive: false })}
	onpointerdown={startPan}
	onpointermove={pan}
	onpointerup={endPan}
	onpointercancel={endPan}
	onmousedown={(event) => PAN_BUTTONS.includes(event.button) && event.preventDefault()}
	role="presentation"
>
	<DiagramSvg
		{diagram}
		{diff}
		interactive
		bind:element={svg}
		class="size-full"
		viewBox="{view.x} {view.y} {view.w} {view.h}"
	/>
</div>

<div class={['absolute top-4 right-5 z-10 flex gap-2', presenting && presentingControls]}>
	{#if camera}
		<Button variant="outline" type="button" onclick={() => (camera = null)}>
			<FitToScreen aria-hidden="true" class="size-4" />
			Fit to view
		</Button>
	{/if}
	{#if presenting}
		<Button variant="outline" type="button" onclick={stopPresenting}>
			<Close aria-hidden="true" class="size-4" />
			Exit presentation
		</Button>
	{:else}
		<Button variant="outline" type="button" onclick={present}>
			<PresentationFile aria-hidden="true" class="size-4" />
			Present
		</Button>
		<Button href={svgHref} download="{diagram.key}.svg">
			<Download aria-hidden="true" class="size-4" />
			Download SVG
		</Button>
		{#if diagram.canEdit}
			<ArtifactPeople artifact={diagram} />
			<ArtifactActions artifact={diagram} />
		{/if}
	{/if}
</div>
