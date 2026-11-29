<script lang="ts">
	import { Tween } from 'svelte/motion';
	import { cubicOut } from 'svelte/easing';
	import { on } from 'svelte/events';
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import { changeVisibility, removeDiagram } from '#lib/diagram.remote.js';
	import type { DiagramView } from '#lib/diagram/schema.js';
	import { metrics } from '#lib/diagram/theme.js';
	import Button from '#lib/components/common/Button.svelte';
	import DiagramSvg from './DiagramSvg.svelte';
	import SharePanel from './SharePanel.svelte';

	type ViewBox = { x: number; y: number; w: number; h: number };

	let { diagram }: { diagram: DiagramView } = $props();

	const MAX_FIT_ZOOM = 1.4;
	const MIN_ZOOM = 0.1;
	const MAX_ZOOM = 6;
	const PAN_BUTTONS = [0, 1];

	let clientWidth = $state(0);
	let clientHeight = $state(0);
	let svg = $state<SVGSVGElement>();
	let deleting = $state(false);
	let publishing = $state(false);
	let sharing = $state(false);

	const svgHref = $derived(
		resolve('/(app)/[id=diagramId].svg', { id: diagram.id }) +
			(diagram.canEdit ? `?revision=${diagram.n}` : '')
	);

	async function toggleVisibility() {
		const makePublic = !diagram.public;
		if (
			makePublic &&
			!confirm(`Make “${diagram.title}” public? Anyone with its URL can view its latest revision.`)
		)
			return;

		publishing = true;
		try {
			await changeVisibility({ id: diagram.id, public: makePublic });
		} finally {
			publishing = false;
		}
	}

	async function deleteDiagram() {
		if (!confirm(`Delete “${diagram.title}” and all its revisions? This cannot be undone.`)) return;

		deleting = true;
		try {
			await removeDiagram(diagram.id);
			await goto(resolve('/(app)'));
		} finally {
			deleting = false;
		}
	}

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
</script>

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
		interactive
		bind:element={svg}
		class="size-full"
		viewBox="{view.x} {view.y} {view.w} {view.h}"
	/>
</div>

<div class="absolute top-4 right-5 z-10 flex gap-2">
	{#if camera}
		<Button variant="outline" type="button" onclick={() => (camera = null)}>Fit to view</Button>
	{/if}
	<Button href={svgHref} download="{diagram.key}.svg">Download SVG</Button>
	{#if diagram.canEdit}
		<Button variant="outline" type="button" pending={publishing ? 1 : 0} onclick={toggleVisibility}>
			{diagram.public ? 'Make private' : 'Make public'}
		</Button>
		<Button
			variant="outline"
			type="button"
			aria-expanded={sharing}
			onclick={() => (sharing = !sharing)}
		>
			Share{diagram.members.length > 1 ? ` · ${diagram.members.length - 1}` : ''}
		</Button>
	{/if}
	{#if diagram.canDelete}
		<Button variant="outline" type="button" pending={deleting ? 1 : 0} onclick={deleteDiagram}>
			Delete
		</Button>
	{/if}
</div>

{#if sharing && diagram.canEdit}
	<div class="absolute top-18 right-5 z-10">
		<SharePanel {diagram} />
	</div>
{/if}
