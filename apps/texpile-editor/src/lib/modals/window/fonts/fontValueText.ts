import { m } from '$lib/paraglide/messages';

export function spacingText(em: number): string {
	const percent = Math.round(em * 100);
	if (percent === 0) return m.fonts_letter_spacing_normal();
	return `${percent > 0 ? '+' : '−'}${Math.abs(percent)}%`;
}

export function pxText(px: number): string {
	return `${Math.round(px)} px`;
}

export function lineHeightText(factor: number): string {
	return String(Math.round(factor * 100) / 100);
}

const WEIGHTS: Record<number, () => string> = {
	300: () => m.fonts_weight_light(),
	400: () => m.fonts_weight_regular(),
	500: () => m.fonts_weight_medium(),
	600: () => m.fonts_weight_semibold()
};

export function weightText(weight: number): string {
	return WEIGHTS[weight]?.() ?? String(weight);
}
