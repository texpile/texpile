<script lang="ts">
	import Modal from '$lib/modals/Modal.svelte';
	import ModalActions from '$lib/modals/ModalActions.svelte';
	import { onePane } from '$lib/workspace/onePane.svelte';
	import { m } from '$lib/paraglide/messages';

	let open = $state(true);
	let text = $state<HTMLElement>();
	let editor: HTMLElement | null = null;

	// the paper opens behind this and its editor takes the keyboard
	function keepFocus(e: FocusEvent): void {
		const dialog = text?.closest<HTMLElement>('[role="dialog"]');
		if (!dialog || !(e.target instanceof HTMLElement) || dialog.contains(e.target)) return;
		editor = e.target;
		dialog.focus();
	}

	function close(): void {
		open = false;
		setTimeout(() => editor?.focus({ preventScroll: true }));
	}
</script>

<svelte:window onfocusin={open ? keepFocus : undefined} />

<Modal bind:open onClose={close} title={m.demo_title()} onEnter={close}>
	<div bind:this={text} class="mb-5 space-y-3 text-sm">
		<p>{m.demo_note()}</p>
		<p>{m.demo_full_experience()}</p>
		{#if onePane.on}<p>{m.web_best_on_computer()}</p>{/if}
	</div>
	<ModalActions
		buttons={[
			{ label: m.web_get_desktop(), href: 'https://texpile.com/download' },
			{ label: m.demo_start(), role: 'primary', onclick: close }
		]}
	/>
</Modal>
