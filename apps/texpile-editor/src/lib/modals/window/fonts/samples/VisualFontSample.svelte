<script lang="ts">
	import { convertLatexToMarkup } from 'mathlive';
	import 'mathlive/static.css';
	import { SAMPLE_DISPLAY, SAMPLE_INLINE } from './fontSampleText';

	function math(latex: string, defaultMode: 'math' | 'inline-math' = 'inline-math'): string {
		return convertLatexToMarkup(latex, { defaultMode });
	}
</script>

<!-- the paper's own words, so they stay English in every language, as the source sample does -->
<!-- eslint-disable svelte/no-at-html-tags -- MathLive's markup for the fixed formulas above -->
<div class="visual-font-sample min-h-0 flex-1 overflow-y-auto px-10 py-6" lang="en">
	<h1>Heat flow in a thin rod</h1>
	<p>
		We measure how a pulse of heat spreads along a copper rod. The temperature {@html math(SAMPLE_INLINE)} follows the
		<strong>heat equation</strong>:
	</p>
	<div class="mb-3 text-center">{@html math(SAMPLE_DISPLAY, 'math')}</div>
	<p>
		The diffusivity {@html math('\\alpha')} is a property of the metal. For copper it is <em>about ten times</em> larger than for steel, so the
		pulse is gone in seconds.
	</p>
	<h2>Method</h2>
	<p>Eight sensors sit 2 cm apart. Each one is read every 50 ms, and the readings are fitted to the solution above.</p>
	<p>The first sensor is left out of the fit, because the heater touches it.</p>
</div>

<style>
	/* the canvas editor's own values: rootLook.ts and coreNodeLooks.ts */
	.visual-font-sample {
		font-family: var(--editor-text-font, var(--typo-base--font-family));
		font-size: var(--editor-text-size, var(--text-base));
		font-weight: var(--editor-text-weight);
		letter-spacing: calc(var(--editor-letter-spacing) * 1em);
		line-height: var(--editor-line-height, var(--text-base--line-height));
		font-variant-ligatures: none;
	}
	.visual-font-sample p {
		margin-bottom: calc(var(--spacing) * 3);
	}
	.visual-font-sample strong {
		font-weight: 700;
	}
	/* the canvas draws a formula in its own font alone */
	.visual-font-sample :global(.ML__latex) {
		font-weight: 400;
		letter-spacing: 0;
	}
	.visual-font-sample :is(h1, h2) {
		font-family: var(--editor-heading-font, var(--editor-text-font, var(--typo-heading--font-family)));
		font-weight: 600;
		letter-spacing: calc(var(--editor-letter-spacing) * 1em);
		line-height: 1.375;
		margin-block: calc(var(--spacing) * 5) calc(var(--spacing) * 2);
	}
	.visual-font-sample h1 {
		font-size: 1.4em;
		margin-top: 0;
	}
	.visual-font-sample h2 {
		font-size: 1.2em;
	}
</style>
