<script lang="ts">
	import { onMount } from 'svelte';
	import Plus from '@lucide/svelte/icons/plus';
	import { m } from '$lib/paraglide/messages';
	import Alternates, { absolute } from '$lib/comp/Alternates.svelte';
	import { loadGalleryThemes, type GalleryThemes } from './galleryThemes';

	const canonical = absolute('/themes');
	const REPO = 'https://github.com/texpile/themes';

	let gallery: GalleryThemes = $state({ kind: 'loading' });
	onMount(() => {
		loadGalleryThemes().then((g) => (gallery = g));
	});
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
					<div class="border-surface-200 flex flex-col overflow-hidden rounded-lg border bg-white">
						<img
							src="/themes/shots/{t.name}.png"
							alt={m.themes_shot_alt({ label: t.label })}
							loading="lazy"
							class="border-surface-200 aspect-[16/10] w-full border-b object-cover object-top"
						/>
						<div class="flex flex-1 flex-col gap-1 p-4">
							<div class="font-semibold">{t.label}</div>
							<p class="text-surface-600 text-sm">{t.description}</p>
							<a
								class="text-surface-500 mt-auto pt-2 text-sm hover:underline"
								href="https://github.com/{t.repo}"
								target="_blank"
								rel="noopener noreferrer">{m.themes_by({ author: t.author })}</a
							>
						</div>
					</div>
				{/each}
			</div>
		{:else}
			<p class="text-surface-500 text-center">{m.themes_empty()}</p>
		{/if}
	</div>
</section>
