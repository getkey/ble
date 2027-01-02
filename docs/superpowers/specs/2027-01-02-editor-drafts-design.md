# Editor drafts

Approved by Julien on 2027-01-02.

## Why

The editor holds one level per browser. Opening another replaces it after a question, and undo can't bring it back. It
also forgets where a level came from, so the game guesses by name which uploaded level to replace; replacing the wrong
one overwrites that level and deletes its runs.

## Goals

- Opening a level, a campaign level or a file never replaces another level, and asks nothing.
- Several levels can be worked on at once: a list with a picture, the name and the last edit of each.
- A draft knows its origin, so Upload offers the right level, and a campaign level's unlock survives a reload.

It fails if a level someone made before this is lost, or if an edit is lost when the tab closes.

## Not goals

Drafts on accounts, syncing between devices or tabs, folders, old versions of a draft.

## Approaches

| Approach | Good | Bad |
| --- | --- | --- |
| Many drafts on the device (chosen) | Works logged out, no server cost | Gone with the browser's data; bombhopper.io, Poki and the standalone editor each have their own |
| Drafts on accounts | On every device | Login, storage, edits from two devices |
| One level, plus "save as" | Least work | Still asks, still easy to lose a level |

## Behaviour

- **A draft is kept from its first change.** A level only opened leaves no trace.
- **Drafts list**: a folder button in the top bar. Newest edit first. Open, duplicate, delete (asks first), New level
  (an empty one). The open draft is marked. A duplicate is a new level: it has no origin.
- **Opening from the game** with an origin: the last edited draft of that origin opens again, and a message offers to
  start over, which opens the original as another draft (the old one stays). A draft not changed since it was uploaded
  has nothing to resume: the uploaded level opens, in that same draft.
- **Import** opens the file as a draft of its own. **Clear** stays as it is: undoable, in the open draft.
- **Undo** is per visit to a draft: switching drafts forgets it.
- **The level saved before this** becomes the first draft. The old copy stays in localStorage, unused, for a rollback.
- **Start**: the draft edited or opened last; the default level if there is none.
- **Upload dialog (game)**: preselects the draft's own uploaded level, else "new level", never by name. Another level can
  still be picked by hand (levels saved before this have no origin). It warns that replacing clears the leaderboard.
  After an upload the draft's origin is the uploaded level.
- **Campaign (game)**: the origin says which campaign level a draft changes; winning its test unlocks the next one.

## How

- IndexedDB, because one level can be 4.2 MB and localStorage holds about 5 MB. Information and levels in two stores, so
  the list doesn't read every level. Where IndexedDB is refused, localStorage.
- IndexedDB may not finish when a tab closes: the last edits are also written to localStorage then, and taken over at
  the next start.
- The origin is a string the host chooses and the editor doesn't read: `level:<id>`, `campaign:<key>`, `builtin:<key>`.
- Host interface: `initialLevelOrigin` in; `onTest(level, draft)` and `onUpload(level, draft)` out, with
  `draft = { origin, uploadedAs(origin) }`.
- In the code, "draft" already means the shape being drawn (`editor.draft`): the new things are called `LevelDraft`.
