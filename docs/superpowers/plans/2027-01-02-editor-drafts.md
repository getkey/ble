# Editor Drafts Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep many level drafts on the device, each knowing its origin, so that opening a level never replaces another.

**Architecture:** `src/drafts/storage.ts` keeps drafts (IndexedDB, or localStorage). `src/drafts/library.ts` ties one editor store to it: autosave, opening, listing. Components and the host reach the library through a context.

**Tech Stack:** TypeScript, Redux Toolkit, React 19, IndexedDB without a library, vitest.

**Spec:** `docs/superpowers/specs/2027-01-02-editor-drafts-design.md`

## Global Constraints

- No new runtime dependency. Every label in all nine languages, unused ones removed.
- Only valid levels are saved; the last valid save is kept otherwise.
- Nothing is pushed to `master`.

## Review Focus

1. Switching drafts within the autosave delay: the last edit is saved to the draft it was made in (Task 2).
2. The tab closes before IndexedDB finishes: the edit is there at the next start (Task 2).
3. IndexedDB refused (private windows, frames): drafts still work (Task 1).
4. An upload finishing after an edit or a switch: the right draft gets the origin, and isn't called unchanged (Task 2).
5. A stored level that can't be read: the editor still starts, and the draft stays in the list (Task 2).

### Task 1: Storage

**Files:** Create `src/drafts/storage.ts`, `src/drafts/storage.test.ts`

**Produces:** `LevelDraft = { id: string; name: string; updatedAt: number; origin: string | null; uploaded: boolean }`;
`DraftStorage = { list(): Promise<LevelDraft[]>; load(id): Promise<unknown>; save(draft, level?): Promise<void>; remove(id): Promise<void> }`
(list: newest first; save without a level changes the information only); `openDraftStorage(): Promise<DraftStorage>`; `createLocalDraftStorage(): DraftStorage`.

- [ ] Test both kinds: saved drafts are listed newest first, loaded, changed without their level, removed; a browser refusing IndexedDB gets the localStorage one
- [ ] Implement, run, commit

### Task 2: Library

**Files:** Create `src/drafts/library.ts`, `src/drafts/library.test.ts`; modify `src/store/index.ts` (autosave and loading the saved level move out), `src/store/store.test.ts`

**Produces:** `openDraftLibrary(storage, store): Promise<DraftLibrary>` with `current(): LevelDraft`, `subscribe(fn)`,
`list()`, `levelOf(id)`, `open(id)`, `openLevel(raw, origin): boolean`, `openFromHost(raw, origin): Promise<'opened' | 'resumed' | 'invalid'>`,
`create()`, `duplicate(id)`, `remove(id)`, `flush()`, `hostDraft()`.

- [ ] Tests for each behaviour in the spec and each Review Focus line
- [ ] Implement, run, commit

### Task 3: Interface and host

**Files:** Create `src/components/DraftsDialog.tsx`, `src/components/LevelPicture.tsx`, `src/hooks/useDrafts.ts`, `src/hooks/useInitialLevel.ts(+test)`; modify `Root.tsx`, `TopBar.tsx`, `useLevelFile.ts`, `useHost.ts`, `index.tsx`, `editor.ts`, icons, locales, `renderInEditor.tsx`

- [ ] Tests: list, open, duplicate, delete; import opens a draft; Test and Upload give the origin; resuming offers to start over
- [ ] Implement, run, commit; check in a browser on desktop and phone sizes

### Task 4: Game (GitLab `editor-drafts`, on `campaign-cheating`)

**Files:** `apps/game/src/screens/Editor.tsx`, `apps/game/src/screens/Play.tsx`, `apps/game/src/store.ts`, `apps/game/src/components/UploadModal.tsx`, locales

- [ ] Origins `level:`, `campaign:`, `builtin:`; a draft of another origin unlocks nothing
- [ ] Upload dialog by origin, with the leaderboard warning; `uploadedAs` after an upload
- [ ] Typecheck and tests, then a playthrough in a browser
