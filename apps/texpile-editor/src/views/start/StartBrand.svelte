<script lang="ts">
	// dark wordmark for light backgrounds, white one for dark mode
	import logoOnLight from '$branding/Logo-dark.svg';
	import logoOnDark from '$branding/Logo-light.svg';
	import { m } from '$lib/paraglide/messages';
	import { hasUnseenWhatsNew, whatsNewOpen } from '$lib/whatsNew';

	const appVersion = __APP_VERSION__; // injected by Vite from package.json
</script>

<div class="mb-6 flex flex-col items-center gap-2">
	<img src={logoOnLight} alt="Texpile" class="h-9 w-auto dark:hidden" />
	<img src={logoOnDark} alt="Texpile" class="hidden h-9 w-auto dark:block" />
	<div class="text-muted flex items-center gap-3 text-xs">
		<span>v{appVersion}</span>
		<button class="hover:text-surface-950-50 relative" onclick={() => (whatsNewOpen.current = true)}>
			{m.whatsnew_menu_label()}
			<!-- outside the button's width, so the line stays centered under the logo -->
			{#if hasUnseenWhatsNew.current}
				<span class="bg-primary-500 absolute top-1/2 -right-3 size-1.5 -translate-y-1/2 rounded-full"></span>
			{/if}
		</button>
	</div>
</div>
