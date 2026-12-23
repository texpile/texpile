---
nav: Pandoc
description: Convert LaTeX, Typst and Markdown files to Word and other formats with Pandoc.
order: 4
---

# Convert files with Pandoc

Texpile converts a file to another format with [Pandoc](https://pandoc.org/installing.html), a free program you install yourself. Right-click a file in the file tree › **Convert To**, or use `File › Convert To` for the main file.

| File   | Converts to                 |
| ------ | --------------------------- |
| `.tex` | Word, Markdown, HTML, Typst |
| `.typ` | Word, Markdown              |
| `.md`  | Word, HTML, LaTeX, Typst    |

The result is always a new file in the same folder. If `paper.docx` is there already, the new one is `paper1.docx`.

Citations, equations, tables, pictures and figure numbers come along. Page layout does not, and neither do drawings made with TikZ or CeTZ. In a file converted from LaTeX, `\eqref` shows the label of the equation in place of its number, except in Typst.

**Pandoc** in `Preferences › Integrations` shows the version Texpile found. Its switch shows or hides **Convert To** and is on by default.
