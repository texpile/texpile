/** the size in px and the line height the theme gives the visual editor's text */
export function themeTextSize(): { size: number; lineHeight: number } {
	const probe = document.createElement('span');
	probe.style.cssText = 'position:absolute;visibility:hidden;font-size:var(--text-base);line-height:var(--text-base--line-height)';
	document.body.append(probe);
	const style = getComputedStyle(probe);
	const size = parseFloat(style.fontSize);
	const lineHeight = parseFloat(style.lineHeight) / size;
	probe.remove();
	return { size, lineHeight };
}
