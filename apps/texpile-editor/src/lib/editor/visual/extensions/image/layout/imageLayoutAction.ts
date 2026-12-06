// the layout menu on the bar over a selected picture: only layouts that change what the file says
import type { BlockAction, VisualView } from '$lib/editor/canvas';
import type { EditorView } from 'prosemirror-view';
import { templateFeaturesStore } from '$lib/stores/editorStore';
import { ensurePackage } from '$lib/chrome/menubar/insert/packageOnInsert';
import { m } from '$lib/paraglide/messages';
import { imageLayoutAt, imageLayoutChange, imageLayoutsOffered, type ImageLayout } from './imageLayout';
import ImageLayoutIcon from './ImageLayoutIcon.svelte';

const LABELS: Record<ImageLayout, () => string> = {
	inText: () => m.image_layout_in_text(),
	figure: () => m.image_layout_figure(),
	spanColumns: () => m.imageoverlay_span_columns_label(),
	sideBySide: () => m.image_layout_side_by_side()
};

export function imageLayoutAction(view: VisualView, pos: number | undefined): BlockAction | null {
	if (pos === undefined) return null;
	const { state } = view;
	const current = imageLayoutAt(state, pos);
	if (!current) return null;
	const twoColumn = templateFeaturesStore.current?.columnSpanningFigures ?? false;
	const offered = imageLayoutsOffered(state, pos, twoColumn);
	return {
		key: 'layout',
		label: LABELS[current](),
		icon: ImageLayoutIcon,
		iconProps: { layout: current },
		menu: offered.map((layout) => ({
			value: layout,
			label: LABELS[layout](),
			checked: layout === current,
			icon: ImageLayoutIcon,
			iconProps: { layout }
		})),
		pick(value: string) {
			const tr = imageLayoutChange(view.state, pos, value as ImageLayout);
			if (!tr) return;
			if (value === 'sideBySide' && view.props.language === 'latex') ensurePackage({ name: 'subcaption', environment: 'subfigure' });
			(view as unknown as EditorView).dispatch(tr);
			(view as unknown as EditorView).focus();
		},
		run() {}
	};
}
