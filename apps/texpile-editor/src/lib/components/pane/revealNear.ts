import type { Attachment } from 'svelte/attachments';

export type RevealReach = { x: number; y: number };

export function pointIsNear(rect: DOMRect, px: number, py: number, reach: RevealReach): boolean {
	const dx = Math.max(rect.left - px, 0, px - rect.right);
	const dy = Math.max(rect.top - py, 0, py - rect.bottom);
	return dx <= reach.x && dy <= reach.y;
}

/** sets data-near while the pointer is within reach of the element */
export function revealNear(reach: RevealReach): Attachment<HTMLElement> {
	return (node) => {
		let frame = 0;
		let px = 0;
		let py = 0;
		function check() {
			frame = 0;
			node.toggleAttribute('data-near', pointIsNear(node.getBoundingClientRect(), px, py, reach));
		}
		function onMove(e: PointerEvent) {
			px = e.clientX;
			py = e.clientY;
			frame ||= requestAnimationFrame(check);
		}
		function onLeave() {
			node.removeAttribute('data-near');
		}
		window.addEventListener('pointermove', onMove, { passive: true });
		document.documentElement.addEventListener('mouseleave', onLeave);
		window.addEventListener('blur', onLeave);
		return () => {
			cancelAnimationFrame(frame);
			window.removeEventListener('pointermove', onMove);
			document.documentElement.removeEventListener('mouseleave', onLeave);
			window.removeEventListener('blur', onLeave);
		};
	};
}
