# VWT word set: file format and behaviour

Short reference for people and AI assistants that create or edit word set files for VWT (Vocabulary Words Trainer).  
Language: **English** | [Українська](SET-FORMAT.uk.md)

## The file

- Plain text, **UTF-8** (a BOM is accepted), file name `<title>.txt`, at most **64 KB**.
- Line 1 (after the optional `#` lines): the codes of the two languages, **first** = the language that is learned, **second** = the translation: `nl;en`.
- Lines 2…: one pair per line: `word;translation`.
- Separator: a **tab** or a **semicolon**; the first line decides (a tab wins if both are there). The same separator is used in the whole file. A word must not contain the separator.
- Empty lines are skipped. Extra columns are ignored. A line with an empty word or translation is skipped. Cells may be in `"quotes"`.
- Lines that start with `#` are comments; `# key: value` is information about the set. Known keys:
  - `# path: nl-en/A2/Topic` - the folder in the library (`/` divides the levels; at most 4 levels, 40 characters each).
  - `# name: Topic A2 01` - the name shown (at most 80 characters); without it the name is the file name without `.txt`.
- Other keys are ignored. Because of this a **word line must not start with `#`**.
- Use lower-case ISO 639 codes for the languages (`nl`, `en`, `uk`, `de`): the program shows them by name (Dutch, English) and chooses the speech voice by the code.
- Size: **30 pairs is recommended** (a good length for one learning session); fewer than 8 is too few for Word Pairs (it plays 4 to 10 pairs at once); at most **50** by default (the user can raise the limit in the settings; a larger file is refused, not cut).

```
# path: nl-en/A2/Animals
# name: Animals A2 01
nl;en
hond;dog
kat;cat
paard;horse
```

## Where the set goes in the library

The first rule that gives a folder wins:

1. The folder chosen by the user in the program (Move to…).
2. `# path:` in the file.
3. The folders where the file lay when it was loaded (a folder or a ZIP archive keeps its folders; the repository folder `sets/` is flat).
4. The folder of the language pair from line 1: `nl-en` (shown as «Dutch → English»).

The name of the file does **not** decide the folder. A path that starts with the first language only (`nl/A2/Topic`) is changed to `nl-en/A2/Topic`. The top level of a path should be the language pair `<a>-<b>`.

## Path and name: one source each

Everything is optional. Each fact is written in one place only, from general to detail:

| Fact | Where it is written | Example |
|---|---|---|
| Languages | line 1 of the file | `nl;en` -> folder `nl-en` |
| Level and topic | the **path** | `B1/Reizen` |
| Detail inside the topic | the **name** | `01`, `Vliegveld` |

- **Path:** `<pair>/<LEVEL>/<Topic>[/<Subtopic>]`, for example `nl-en/B1/Reizen`. The pair is two lower-case language codes; the level is `A1`-`C2` and may be left out; the topic is a short noun in the learned language, capitalised; at most 4 levels, 40 characters each, no `/`.
- **Name:** the part of the topic: a two-digit number (`01`, `02`, about 30 pairs per part) or a subtopic. The name does not repeat the topic or the level. It must be unique in its folder.
- **No tags needed:** a file that lies in folders (a folder or ZIP loaded into the program) takes the path from them, and the file name `01.txt` is the name. `# path:` and `# name:` only override this. Loading never changes a name.
- **Shown title:** outside its folder (Recent, the set block, the menu) a set is shown as `Topic · name` (`Reizen · 01`); a name that already starts with the topic (`Reizen B1 01`) is shown as it is.
- **Export:** many sets: a ZIP with the folders of the library and `<name>.txt`. One set: the file `<Topic> <name>.txt` (`Reizen 01.txt`). The files get `# path:` and `# name:`.

## What the program does with the file

- **One file** opens at once. **Several files, a folder or a ZIP** first show a preview: new / replaces / already there / skipped (not a word set).
- **Identity.** Two files are *the same* if the title and the content are the same (nothing to do). A file *replaces* a set in place if it has the same folder and name (not case sensitive) or the same file title. Otherwise it is *new*.
- **Replace** keeps the records, the switched-off words and the place in the games for the words that are still in the file; the place starts from the beginning when the number of pairs changed. Words are compared as pairs.
- **Built-in sets** are the files of `sets/` (listed in `sets/index.json`, made by `tools/make-sets-index.mjs`). They carry `# path:`. When a built-in file changes, the set is updated when it is opened; a name or folder set by the user is kept.
- **Kept per set and per game** (Word Cards, Word Choice, Word Pairs, Word Rows): the place, the records, the series of right answers, the switched-off words. They are lost when the set is deleted.
- **Export** writes a set as a `.txt` file (many sets: a ZIP) with `# path:` and `# name:`, so a library can be moved to another device and comes back in the same folders.
- Everything is stored in the browser (`localStorage`); nothing is sent anywhere.

## Checklist for generated files

1. First line `xx;yy` with real language codes; separator the same in all lines.
2. One pair per line, no empty cells, no `#` at the start of a word.
3. `# path:` starts with the pair `xx-yy`, then level and topic (for example `nl-en/B1/Travel`).
4. Unique pairs, about 30 per file, never more than 50; split a long list into several files with numbered names (`Topic B1 01`, `Topic B1 02`).
