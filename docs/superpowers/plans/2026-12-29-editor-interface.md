# New Level Editor Interface Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the editor's white bars and side panel by one row of tools, a separate choice of material, and a bar at the bottom for the selection, on desktop and on phones.

**Architecture:** The store gets a `tool` and a `material` in place of `addType`; `EditorMode` stays as the low-level state of the canvas and follows from the tool. The DOM is a top bar, a stage (canvas with panels over it) and, on upright phones, a row of tools under it; the layout follows the measured size of `.ble-editor`. Canvas pointer rules live in `useEditorInteractions`, and everything they decide is a thunk or reducer that can be tested without a canvas.

**Tech Stack:** React 19, Redux Toolkit, history-adapter, @pixi/react 9, Emotion, i18next, vitest.

**Spec:** `docs/superpowers/specs/2026-12-29-editor-interface-design.md`

## Global Constraints

- `Editor`'s props don't change. No new dependency.
- Every new label in all nine languages; unused labels are removed (`i18n.test.ts` checks both).
- Tools and materials are radio groups with names and arrow keys.
- Layout by the editor's own size: desktop from 960x560; upright below 960 wide; sideways below 560 tall.
- Touch: buttons at least 40 px, corners react within 22 px, nearest wins. Interface mirrored in Arabic (`inset-inline-*`), level not.
- Without a grid, a click uses 60 and Duplicate moves by 20.
- Every change is one undo step, also on several objects.
- Nothing is pushed to `master`.

## Review Focus

1. A second finger landing while the first is drawing or placing: nothing is added, the view pinches (Task 5).
2. Picking a tool by letter while Space is held or a drag is running: the editor doesn't get stuck in pan or in a tool that isn't shown (Tasks 1, 5).
3. Typing b, d, t or p in the level name, a text, or the shots strip never changes tool (Task 5).
4. A polygon that is part of a mixed selection with a circle when Paint is applied: circles are left alone, never broken (Task 2).
5. The clipboard refused (Poki's frame): Copy, Cut and Paste say so, and Cut removes nothing (Task 2).

## Files

| File | Responsibility |
| --- | --- |
| `src/types/tool.ts` | `Tool`, `Material`, lists, `addTypeFor` |
| `src/store/shapes.ts` | thunks: `pickTool`, `addShape`, `duplicateSelection`, `fitLevel`, `startAddingCorners`, `cancelDrawing` |
| `src/store/{editorSlice,levelSlice,actions,drawing,clipboard}.ts` | state and reducers |
| `src/hooks/useLayout.ts` | `Layout` context measured from the root |
| `src/hooks/useLevelFile.ts` | import, export, test, upload (from `LoadSave`) |
| `src/components/ui.tsx`, `icons.tsx`, `Menu.tsx`, `Dialog.tsx` | shared look, icons, popup menu (from `MagazineParam`), dialog |
| `src/components/{TopBar,EditorMenu,LevelSettings,Shortcuts,ToolRail,MaterialPicker,GridControls}.tsx` | step 1 of the spec |
| `src/components/{SelectionBar,MoreOptions,DrawingBar,Choice}.tsx` | step 2 of the spec |
| `src/hooks/useEditorInteractions.ts`, `src/hooks/touch.ts` | pointer and key rules; pure helpers for touch |

Removed: `MenuBar`, `ToolBar`, `ModeBar` (and test), `AddTypeMenu`, `LoadSave`, `ClearButton`, `HomeButton`, `ParamsBox`, `Box`, `VerticesParam`, `StaticParam`, `DangerButton`, `ButtonReset`.

---

### Task 1: Tool and material in the store

**Files:** Create `src/types/tool.ts`, `src/store/shapes.ts`, `src/store/shapes.test.ts`. Modify `editorSlice.ts`, `actions.ts`, `drawing.ts`, `selectors.ts`, `geometry.ts`, `store.test.ts`.

**Interfaces (produces):**
- `enum Tool { select, block, shape, circle, hoppi, door, text }`; `type Material = BlockType | 'paint'`; `MATERIALS: Material[]` in the order Normal, Ice, Bouncy, Breakable, Fire, Paint; `materialFor(tool, material): Material` (circle never paint); `addTypeFor(tool, material): AddType`.
- State: `tool`, `material`, `selectSeveral`, `drawing: { start: IPoint; end: IPoint } | null` (raw world positions); `addType` is gone.
- Reducers: `setTool(Tool)` (mode follows, drops the draft and `selectSeveral`), `setMaterial`, `setSelectSeveral(boolean)`, `restoreMode()` (addVertex with a draft, else the tool's), `setDrawing`.
- Thunks: `pickTool(tool)`, `addShape(start, end | null)` (null: a click), `cancelDrawing()`, `startAddingCorners(id)`; `finishDrawing({ discard?, nextTool? })`; `shapeGeometry(tool, start, end | null, cell): { vertices } | { x, y, radius } | null`.

- [ ] Tests: `pickTool(block)` sets `addBlock`; block drag (10,10)-(130,70) on a 60 grid gives corners 0,0-120,60 and is valid, one undo step, selected, tool stays; click at (70,10) gives cell 60,0-120,60; flat drag adds nothing; no grid click gives a 60x60 centred on it; circle click radius 30, drag radius to the pointer, paint falls back to normal but `material` stays paint; Hoppi, Door, Text return to Select with the object selected; finishing a Shape keeps the Shape tool; `pickTool` during a valid drawing commits it, during an invalid one refuses and keeps tool; `restoreMode` after `setMode(pan)` and `setTool(block)` gives `addBlock`; `cancelDrawing` then redo brings the drawing back; `selectSeveral` turns off when the selection empties and when a tool is picked.
- [ ] Run `npx vitest run src/store`: new tests fail. Implement. Adapt `store.test.ts` (`setAddType` becomes `setTool`/`setMaterial`; `selectAvailableModes` assertions become `selectDrawTarget`). All pass. Commit.

### Task 2: Actions on several objects

**Files:** Modify `levelSlice.ts`, `shapes.ts`, `clipboard.ts`, tests in `shapes.test.ts`.

**Interfaces (produces):** reducers `setEntitiesMaterial({ ids, material })`, `setEntitiesStatic({ ids, isStatic })` (replaces `setEntityStatic`), `reorderEntities({ ids, to: 'front' | 'back' })`; thunks `duplicateSelection()`, `fitLevel()`; `copySelection(): Promise<boolean>`, `cutSelection()`, `pasteFromSystem()`; selectors `commonMaterial(entities): Material | null | undefined` (undefined: not all shapes; null: mixed), `commonStatic(entities): boolean | null | undefined`.

- [ ] Tests: block to paint is white, opaque, same id, vertices and place in the list; paint to ice is fixed; paint over a circle leaves it; mixed selection is one undo step; front and back keep the group's order, no undo step when already there; duplicate moves by (cell, -cell), new ids for entities and corners, selected, on top, one undo step, 20 without a grid; `fitLevel` puts every object in the view within MIN/MAX scale, empty level unchanged; refused clipboard: cut removes nothing, paste adds nothing, both show a message.
- [ ] Fail, implement, pass, commit.

### Task 3: Top bar, menu, tools, materials, layouts

**Files:** as in the table; modify `Root.tsx`, `DomApp.tsx`, `global.css`, `MagazineParam.tsx`; tests `ToolRail.test.tsx`, `EditorMenu.test.tsx`, `useLayout.test.ts`.

**Interfaces (produces):** `layoutFor(width, height): 'desktop' | 'upright' | 'sideways'`; `useLayout(): { layout, touch }` (`touch`: a phone layout or `(pointer: coarse)`); `Menu` with `MenuEntry` as `ShotMenu` has today; `useLevelFile(): { importFile, exportFile, test?, upload? }`.

- [ ] Tests: `layoutFor` at 960x560, 959x560, 960x559, 390x844, 844x390, 667x375; tools are radios and picking one sets the tool; materials show for Block, Shape, Circle only, Circle without Paint; menu holds Upload only upright, Grid and Whole level only on phones; Test and Upload missing without host callbacks; Clear empties the level and is undoable; Level settings sets star times.
- [ ] Fail, implement, pass. All locale keys for Tasks 3 and 4 are written here; the i18n test passes from Task 4 on. Commit.

### Task 4: Selection bar, More options, drawing bar

**Files:** as in the table; `HoppiParam`, `MagazineParam`, `TextParam`, `DestinationParam` restyled; tests `SelectionBar.test.tsx`.

- [ ] Tests: the table "Changing things" of the spec, one test per kind; several: material hidden when a door is among them, no active choice when mixed; Hoppi Infinite/Limited keeps the kind; phone: front and back under More options also for several, Select several present; a selected corner adds Delete corner; drawing shows Done, Remove last corner, Cancel in place of the bar.
- [ ] Fail, implement, pass including `i18n.test.ts`, `npx tsc --noEmit` clean. Commit.

### Task 5: Pointer and key rules

**Files:** `useEditorInteractions.ts`, `hooks/touch.ts`, `hooks/touch.test.ts`, `DrawPreview.tsx`, `usePlacementPreview.ts`.

**Interfaces:** `nearestCorner(entities, point, maxDistance): { entityId, vertexId, distance } | null`; `toolForKey({ key, code }): Tool | null` (falls back to the key's place on non-Latin keyboards).

- [ ] Unit tests for both helpers.
- [ ] Mouse: Shift, or Ctrl/Cmd, adds to the selection. Block and Circle draw by drag (under 4 px: a click). With a drawing tool, pressing the selected object or its corners moves it; with Shape a press without a move places a corner. Touch: places on release; one finger on the background or an unselected object pans, a tap selects; Select several: taps toggle, a drag selects an area; second finger cancels.
- [ ] Keys: letters pick tools unless a field has the focus, a modifier is held, a drag runs, or the key was already used; Escape returns to Select from any drawing tool; Escape and Delete work after pressing a button in the bars.
- [ ] Browser script on the built page covers each row of the spec's table and Review Focus 1 to 3. Commit.

### Task 6: Look of the level

- [ ] Shapes: fill 70% toward slate, translucent, outline brightened as in the game (`getStrokeColor`, `getLineColor`); paint keeps its own colour and opacity. Corners only on selected shapes, on every shape with the Shape tool or a drawing; no numbers. Compare with the game in a screenshot. Commit.

### Task 7: Checks

- [ ] Whole test suite, typecheck, build.
- [ ] Tick off today's abilities on desktop and by touch.
- [ ] Screens at 1280x720, 390x844, 844x390, 667x375 (sideways ones 100 px narrower), in English, German, Russian, Arabic.
- [ ] 9,000 objects: selecting, dragging, drawing, before and after.
- [ ] Fresh review of the branch, fixes, push the branch (not master).
