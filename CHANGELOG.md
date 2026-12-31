# Changelog

Release notes for Texpile Desktop. Add notes under `## [Unreleased]` as you work; run
`pnpm --filter texpile-editor release <patch|minor|major>` to cut a dated, numbered release.

## [Unreleased]

- feat: shared projects kept in a GitHub repo or on your own server (experimental) (by @louisqli)
- feat: removed the transparent window (by @louisqli)
- feat: shared themes gallery with one-click install (by @louisqli)
- feat: convert files to Word and other formats with Pandoc (by @louisqli)
- feat: font configurator for the app, visual editor, source editor and terminal (by @louisqli)
- feat: comments on the compiled LaTeX PDF (by @louisqli)
- feat: LaTeX and Typst compile in the browser for shared projects and for guests whose host is away (by @louisqli)
- feat: demo in the browser with sample papers (by @louisqli)
- feat: CeTZ figure editor and Typst packages in the browser (by @louisqli)
- feat: browser version fits phone screens (by @louisqli)
- feat: custom keys for moving through a snippet (by @louisqli)
- feat: fewer buttons on the start screen (by @louisqli)
- fix: words mixed up when two people type at once in the visual editor (by @louisqli)
- fix: comments losing their words while someone else types in the paragraph (by @louisqli)
- fix: comment not added when the selection ends in deleted text (by @louisqli)
- fix: clicking commented words not selecting their comment in the visual editor (by @louisqli)
- fix: typing over the picture of a figure leaving "null - not found" (by @louisqli)
- fix: Suggesting joining several people's edits into one suggestion (by @louisqli)
- fix: list losing its indentation after editing an item with a suggestion (by @louisqli)
- fix: buttons on the editor and preview bars at uneven heights (by @louisqli)
- fix: macOS file handle leak (by @louisqli)
- fix: folder picker hanging on Windows (by @louisqli)
- fix: & missing from dialog buttons on Windows (by @louisqli)
- fix: GitHub sign-in ending after eight hours (by @louisqli)
- fix: divider not deleted with Backspace or Delete in the visual editor (by @louisqli)
- fix: quote looking like an indented paragraph in the visual editor (by @louisqli)
- fix: LaTeX divider losing its \noindent after adding a paragraph above it (by @louisqli)
- fix: Live mode not working with REVTeX (by @louisqli)
- fix: landscape pages distorted in Live mode (by @louisqli)
- fix: image pasted in the visual editor also added to the file tree (by @louisqli)
- fix: Contents empty or from another file in Viewing mode (by @louisqli)
- fix: PDF page drawn at the wrong size after resizing the pane (by @louisqli)
- fix: comments disappearing on Overleaf Community Edition (by @louisqli)
- fix: overlapping boxes over a formula selected in the PDF (by @louisqli)
- fix: PDF search missing what is typed right after it opens (by @louisqli)
- fix: algorithms with \Repeat or \Else showing as raw code in the visual editor (by @louisqli)
- fix: algorithm line numbers not matching the PDF in the visual editor (by @louisqli)
- fix: \columncolor not drawn in the visual editor (by @louisqli)
- fix: Contents sometimes not scrolling the visual editor (by @louisqli)
- fix: trimmed table lines drawn with a step in the visual editor (by @louisqli)
- fix: code block not colored when \lstset names the language (by @louisqli)
- fix: \noindent label missing beside the paragraph in the visual editor (by @louisqli)
- fix: editing a multi-line equation dropping its label (by @louisqli)
- fix: equation references counting a \nonumber line in the visual editor (by @louisqli)
- fix: IEEE author block showing its LaTeX under the names (by @louisqli)
- fix: comments in a block with suggestions disappearing in a shared session (by @louisqli)
- fix: TikZ drawing with an image inside showing only the image in the visual editor (by @louisqli)
- fix: TikZ editor colors not matching the PDF (by @louisqli)
- fix: Comment grayed out when right-clicking a TikZ drawing in the visual editor (by @louisqli)
- fix: snippet losing its places when another one is typed inside it (by @louisqli)
- fix: relay server setting moved to Preferences › Collaboration (by @louisqli)
- fix: siunitx units showing as code in formulas and in \mbox (by @louisqli)
- fix: Typst code marked as misspelled in languages other than English (by @louisqli)
- fix: PDF to source jump failing with Chinese characters in the path (by @louisqli)

## [2.3.0] - 2026-12-20

- feat: Antigravity as an AI agent (by @louisqli)
- feat: maximum text width setting for the visual editor (by @louisqli)
- feat: Visual Editor Math preferences (by @louisqli)
- feat: Format Document from a shortcut formats and saves without asking (by @louisqli)
- feat: @ list searches Zotero and papers by title or DOI (by @louisqli)
- feat: cite several works in one citation from the citation popover (by @louisqli)
- feat: search and any biblatex field in the visual .bib editor (by @louisqli)
- feat: \citefield, \citelist and \citename shown as their cited text in the visual editor (by @louisqli)
- feat: arrows on the pane dividers that hide and show the sidebar and the preview (by @louisqli)
- fix: side by side diff cut off with no way to scroll to the rest (by @louisqli)
- fix: AI agent that quits at start showing only ACP connection closed (by @louisqli)
- fix: Live mode drawing \highLight, \colorbox and luacolor colors black after an edit (by @louisqli)
- fix: Live mode showing bibliography data as text after changing the main file (by @louisqli)
- fix: Live mode slow in documents that use glossaries (by @louisqli)
- fix: opening a Typst table with fr columns rewriting the file (by @louisqli)
- fix: Typst tables mixing fr and auto columns drawn with a collapsed column (by @louisqli)
- fix: visual editor tables ignoring \footnotesize, \tabcolsep and \cellcolor (by @louisqli)
- fix: visual math doubling | and ending superscripts after a digit (by @louisqli)
- fix: Typst op("...") shown as plain text while typing it in visual math (by @louisqli)
- fix: Typst named arguments such as delim: typed in visual math written as separate letters (by @louisqli)
- fix: CeTZ text written as $...$ or a string not editable in the figure editor (by @louisqli)
- fix: .bib editor changing the file in Viewing mode (by @louisqli)
- fix: IME candidates shown away from the caret in Firefox (by @louisqli)
- fix: colored text hard to read on dark and tinted themes in the visual editor (by @louisqli)
- fix: page view in dark mode drawing white text on the white page (by @louisqli)
- fix: figure editor text selected only by a click on its letters (by @louisqli)
- fix: various visual editor bugfixes (by @louisqli)
- fix: various smaller bugfixes (by @louisqli)

## [2.2.0] - 2026-12-11

- feat: open an Overleaf project and edit it live with people on Overleaf (by @louisqli)
- feat: Suggesting shows removed and added text and takes an agent's edits as suggestions (by @louisqli)
- feat: Viewing mode in the edit mode menu (by @louisqli)
- feat: scratch pad in the sidebar (by @louisqli)
- feat: crop a picture and set it in the text or as a figure (by @louisqli)
- feat: joining a session opens the shared folder on this computer (by @louisqli)
- feat: window size and PDF zoom kept between launches (by @louisqli)
- feat: title page edited in the visual editor (by @louisqli)
- fix: visual editor tables and pictures looking different from the PDF (by @louisqli)
- fix: Linux dock showing a second generic icon for the open window (by @louisqli)
- fix: Keyboard Shortcuts and Preferences not opening after changing a key such as Close Tab (by @louisqli)
- fix: Typst preview not showing for guests who join in a browser (by @louisqli)
- fix: wide tables cut off behind a scrollbar in a narrow editor (by @louisqli)
- fix: preview bar buttons cut off when the preview is narrow (by @louisqli)
- fix: various visual editor and Suggesting bugfixes (by @louisqli)
- fix: various smaller bugfixes (by @louisqli)

## [2.1.0] - 2026-11-29

- feat: canvas visual editor, vastly improved performance with no file limits (by @louisqli)
- feat: AI proofreading (by @louisqli)
- feat: Problems tab (by @louisqli)
- feat: convert a picture to LaTeX, TikZ or Typst (by @louisqli)
- feat: math from words in the math search (by @louisqli)
- feat: one AI agent for every AI feature, through Claude Code, Codex, OpenCode or any ACP agent (by @louisqli)
- feat: Agent tab in a side panel (by @louisqli)
- feat: improved Spanish and Brazilian Portuguese translations (by @nicolobos77, @rodrigo-alessantos)
- feat: German website (by @louisqli)
- feat: page controls and fit width in the Typst preview bar (by @louisqli)
- feat: Ctrl+Shift+I opens Refine on the selected text (by @louisqli)
- feat: Refine sends an instruction it cannot do as a rewrite to the Agent tab (by @louisqli)
- feat: Ctrl+Shift+I with nothing selected writes new text at the cursor (by @louisqli)
- feat: Refine results in Editing mode show in place with Keep and Discard (by @louisqli)
- fix: TeX Live install and removal on Windows (by @louisqli)
- fix: removed the Select equation block button from the math toolbar (by @louisqli)
- fix: math from words switch moved under Proofread with AI (by @louisqli)
- fix: pictures pasted into another file or folder not found (by @louisqli)
- fix: various visual editor bugfixes (by @louisqli)
- fix: various smaller bugfixes (by @louisqli)

## [2.0.1] - 2026-11-15

- feat: Spanish interface language (by @nicolobos77)
- fix: Typst preview can be paused (by @louisqli)
- fix: guests see the host's main file and a running compile (by @louisqli)
- fix: visual editor cursor bugs (by @louisqli)
- fix: live mode engines stop when the folder closes (by @louisqli)
- fix: live mode sometimes jumps to the wrong position (by @louisqli)
- fix: improved live mode start up UI (by @louisqli)
- fix: visual editor table consistency (by @louisqli)
- fix: a file that turns unreadable on disk now asks before saving (by @louisqli)
- fix: significantly improved performance and memory usage (by @louisqli)

## [2.0.0] - 2026-11-10

- WARNING: 2.0.0 cannot collaborate with any clients on 1.x
- feat: TikZ and CeTZ editor (by @louisqli)
- feat: vastly expanded visual editor coverage, including support for beamer and niche classes (by @louisqli)
- feat: vastly improved LaTeX live mode with the new teleport engine (by @louisqli)
- feat: custom themes (by @louisqli)
- feat: keybind manager (by @louisqli)
- feat: removed the unsaved file indicator, since Texpile fully autosaves (by @louisqli)
- feat: Agent tab context ring (by @anarghya-das, @louisqli)
- feat: the Agent tab marks where the agent compacted the chat, with its summary (by @anarghya-das)
- fix: various minor UI changes (by @louisqli)

## [1.6.2] - 2026-10-24

- fix: LaTeX error log not parsing (by @louisqli)
- fix: glibc version issue on Linux (by @louisqli)

## [1.6.1] - 2026-10-22

- feat: invert page colors for live mode (by @louisqli)
- feat: absolute theme (by @louisqli)
- fix: intellisense false positive in beamer use theme (by @louisqli)
- fix: minor UI inconsistency (by @louisqli)

## [1.6.0] - 2026-10-21

- feat: IntelliSense for most CTAN packages and classes (by @louisqli)
- feat: edit math macros as LaTeX in the visual editor (by @louisqli)
- feat: wrapped list items line up under their text (by @louisqli)
- feat: visual editor search matches what the page shows (by @louisqli)
- feat: Preferences grouped into collapsible sections (by @louisqli)
- feat: removed the outdated tutorial (by @louisqli)
- fix: " switches to text in a LaTeX equation on any keyboard layout (by @hkarlsen06)
- fix: workspace files show when opening a file from macOS Finder (by @louisqli)
- fix: various smaller bugfixes (by @louisqli)

## [1.5.0] - 2026-10-13

- feat: snippets (by @louisqli)
- feat: optional built-in helpers such as auto fractions (by @louisqli)
- feat: improved math search in equations (Ctrl+Space in a math field) (by @louisqli)
- feat: Contents shows numbers from the last compile (LaTeX) (by @louisqli)
- feat: pinch to zoom in the PDF and preview (by @louisqli)
- fix: refined Brazilian Portuguese translation (by @ale4-dev)
- fix: various smaller bugfixes (by @louisqli)

## [1.4.1] - 2026-10-09

- fix: search bar overlapping (by @louisqli)
- fix: transparent mode lines not showing (by @louisqli)

## [1.4.0] - 2026-10-09

- feat: made interface cleaner (by @louisqli)
- feat: split editor (by @louisqli)
- feat: spell check in German, French, Spanish, Italian, Dutch, Portuguese (Brazil and Portugal) and Polish (by @louisqli)

## [1.3.1] - 2026-10-06

- fix: Shift+arrow selection and Ctrl+Home/End in the visual editor (by @louisqli)
- fix: Typst Universe templates open on Windows again (by @louisqli)
- fix: Typst tables with merged header cells now match the PDF, also after table edits (by @louisqli)
- fix: various smaller bugfixes (by @louisqli)

## [1.3.0] - 2026-10-04

- feat: more git support coverage (by @louisqli)
- feat: version history (by @louisqli)
- feat: push a repo to GitHub (by @louisqli)
- feat: cite papers by doi/name...etc (by @louisqli)
- feat: Typst Universe support for templates (by @louisqli)
- feat: One click Tinymist install (by @louisqli)
- feat: expanded Typst visual editor coverage (by @louisqli)
- feat: Advanced symbol picker (by @louisqli)
- fix: `\overline`, `\sqrt`, `\hat` and similar typed in the visual math editor put the caret inside them instead of after an empty box (by @hkarlsen06)
- feat: shift-enter in a display equation starts a new one of the same kind below it (by @hkarlsen06)
- feat: significantly improved visual math editing experience for LaTeX and Typst (by @louisqli)
- feat: Agent tab in the dock to work with Claude, Codex, Gemini, Copilot, OpenCode or a custom agent on your project (by @louisqli)
- feat: various QOL updates to spelling, grammar, bibliography checks and word count (by @louisqli)
- feat: save the live preview as a PDF, and source folds are remembered (by @louisqli)
- feat: removed the welcome screen, setup asks where each choice matters (by @louisqli)
- fix: various smaller UX/UI enhancements and bugfixes (by @louisqli)

## [1.2.0] - 2026-09-25

- feat: suggestion mode (by @louisqli)
- feat: side by side comments (by @louisqli)
- feat: collaboration tab in preferences (by @louisqli)
- feat: allow switching between distributions (by @louisqli)
- feat: right click an open tab to show right-click menu (by @louisqli)
- feat: control/command-shift-t reopens closed tab (by @louisqli)
- feat: justified text in the visual editor (Knuth-Plass line breaks and hyphenation) (by @louisqli)
- feat: transparent themes available (by @louisqli)
- feat: a welcome screen (by @louisqli)
- feat: Refine rewrites selected text with an AI agent already on your computer (by @louisqli)
- fix: version check before collaborations (by @louisqli)
- fix: up and down arrows keep their column in the visual editor (by @louisqli)
- fix: various visual editor improvements and bug fixes (by @louisqli)
- fix: improved dragging experience for visual editor (by @louisqli)
- fix: Ctrl+Z, Ctrl+Y and Ctrl+Shift+Z work when the text is not focused (by @louisqli)
- fix: live preview will not fall back to recompile when typing fast (by @louisqli)
- fix: visual editor now supports synctex jumping (by @louisqli)
- fix: `^` in the visual math editor no longer turns into `\^` on Nordic and German Macs after typing a backslash (by @hkarlsen06)
- fix: `\boxed` and black math in the visual editor are visible in dark themes (by @hkarlsen06)
- fix: various other minor issues (by @louisqli)

## [1.1.0] - 2026-09-10

- fix: Typst completion issues after a `.`
- fix: switching languages now reopens the workspace
- fix: enabled differential updates
- feat: LaTeX and Typst auto-close pairs such as `{}` and `` `' ``
- feat: recompile from scratch and clean auxiliary files for LaTeX
- feat: copying and pasting in the terminal via right-click and keybindings
- feat: the PDF preview refreshes automatically even when the document is compiled externally

## [1.0.2] - 2026-09-09

- fix: 1.0.1 portable build and installed windows build update issue.

## [1.0.1] - 2026-09-08

- feat: Brazilian Portuguese interface language by @ale4-dev
- feat: portable Windows build
- fix: #22
- fix: #23

## [1.0.0] - 2026-09-07

- fix: live mode is no longer marked experimental in the compile
- fix: improve memory usage
- fix: improved editing large documents in visual mode
- fix: fix visual mode displaying no elements on extreme verbatim environments
- fix: improved visual editing cursor handling
- fix: reduced height of pdf preview

## [1.0.0-rc.4] - 2026-09-04

- fix: MCP now give assistant tools to fix issues regarding comments when editing files
- fix: a comment whose surrounding words changed shows a Check placement badge instead of silently sitting on another copy of its sentence
- feat: Ctrl+T (Cmd+T on macOS) opens the file picker, and the palette's file rows show the explorer's icons
- fix: Ctrl+W closes a tab whose file could not be loaded, such as one deleted on disk
- fix: UI freeze in cold start
- fix: improve contrast in all themes

## [1.0.0-rc.3] - 2026-09-03

- fix: various improvements to align with Apple's design guidances on macOS
- fix: various UI improvements
- feat: a lot more theme (check it out at File > Preferences)

## [1.0.0-rc.2] - 2026-09-01

- fix: link not showing on click
- fix: UI inconsistency
- fix: search bar does not auto-focus

## [1.0.0-rc.1] - 2026-09-01

- feat: guest able to join a shared session from the browser (join.texpile.com)
- feat: open a single file (.tex, .typ ...etc)
- fix: various fixes and improvements to LaTeX live preview
- fix: various improvements to the visual editor
- fix: various improvement to .bib editor
- fix: faster startup and various performance optimizations

## [0.17.1] - 2026-08-19

- feat: Typst tables in the visual editor: merge and split cells, and drag to resize columns
- feat: Typst completions, hover help, and live error underlines for guests in a shared session, with no Typst tools installed on their machine
- fix: accepting a Typst completion could leave the cursor before the inserted word
- fix: LaTeX and Markdown tables no longer show a column resize handle that could not be saved
- fix: removed the legacy window size warning

## [0.17.0] - 2026-08-15

- feat: Typst support: visual editor, tinymist live preview, and click-to-jump sync in both directions
- feat: visual Markdown editing
- feat: review comments on LaTeX, Markdown and Typst documents, also in shared sessions
- feat: Zotero citation integration: insert citations from the right-click menu or command palette, with a toggle in the new Integrations preferences tab
- feat: undo/redo for file tree operations
- feat: project build settings now live in .texpile/config.json inside the workspace and migrate automatically from 0.16.1
- feat: many UI enhancements
- fix: many collaboration, editor, and preview stability fixes

## [0.16.1] - 2026-08-02

- feat: the editor remembers where you left off in each file, across tab switches and restarts
- feat: toolbars fold into a "..." when the window is narrow, instead of putting buttons out of reach
- fix: math symbols insert reliably from the toolbar, and equations no longer steal the cursor

## [0.16.0] - 2026-07-31

- feat: a command palette on Ctrl+K (Cmd+K on macOS) to open a file, compile, and run editor actions without leaving the keyboard. The file name in the middle of the title bar opens it too
- feat: Vim and Emacs keybindings for the source editor, chosen in Preferences
- feat: multiple cursors in the source editor: Ctrl+Alt+Up and Ctrl+Alt+Down add a cursor, Ctrl+D selects the next occurrence
- feat: the window title bar is now part of the app, putting the menus, the file name, and the window buttons on one row; the menus fold into a single button as the window narrows. macOS keeps its native menu bar and traffic lights
- feat: connect Claude and other AI assistants to the editor over MCP, set up from Preferences
- feat: large documents open, scroll, and type faster
- feat: on Windows and Linux the window buttons are drawn by the system, so hovering Maximise on Windows 11 offers the snap layouts
- fix: live mode no longer showed a blank grey page for any document that picks its font with fontspec. A family name containing a space, such as Times New Roman, made the page unreadable to the preview; this affected every language, English included
- fix: Hebrew and Arabic render in live mode, reading right to left, with Arabic letters joined
- fix: Greek, Cyrillic, and Japanese, Chinese, and Korean text render in live mode, including fonts taken from a TrueType collection
- fix: live mode reports compile errors in the Problems panel. A document that still produced pages could fail silently, with nothing anywhere to say why
- fix: typing in a right-to-left document no longer recompiles on every keystroke
- fix: the macOS menu bar was missing every menu but Edit, and Window and Help were left in English
- fix: in a shared session the PDF preview no longer stops working partway through
- fix: guests in a shared session have the menus, with the actions a guest cannot perform left out
- fix: the file explorer refreshes when you open another folder from within a workspace
- fix: two compiles can no longer run at once and overwrite each other's output
- fix: compiling no longer opens an empty terminal alongside the compile output

## [0.15.0] - 2026-07-22

- feat: experimental shared sessions for real time collaboration. Share a folder with a code from the home screen, no account needed, end to end encrypted so the relay server only forwards data it cannot read. Guests co-edit in both the visual and source editors, see where others are editing, and watch the host's compiled PDF and compile problems live
- feat: work in several windows, with File > New Window and Open Folder in New Window; relaunching reopens every window on its last open file
- feat: the app and the website are available in Simplified Chinese, Traditional Chinese, and German, picked in Preferences
- feat: open files appear as tabs above the editor, and your open tabs come back when you reopen the folder
- feat: the file explorer gains multi-select and drag and drop: select several files with Ctrl and Shift, drop files and folders in from your system's file manager, and paste images or copied files with Ctrl+V

## [0.14.3] - 2026-07-18

- fix: the What's new, update, and Preferences windows scroll long content instead of pushing their buttons off screen, and Esc closes them
- fix: arrow keys no longer open autocomplete while moving the cursor
- feat: automatic update notices wait until a release is 3 hours old; a manual check from the menu shows it right away
- feat: the keyboard shortcuts window lists the source editor keys (go to definition, suggestions, math preview)

## [0.14.2] - 2026-07-18

- feat: spell check works in the source editor, checking prose but not commands, math, or comments
- feat: autocomplete knows package and class names, per-package options and key-values, and bib entry types
- feat: autocomplete suggests labels with their numbers, your macros, and glossary entries from every file in the project
- feat: go-to-definition and hover work across files, and citation suggestions are searchable
- feat: accepting a macro that takes an argument reopens the suggestions for that argument
- feat: the math preview renders your own macros and can be dismissed with a click or Esc, with a Preferences toggle
- fix: compile problems are read more accurately from MikTeX, pdfTeX, and dvipdfmx logs, and squiggles land on the exact token
- feat: bibliography warnings jump to the entry in the .bib file
- fix: reading the compile log no longer stalls the app on large documents
- feat: reopening the last workspace also restores the last open file
- feat: live mode renders exact pages at rest, and large documents only paint the pages in view
- feat: live mode covers footnotes, beamer slides, tables inside floats, CJK text, and classic math fonts
- fix: steadier typing in live mode, with fewer misplaced or drifting edits
- fix: the Linux deb launches on Ubuntu 24.04 and newer
- fix: the app icon appears in the Ubuntu launcher, and the Linux dock says Texpile instead of Texpile-desktop

## [0.14.1] - 2026-07-17

- fix: the source editor's line numbers sit between the warning and fold columns, so they no longer have a gap beside them
- fix: double-clicking a line number or a fold arrow no longer selects it

## [0.14.0] - 2026-07-16

- feat: the source editor gets a table inserter and a math symbol palette
- feat: autocomplete completes more macros and opens with a single backslash
- feat: a new .tex in source mode offers a document skeleton you can take with Tab
- feat: the terminal can shrink to the editor width
- fix: File > New waits for you to name the file instead of creating untitled.tex before you can type
- fix: switching files no longer flashes a placeholder before the editor appears
- fix: the math symbol palette no longer disappears when switching between symbol groups
- fix: the line number column keeps a steady width

## [0.13.2] - 2026-07-15

- feat: the What's New window shows the current release series on new installs and upgrades from older versions

## [0.13.1] - 2026-07-15

- fix: applying a highlight or text color to selected text froze the app
- feat: updates now download and install from inside the app

## [0.13.0] - 2026-07-14

- feat: added live mode, allowing real-time preview of LuaLaTeX compilation
- feat: various minor improvements to the user experience
