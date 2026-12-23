<script lang="ts">
	import { onMount } from 'svelte';
	import { Terminal } from '@xterm/xterm';
	import { FitAddon } from '@xterm/addon-fit';
	import '@xterm/xterm/css/xterm.css';
	import { terminalFontOptions } from '$lib/fonts/terminalFont';
	import { observe } from '$lib/runes/observe.svelte';
	import { settings } from '$lib/settings';
	// eslint-disable-next-line no-restricted-imports -- the dialog loads this sample on its own, for the desktop's Terminal tab
	import { terminalTheme } from '$lib/terminal/terminalTheme';
	import { resolvedMode, themeEpoch } from '$lib/theme';
	import { SAMPLE_TERMINAL } from './fontSampleText';

	let host: HTMLDivElement;

	onMount(() => {
		const term = new Terminal({
			...terminalFontOptions(settings.current),
			theme: terminalTheme(resolvedMode.current),
			minimumContrastRatio: 4.5,
			rescaleOverlappingGlyphs: true,
			disableStdin: true
		});
		const fit = new FitAddon();
		term.loadAddon(fit);
		term.open(host);
		term.write(SAMPLE_TERMINAL);
		const stop = observe(
			() => [terminalFontOptions(settings.current), resolvedMode.current, themeEpoch.current] as const,
			([font, mode]) => {
				Object.assign(term.options, font, { theme: terminalTheme(mode) });
				fit.fit();
			}
		);
		const resized = new ResizeObserver(() => fit.fit());
		resized.observe(host);
		return () => {
			stop();
			resized.disconnect();
			term.dispose();
		};
	});
</script>

<div class="min-h-0 flex-1 bg-(--terminal-bg) p-4">
	<div bind:this={host} class="h-full overflow-hidden"></div>
</div>
