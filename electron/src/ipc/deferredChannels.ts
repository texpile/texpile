// The channels each step of deferredIpc.ts registers after the window is up, by prefix or whole name; a call to one
// waits for the last step that registers its prefix
export const DEFERRED_STEP_CHANNELS = {
	templates: ['templates:'],
	snippets: ['snippets:'],
	fonts: ['fonts:'],
	git: ['git:', 'github:'],
	localHistory: ['history:'],
	pdfSave: ['draft:savePdf', 'shell:savePdfBytes'],
	exportTarget: ['shell:pickExportTarget'],
	convert: ['convert:'],
	typst: ['typst:'],
	toolchain: ['toolchain:'],
	tinymist: ['typst:'],
	texLive: ['toolchain:'],
	typstPreview: ['typst:'],
	zotero: ['zotero:'],
	doi: ['doi:'],
	agent: ['agent:'],
	ai: ['proofread:', 'ai:'],
	acp: ['acp:'],
	terminal: ['terminal:'],
	overleaf: ['overleaf:'],
	mirror: ['mirror:'],
	cloud: ['cloud:'],
	updates: ['update:'],
	mcp: ['mcp:']
} as const;

export type DeferredStep = keyof typeof DEFERRED_STEP_CHANNELS;

export const DEFERRED_CHANNELS: readonly string[] = [...new Set(Object.values(DEFERRED_STEP_CHANNELS).flat())];

/** Steps that load at the first call to one of their channels. No window asks for them at launch, and the agent
 *  protocol and MCP libraries with their schemas held 13 MB of the main process from the start. An MCP server that is
 *  switched on starts with the app, so it loads with the rest */
export function waitsForFirstCall(step: DeferredStep, mcpEnabled: boolean): boolean {
	return (
		step === 'acp' || step === 'terminal' || step === 'overleaf' || step === 'cloud' || step === 'ai' || (step === 'mcp' && !mcpEnabled)
	);
}
