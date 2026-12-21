<script lang="ts">
	import { m } from '$lib/paraglide/messages';
	import type { GalleryTheme } from './galleryThemes';
	import ThemeShots from './ThemeShots.svelte';

	type Props = { theme: GalleryTheme };
	const props: Props = $props();
	const { name, label, description, author } = $derived(props.theme);
</script>

<div
	class="border-surface-200 hover:border-surface-400 relative flex flex-col overflow-hidden rounded-lg border bg-white transition-colors"
>
	<ThemeShots theme={props.theme} />
	<div class="flex flex-1 flex-col gap-1 p-4">
		<a class="font-semibold after:absolute after:inset-0" href="#{name}">{label}</a>
		<p class="text-surface-600 text-sm">{description}</p>
		<span class="text-surface-500 mt-auto pt-2 text-sm">{m.themes_by({ author })}</span>
	</div>
</div>
