# VWT word set: file format and behaviour

Short reference for people and AI assistants that create or edit word set files for VWT (Vocabulary Words Trainer).  
Language: **English** | [Українська](SET-FORMAT.uk.md)

## The file

- Plain text, **UTF-8** (a BOM is accepted), file name `<name>.txt`, at most **64 KB**.
- Line 1 (after the optional `#` lines): the codes of the two languages, **first** = the language that is learned, **second** = the translation: `nl;en`.
- Lines 2…: one pair per line: `word;translation`.
- Separator: a **tab** or a **semicolon**; the first line decides (a tab wins if both are there). The same separator is used in the whole file. A word must not contain the separator.
- Empty lines are skipped. Extra columns are ignored. A line with an empty word or translation is skipped. Cells may be in `"quotes"`.
- Lines that start with `#` are comments; `# key: value` is information about the set. Known keys:
  - `# path: nl-en/A2/Topic` - the folder in the library (`/` divides the levels; at most 4 levels, 40 characters each). The only key the program uses.
- The **name** of the set is the file name without `.txt` (at most 80 characters); there is no tag for it. A `# name:` line is ignored.
- Other keys are ignored. Because of this a **word line must not start with `#`**.
- Use lower-case ISO 639 codes for the languages (`nl`, `en`, `uk`, `de`): the program shows them by name (Dutch, English) and chooses the speech voice by the code.
- Size: **30 pairs is recommended** (a good length for one learning session); fewer than 8 is too few for Word Pairs (it plays 4 to 10 pairs at once); at most **50** by default (the user can raise the limit in the settings; a larger file is refused, not cut).

```
# path: nl-en/A2/Animals
nl;en
hond;dog
kat;cat
paard;horse
```

## Where the set goes in the library, and its name

One source for each fact; nothing is taken from anywhere else:

| Fact | Source | Without it |
|---|---|---|
| Name of the set | the file name without `.txt` | (a file always has a name) |
| Folder in the library | `# path:` in the file | the root of the library |
| Languages | line 1 of the file | (required) |

- The folders where the file lay on the disk (a folder or a ZIP) are **not** used: the browser does not give a reliable path, and the file tells its place itself.
- A **folder chosen by the user** in the program (Move to…) is the only thing that overrides `# path:`.
- The library is stored in the browser as data, not as file text. When the user moves or renames a set in the program, the stored folder and name change, and the **export** writes the current `# path:` and the current name as the file name. So an exported file always agrees with the library.
- The top level of a path should be the language pair `<a>-<b>` (shown as «Dutch → English»). The program shows the folder as it is written.

## Recommended names and paths

- **Path:** `<pair>/<LEVEL>/<Topic>[/<Subtopic>]`, for example `nl-en/B1/Reizen`. The pair is two lower-case language codes; the level is `A1`-`C2` and may be left out; the topic is a short noun in the learned language, capitalised; at most 4 levels, 40 characters each, no `/`.
- **File name:** self-explanatory, because it is shown alone (Recent, the set block): `<Topic> <LEVEL> <NN>`, for example `Reizen B1 01` (about 30 pairs per part). It must be unique in its folder.
- **Export:** many sets: a ZIP with the folders of the library and `<name>.txt`. One set: `<name>.txt`. Every file gets `# path:` when the set has a folder.

## What the program does with the file

- **One file** opens at once. **Several files, a folder or a ZIP** first show a preview: new / replaces / already there / skipped (not a word set).
- **Identity.** Two files are *the same* if the name and the content are the same (nothing to do). A file *replaces* a set in place if it has the same folder and name (not case sensitive) or the same file name. Otherwise it is *new*.
- **Replace** keeps the records, the switched-off words and the place in the games for the words that are still in the file; the place starts from the beginning when the number of pairs changed. Words are compared as pairs.
- **Built-in sets** are the files of `sets/` (listed in `sets/index.json`, made by `tools/make-sets-index.mjs`). They carry `# path:`. When a built-in file changes, the set is updated when it is opened; a name or folder set by the user is kept.
- **Kept per set and per game** (Word Cards, Word Choice, Word Pairs, Word Rows): the place, the records, the series of right answers, the switched-off words. They are lost when the set is deleted.
- **Export** writes a set as a `.txt` file (many sets: a ZIP) with `# path:` (the name is the file name), so a library can be moved to another device and comes back in the same folders.
- Everything is stored in the browser (`localStorage`); nothing is sent anywhere.

## Checklist for generated files

1. First line `xx;yy` with real language codes; separator the same in all lines.
2. One pair per line, no empty cells, no `#` at the start of a word.
3. `# path:` (optional) starts with the pair `xx-yy`, then level and topic (for example `nl-en/B1/Travel`); without it the set goes to the root of the library.
4. Unique pairs, about 30 per file, never more than 50; split a long list into several files with numbered file names (`Topic B1 01`, `Topic B1 02`).
