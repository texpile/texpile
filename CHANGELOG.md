# Changelog

Release notes for Texpile Desktop. Add notes under `## [Unreleased]` as you work; run
`pnpm --filter texpile-editor release <patch|minor|major>` to cut a dated, numbered release.

## [Unreleased]

- feat: open an Overleaf project and edit it live with people on Overleaf (by @louisqli)
- feat: Overleaf comments and tracked changes in both directions (by @louisqli)
- fix: suggesting offered on Overleaf servers that cannot keep suggestions (by @louisqli)
- feat: compile an Overleaf project on Overleaf (by @louisqli)
- feat: joining a session opens the shared folder on this computer (by @louisqli)
- feat: Viewing mode in the edit mode menu (by @louisqli)
- feat: in Suggesting an agent's edits to your folder land as suggestions (by @louisqli)
- feat: scratch pad in the sidebar (by @louisqli)
- feat: double click on a picture to crop it (by @louisqli)
- feat: layout menu on a picture to set it in the text, as a figure or side by side (by @louisqli)
- fix: typst figures in contents holding the next section (by @louisqli)
- fix: contents folding too fast to see (by @louisqli)
- feat: close button on the PDF preview (by @louisqli)
- feat: PDF preview remembers its zoom and keeps fit width (by @louisqli)
- feat: window size and position restored on launch (by @louisqli)
- feat: arguments for latexindent in Preferences (by @louisqli)
- feat: tinymist settings in Preferences (by @louisqli)
- fix: visual editor hyphenation off by default (by @louisqli)
- fix: suggestion in a Markdown table code span covering the whole span after reopening (by @louisqli)
- fix: suggestion in a Markdown table code span with a pipe drawn short while typing (by @louisqli)
- fix: suggestions in an Overleaf project not marked until you stop typing (by @louisqli)
- fix: a suggestion inside a code block drawn as a second copy of the block (by @louisqli)
- fix: visual editor showing a sideways scrollbar with nothing to scroll (by @louisqli)
- fix: comment cards missing in the visual editor after editing in source (by @louisqli)
- fix: AI proofreading replacing curly apostrophes with straight ones (by @louisqli)
- fix: cursor landing outside a new `\ket` in math (by @louisqli)
- fix: editing math with `\ket` or `\bra` writing `\mathinner` into the file (by @louisqli)
- fix: LaTeX popup staying open after opening a figure (by @louisqli)
- fix: TikZ figure caption not editable in the visual editor (by @louisqli)
- fix: TikZ figures drawn smaller than the text in the visual editor (by @louisqli)
- fix: verbatim code highlighted like Markdown in the visual editor (by @louisqli)
- fix: deleting a selected line of a multi-line equation doing nothing (by @louisqli)
- fix: Delete at the end of a multi-line equation erasing its last line (by @louisqli)
- fix: Backspace after the first symbol of a formula doing nothing (by @louisqli)
- fix: live preview failing with EPERM in OneDrive folders (by @louisqli)
- fix: selected math in the Agent panel not highlighted (by @louisqli)
- fix: accepted AI suggestions writing math as literal `$` text (by @louisqli)
- fix: math selection drawn as overlapping blocks (by @louisqli)
- fix: Tab leaving a math command such as `\int` as raw text (by @louisqli)
- fix: clicking out of a formula dropping the command being typed (by @louisqli)
- fix: math command list drawn far above the cursor (by @louisqli)
- fix: block handle not selecting a formula while editing it (by @louisqli)
- fix: dragging over a subscript selecting more than the subscript (by @louisqli)
- fix: page not scrolling while dragging a block by its handle (by @louisqli)
- fix: Backspace not deleting a fully selected table (by @louisqli)
- fix: bottom of tall equations cut off in the visual editor (by @louisqli)
- fix: equation lines with fractions drawn too close together (by @louisqli)
- fix: copying a whole multi-line equation joining its lines (by @louisqli)
- fix: guests seeing missing image and bibliography errors for files the project has (by @louisqli)
- fix: a long file in the folder freezing the window for a moment (by @louisqli)
- fix: page not scrolling while dragging selected text to the top or bottom edge (by @louisqli)
- fix: mouse wheel not scrolling while dragging selected text (by @louisqli)
- fix: dragged text previewed with its LaTeX source (by @louisqli)
- fix: text dragged out of a table cell not moving (by @louisqli)
- fix: selection stuck inside a formula when dragging out of it (by @louisqli)
- fix: selection stuck in a table cell when dragging out of the table (by @louisqli)
- fix: a drag selection taking only part of a table (by @louisqli)
- fix: gaps in the selection between paragraphs, equations and table cells (by @louisqli)
- fix: list bullets and numbers missing in table cells in the visual editor (by @louisqli)
- fix: double vertical rules and trimmed `\cmidrule` lines in tables (by @louisqli)
- fix: `\rowcolor` and `\cellcolor` not shown in tables (by @louisqli)
- fix: color chips doubling the height of their line (by @louisqli)
- fix: table floats with `threeparttable` drawn as a theorem (by @louisqli)
- fix: Typst table header and footer cells placed wrong or missing (by @louisqli)
- fix: Typst table `align: center + horizon` ignored (by @louisqli)
- fix: `adjustbox` content not shown in the visual editor (by @louisqli)
- fix: table inside `adjustbox` drawn as code in the visual editor (by @louisqli)
- fix: no room for the cursor before or after a box at the start or end of a document (by @louisqli)
- fix: selection spilling over box frames in the visual editor (by @louisqli)
- fix: cursor drawn over the head of an empty proof (by @louisqli)
- fix: new proof drawn as a box until the file is reopened (by @louisqli)
- fix: `adjustbox` and `minipage` drawn as labeled boxes in the visual editor (by @louisqli)
- fix: picture with a `\captionof` caption drawn as code in the visual editor (by @louisqli)
- fix: picture inside a LaTeX chip drawn over the block above it (by @louisqli)
- fix: picture in the middle of a sentence drawn on its own line (by @louisqli)
- fix: picture without a figure drawn centered instead of at the left (by @louisqli)
- fix: picture in a centered group drawn at full width (by @louisqli)
- fix: `\captionof{table}` caption drawn as code (by @louisqli)
- fix: clicking in the margin beside a block not clearing the selection (by @louisqli)
- fix: custom macro with a small `\hspace` drawn on two lines in the visual editor (by @louisqli)
- fix: custom run-in heading macro with a `\vspace` shown as code in the visual editor (by @louisqli)
- fix: Sync to PDF highlighting the wrong place (by @louisqli)
- fix: heading labels drawn on a line of their own in the visual editor (by @louisqli)
- fix: editing a heading adding a blank line above it (by @louisqli)
- fix: empty display formula drawing two frames when selected (by @louisqli)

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
