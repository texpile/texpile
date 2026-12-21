<script lang="ts">
	import Download from '@lucide/svelte/icons/download';
	import X from '@lucide/svelte/icons/x';
	import { m } from '$lib/paraglide/messages';
	import { downloadFile, type GalleryTheme } from './galleryThemes';
	import ThemeDownloadHint from './ThemeDownloadHint.svelte';
	import ThemeShots from './ThemeShots.svelte';

	type Props = { theme: GalleryTheme; onClose: () => void };
	const props: Props = $props();
	const { name, label, description, author, repo } = $derived(props.theme);
	const file = $derived(downloadFile(props.theme));
	let downloaded = $state(false);
</script>

<dialog
	class="m-auto max-h-[calc(100dvh-2rem)] w-[min(56rem,calc(100%-2rem))] max-w-none overflow-y-auto rounded-lg bg-white p-0 shadow-xl backdrop:bg-black/50"
	aria-label={label}
	{@attach (d: HTMLDialogElement) => d.showModal()}
	onclose={props.onClose}
	onclick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
>
	{#key name}
		<ThemeShots theme={props.theme} />
	{/key}
	<div class="relative flex flex-col gap-1 p-5">
		<button
			type="button"
			aria-label={m.themes_close()}
			class="btn-icon hover:preset-tonal absolute top-3 right-3 size-8"
			onclick={(e) => e.currentTarget.closest('dialog')?.close()}><X class="size-4" /></button
		>
		<h2 class="text-xl font-semibold">{label}</h2>
		<p class="text-surface-600">{description}</p>
		<a class="text-surface-500 text-sm hover:underline" href="https://github.com/{repo}" target="_blank" rel="noopener noreferrer"
			>{m.themes_by({ author })}</a
		>
		<div class="mt-4 flex flex-wrap gap-2">
			<a href="texpile://theme/{name}" class="btn preset-filled-primary-500 rounded-base px-4 py-1.5 text-sm font-medium text-white"
				>{m.themes_install()}</a
			>
			<a
				href="/themes/download/{file}"
				download={file}
				class="btn preset-outlined-surface-300-700 rounded-base inline-flex items-center gap-1.5 px-4 py-1.5 text-sm font-medium"
				onclick={() => (downloaded = true)}><Download class="size-4" />{m.themes_download()}</a
			>
		</div>
		{#if downloaded}
			<ThemeDownloadHint zip={file.endsWith('.zip')} onClose={() => (downloaded = false)} />
		{/if}
	</div>
</dialog>
