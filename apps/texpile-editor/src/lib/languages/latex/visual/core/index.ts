export type {
	LatexCountedCall,
	LatexFaceAnswer,
	LatexFaceCore,
	LatexPart,
	LatexPlugin,
	LatexViewSetup,
	UnitsDrawer
} from './plugin/latexPlugin';
export type { LatexArgumentContext, LatexArguments, LatexInsertContext, LatexInsertOffer } from './plugin/latexInsert';
export { argumentSlots, renameEnvironment } from './plugin/latexInsert';
export { optionalArgumentOffers } from './plugin/argumentGroups';
export { serializeToLatex } from '$lib/languages/latex/serializer/latexSerializer';
export { wrapInListItems } from '../listItemIndent';
export { editsInsideTextblocks } from '$lib/editor/visual/extensions/listNumbers/listNumbers';
export { createTableNode } from '$lib/editor/visual/tableUtils';
export { computeMathAttrs, numberedEquationAttrs } from '$lib/editor/visual/extensions/mathlivebridge/mathEnvironments';
export type { BlockInsertItem, InsertArgument, InsertItem } from '$lib/editor/visual/insert/insertItem';

export { domOf, faceOfParts, tippedFace, type ChipFace } from '$lib/editor/visual/extensions/drawnChips/chipFace';
export {
	chipPanelOpenFor,
	dismissChipPanel,
	openChipPanel,
	syncChipPanel,
	type ChipSettingsProps
} from '$lib/editor/visual/extensions/drawnChips/chipPanel/chipPanel.svelte';
export { openFieldPanel } from '$lib/editor/visual/extensions/drawnChips/chipPanel/fieldPanel';
export { editedCopyAt } from '$lib/editor/visual/suggest/suggestCopies';
export { placedHost } from '$lib/editor/visual/extensions/blockHandle/placedHost';
export { undoVisual, redoVisual } from '$lib/editor/visual/visualUndo';
export * as Panel from '$lib/editor/visual/extensions/drawnChips/panel';
export { dividerFace } from '$lib/editor/visual/extensions/drawnChips/faces/dividerFace';
export { footnoteFace } from '$lib/editor/visual/extensions/drawnChips/footnote/footnoteFace';
export { graphicFace } from '$lib/editor/visual/extensions/drawnChips/faces/graphicFace';
export { commandSizeLook } from '$lib/editor/visual/extensions/image/canvas/commandSize';
export { labelFace } from '$lib/editor/visual/extensions/drawnChips/faces/labelFace';
export { chipElement } from '$lib/editor/visual/extensions/drawnChips/looks/chipLooks';
export { coreElement, setRefLook } from './looks/coreLooks';
export { appendTo, elementMode } from '$lib/editor/visual/extensions/drawnChips/faces/partElements';
export { showGlossaryTerm } from '$lib/editor/visual/extensions/drawnChips/faces/glossaryTerm';
export { horizontalSpaceFace, verticalSpaceFace } from '$lib/editor/visual/extensions/drawnChips/space/spaceFace';
export { citationGroupsText, citedWorks, type CitedGroup } from '$lib/editor/visual/extensions/citation/citationText';
export { tip } from '$lib/components/tooltip.svelte';
export { returnFocusToText } from '$lib/editor/visual/extensions/popoverFocus/returnFocus';
export { offerPopover } from '$lib/editor/visual/extensions/popoverFocus/atomPopovers';

export {
	HORIZONTAL_SPACES,
	MARGIN_NOTES,
	PAGE_BREAKS,
	REFERENCES,
	STYLED,
	SWITCHES,
	VERTICAL_SKIPS
} from '$lib/languages/latex/drawnCommands';
export { scanGlossary, type GlossEntry } from '$lib/languages/latex/intellisense/completion/glossary';
export type { SourceUnit } from '$lib/languages/latex/parser/tree/walk/sourceUnits';
export { bodyOf, environmentName, type Stretch } from '$lib/languages/latex/parser/tree/walk/stretch';
export { argText, hasStar, mandatoryArgs, optionalArg, type TreeArg, type TreeCall } from '$lib/languages/latex/parser/tree/walk/treeArgs';
export { readEnvironment } from '$lib/languages/latex/parser/tree/walk/treeEnvironment';

export { onDrawnInputs } from './drawnInputs.svelte';
export { ownMacroDefinition } from './own/ownMacroFace.svelte';
export { characterPart, coloredPart, styledPart } from './parts/textParts';
export { declaresSetting } from './parts/plainCommands';
export { isSpacePart, trimmedParts } from './parts/spaceParts';
export { balancedBraces } from './reading/balancedBraces';
export { textUnitsWith } from './reading/chipUnits';
export { destroyParts, hasArgs, isBlank } from './reading/drawing';
export { readableText } from './reading/readableText';
export { argWhere, hasRole, readingsOf, readsArg } from './reading/readingArgs';
export { cssColor, cssModelColor } from './reading/texColor';
export { lengthLabel, texLength } from './reading/texLength';
export { DEFAULT_CROSS_REF_NAMES, type CrossRefNames } from './references/crossRefNames';
export { bibStyleNames } from './references/bibliographyKind';
export { deckPreamble } from './title/deckPreamble.svelte';
export { documentTable } from './title/documentTable.svelte';

export { joinCitationKeys, splitCitationKeys } from '../extensions/citation/citationKeys';
export { FLOAT_HEAD, floatName } from './references/floatName';
export { undefinedRefs } from '../extensions/ref/undefinedRefs.svelte';

export { referenceStore, templateFeaturesStore } from '$lib/stores/editorStore';
export { bibDisplayText, type BiblatexReference } from '$lib/languages/bib/biblatex';
export { projectIntelStore, type ProjectIntel } from '$lib/stores/projectIntel';

export { pictureKey } from '$lib/draw/host/drawingCache';
export { OPEN_FIGURE, type OpenFigureDetail } from '$lib/draw/host/card/figureEvents';
export { figureCardFace } from '$lib/draw/host/card/figureCardFace';
export { figurePlaceholderFace } from '$lib/draw/host/card/figurePlaceholderFace';
export { tikzLanguage } from '$lib/draw/tikz/tikzLanguage';
export { inEditorPane } from '$lib/editor/visual/editorPanePositioning';
export { offerBlockSettings, settingsPlace, type GearPlace } from '$lib/editor/visual/extensions/blockHandle/blockSettings';
export { settingsPanelOffer, type PanelProps } from '$lib/editor/visual/extensions/blockHandle/settingsPanelOffer.svelte';
export { citationText } from '$lib/editor/visual/extensions/citation/citationText';
export { citationVariantKind } from '$lib/languages/latex/visual/extensions/citation/citationVariantKind';
export { default as CitationReferenceField } from '$lib/editor/visual/extensions/citation/CitationReferenceField.svelte';
export { default as CitationPagesField } from '$lib/editor/visual/extensions/citation/CitationPagesField.svelte';
export { chipHost } from '$lib/editor/visual/extensions/chipHost';
export { quietTemplateSpaces } from '$lib/editor/visual/extensions/chipHost';
export { jumpToLabel } from '$lib/editor/visual/extensions/reference/jumpToLabel';
export { sanitizeLabel } from '$lib/editor/visual/label';
export { liveRefProblems } from '$lib/workspace/document/liveRefChecks.svelte';
export { refProblemText } from '$lib/workspace/document/liveRefDiagnostics';
export { labelTaken } from '$lib/editor/visual/labelTaken';
export { announceLabelRenamed } from '$lib/editor/visual/repointRefs';
export { repointRefs } from '$lib/editor/visual/repointRefs';
export { renameNodeLabel } from '$lib/editor/visual/renameNodeLabel';
export { HEADING_SETTINGS } from '$lib/editor/visual/extensions/heading/headingSettingsOffer';
export { bibliographyName } from '$lib/languages/latex/visual/extensions/bibliography/bibliographyName';
export { keyedEntriesInDoc } from '$lib/languages/latex/visual/extensions/bibliography/bibliographyEntries';
export type { KeyedEntry } from '$lib/languages/latex/visual/extensions/bibliography/bibliographyEntries';
export { bulletItems, orderedRuns } from '$lib/editor/visual/extensions/listNumbers/listNumbers';
export type { ItemLabels } from '$lib/editor/visual/extensions/listNumbers/listNumbers';
export { printedValue } from '$lib/languages/latex/visual/extensions/numbers/printedNumber';
export type { NumberStyle } from '$lib/languages/latex/visual/extensions/numbers/printedNumber';
export { isReadOnly } from '$lib/stores/permissionStore';
export { compiledNumbersOf } from '$lib/editor/visual/extensions/nodeNumbers';
export { countedLabelsOf } from '$lib/languages/latex/visual/extensions/numbers/numbersPlugin';
export type { LabelNumbers } from '$lib/languages/latex/visual/extensions/numbers/documentNumbers';
export {
	heavierRule,
	linesOfEdges,
	tableCaretPlugin,
	tableRulesPlugin,
	type CellAlign,
	type CellEdges,
	type RuleTrim,
	type RuleWeight,
	type TableLines,
	type TableLook
} from '$lib/editor/visual/extensions/table/rules/tableRules';
export { editPreambleHere } from '$lib/stores/editorStore';
export { withPackageNeeded } from '$lib/languages/latex/intellisense/packages/packageNeed';
export { bareTableSettingsPlugin, openBareTableSettings } from '$lib/editor/visual/extensions/table/bare/bareTableSettingsPlugin.svelte';
export { adoptParse } from '$lib/editor/visual/parseOrigins';
export { containerOriginsOf } from '$lib/editor/visual/parseOrigins';
export { containerRecordAround } from '$lib/editor/visual/parseOrigins';
export { includeDocCanvasView } from '$lib/editor/visual/extensions/includedoc/includeDocCanvasView';
export { listNumbersPlugin } from '$lib/editor/visual/extensions/listNumbers/listNumbers';
