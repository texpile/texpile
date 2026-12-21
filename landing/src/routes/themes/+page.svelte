<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import Plus from '@lucide/svelte/icons/plus';
	import { m } from '$lib/paraglide/messages';
	import Alternates, { absolute } from '$lib/comp/Alternates.svelte';
	import { loadGalleryThemes, type GalleryThemes } from './galleryThemes';
	import ThemeCard from './ThemeCard.svelte';
	import ThemeDetail from './ThemeDetail.svelte';

	const canonical = absolute('/themes');
	const REPO = 'https://github.com/texpile/themes';

	let gallery = $state<GalleryThemes>({ kind: 'loading' });
	// texpile.com/themes#<name> opens that theme
	let opened = $state('');
	const openedTheme = $derived(gallery.kind === 'ready' ? gallery.themes.find((t) => t.name === opened) : undefined);
	onMount(() => {
		loadGalleryThemes().then((g) => (gallery = g));
		opened = decodeURIComponent(location.hash.slice(1));
	});

	// the card opens the theme itself: a hash link the router already sees as current does nothing
	function showTheme(name: string): void {
		opened = name;
		void goto(`#${encodeURIComponent(name)}`, { shallow: true, replace: true });
	}

	function closeTheme(): void {
		opened = '';
		void goto(location.pathname + location.search, { shallow: true, replace: true });
	}
</script>

<svelte:head>
	<title>{m.themes_title()}</title>
	<meta name="description" content={m.themes_meta_description()} />

	<meta property="og:url" content={canonical} />
	<meta property="og:title" content={m.themes_title()} />
	<meta property="og:description" content={m.themes_meta_description()} />

	<meta property="twitter:url" content={canonical} />
	<meta property="twitter:title" content={m.themes_title()} />
	<meta property="twitter:description" content={m.themes_meta_description()} />

	<link rel="canonical" href={canonical} />
</svelte:head>
<Alternates path="/themes" />

<section class="bg-surface-50 border-surface-200 border-b">
	<div class="container mx-auto max-w-3xl px-4 py-14 text-center sm:px-6 md:py-16 lg:px-8">
		<h1 class="text-3xl font-bold md:text-4xl">{m.themes_heading()}</h1>
		<p class="text-surface-600 mx-auto mt-4 max-w-xl">{m.themes_subheading()}</p>
		<a
			href={REPO}
			target="_blank"
			rel="noopener noreferrer"
			class="btn preset-outlined-primary-500 rounded-base mt-6 inline-flex items-center gap-1.5 px-4 py-1.5 text-sm font-medium"
		>
			<Plus class="h-4 w-4" />
			{m.themes_add_yours()}
		</a>
	</div>
</section>

<section class="bg-white py-12 md:py-14">
	<div class="container mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
		{#if gallery.kind === 'loading'}
			<p class="text-surface-500 text-center">{m.themes_loading()}</p>
		{:else if gallery.kind === 'failed'}
			<p class="text-surface-500 text-center">{m.themes_failed()}</p>
		{:else if gallery.themes.length}
			<div class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
				{#each gallery.themes as t (t.name)}
					<ThemeCard theme={t} onOpen={showTheme} />
				{/each}
			</div>
		{:else}
			<p class="text-surface-500 text-center">{m.themes_empty()}</p>
		{/if}
	</div>
</section>

{#if openedTheme}
	<ThemeDetail theme={openedTheme} onClose={closeTheme} />
{/if}
