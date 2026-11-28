---
description: The Problems tab lists build errors and warnings, spelling, grammar, style and reference problems in the open file and the whole document, and takes you to the line.
order: 3
---

# Problems

The Problems tab in the bottom panel lists what needs fixing, with the file and line. Click a row to jump there.

![The Problems panel listing the warnings from a compile, with the PDF beside the editor](../../landing/src/lib/assets/showcase/app/problems-panel.png)

- **This file** lists the problems in the open file. **Project** lists them across the main file and every file it brings in. Project checks need a main file, and **Set {file} as main file** picks the open one.
- The buttons at the top show and hide each kind: Errors, Warnings, Spelling, Grammar, Style and References. **Boxes** shows once a compile reports an overfull or underfull box.
- Errors and Warnings come from the last build. **bib** marks a bibliography message. A bibliography warning that names an entry jumps to that entry in the `.bib` file. For Typst, the rows update as you type while **Preview** is on.
- References lists a `\ref` with no label, an acronym or glossary term with no definition, and a `.bib` entry, figure or table that is never cited or referenced. Style lists a TODO comment or a note such as `\todo` left in the text, a defined term that is never used, and a term written two ways, such as dataset and data set.
- Hover a row for its buttons. **Fix** makes the change the row names, **Fix with agent** asks the [AI agent](../ai-assistant/agent-panel.md) to fix it, and **Ignore** hides the row.
- **Proofread with AI**, the button at the right, runs **Proofread this file** or **Proofread project**. See [Proofread with AI](../spell-check.md#proofread-with-ai).
- The panel stays closed after a compile. The counts of errors, warnings and reference problems show next to Compile, and clicking them opens the panel.
