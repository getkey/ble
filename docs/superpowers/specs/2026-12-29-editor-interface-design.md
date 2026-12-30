# New level editor interface: design

The editor gets one row of tools, a separate choice of material, and one bar at the bottom for whatever is selected. Mockup: https://claude.ai/artifact/1pLMaw4NhfGFAnCrGGRK5Q (desktop, phone upright, phone sideways). Where the mockup and this text differ, this text wins.

## Why

Making a level today means picking from 14 radio buttons that mix shape and material, drawing rectangles corner by corner, and deleting a shape to change its material. On a phone, the panel covers the toolbar, and several selected objects can only be dragged, unless you have a keyboard.

What is on screen is for someone making their first level. Regulars, whose levels reach thousands of objects, keep every ability of today's editor, through "More options" and the keyboard.

## Goals

- A block of any material takes one drag, and its material can be changed afterwards.
- Everything works with one or two fingers, without a keyboard.
- It fits a phone held either way, including on Poki, where the game already insets the editor for Poki's button.
- It looks like the game: its font, solid icons, black cards, cyan and glow, pink for what to press next and for the selection's outline. Tools show what they add as it looks in the level, and materials have a swatch in their colour. Only what's on has an outline, plus windows that open over the rest: outlines inside outlines look busy. On phones the bars join the row of tools into one. No scanlines, they distract while editing. No thin grey panels or line icons: testers found that generic.

## Not in this work

- The level format, its validation, and what Test and Upload do.
- Star times beyond moving them: the ghosts work decides what happens to them.
- A picker for door destinations (planned with hubs). The door keeps its text field, which a picker can replace later.
- On-screen zoom buttons. Wheel, pinch, + and - stay.

It fails if a level that opens today can't be fully edited afterwards, or if editing a large level becomes slower.

## Approaches

| Approach | Good | Bad |
| --- | --- | --- |
| Bar docked at the bottom (chosen) | Always in the same place, also for big or off-screen selections, and the same idea on phones | Further from the shape on a big screen |
| Bar floating beside the selection | Close to the pointer | Covers big shapes, disappears off-screen, does not fit phones |
| Tidy up today's side panel | Least work | Keeps covering the level on phones, and adding stays confusing |

The first mockup had the floating bar. Fable's review found the faults above, and Julien approved the docked version.

## Screen

**Top bar.** Home, level name, undo, redo, a hint line, the "..." menu, Upload, Test. Test is the one filled button. Home, Upload and Test show only when the game provides them, as today.

**"..." menu.** Copy, Cut, Paste, Select all, Level settings (star times), Import, Export, Keyboard shortcuts (a list), Clear the level. Clear stays undoable and asks nothing, as today. Paste reads the clipboard; if the browser refuses, a message says so.

**Tools.** Select, Shape, Circle, Hoppi, Door, Text. The Pan and "Add vertex" buttons go away; their functions stay (see Moving around and Shape).

**Materials.** Normal, Ice, Bouncy, Breakable, Fire, then Paint set apart. Each has its own icon as well as its colour. They open beside the tools while Shape or Circle is active. Circle has no Paint, because the level format has no painted circle. The editor remembers the last material until it closes.

**Grid.** Grid size field, 0 for none, and "Whole level", which zooms and moves the view so that every object fits, within today's zoom limits. On phones both are in the "..." menu.

**Selection bar.** Shown while something is selected and nothing is being drawn. See Changing things.

**Level.** Shapes are drawn like in the game: dark translucent fill, bright outline. Corner handles have the colour of their shape's outline (a selected corner is pink) and show only on selected shapes, without numbers, and on every shape while drawing with the Shape tool, so corners can still be placed exactly on existing ones.

### Sizes

The layout follows the space the editor itself gets, not the window.

| Space | Layout |
| --- | --- |
| At least 960 wide and 560 tall | Desktop: tools with labels down the side, bar centred at the bottom |
| Narrower, at least 560 tall | Upright phone: tools in a row at the very bottom, bar of two rows above it. Only the active tool shows its label. Upload is in the "..." menu |
| Less than 560 tall | Sideways phone: tools as icons in two columns, bar in one row across the bottom |

With a mouse, controls are 30 px high (the `compact` class on the editor), to leave more room for the level. More options opens at the side, under the grid controls, so the level stays in view; upright there is only room above the bar.

If a language makes the bar too wide, the materials scroll sideways; the other buttons stay in view. On touch, buttons are at least 40 px and corner handles react within 22 px. When two handles are that close, the nearest wins. In Arabic the interface is mirrored and the level is not.

## Adding things

- **Shape:** drag from corner to corner for a rectangle, snapped to the grid; a drag that ends flat adds nothing. Or click corner after corner, with today's rules and preview. Clicking the first corner finishes. While drawing, the bar is replaced by Done, Remove last corner and Cancel. Enter, Backspace and Escape keep working as today. Changing tool finishes the shape if it is valid, and today's message appears if it is not. (There was first a separate Block tool; Julien rightly found it nearly the same as Shape.)
- **Circle:** drag from the centre to a point on its edge, snapped to the grid, so a circle can go exactly through a grid point. A click places a circle one grid cell wide (60 without a grid), as today.
- **Hoppi, Door, Text:** click to place. The editor then goes back to Select. A new Hoppi has infinite bombs, as today.
- **Shape and Circle stay active** so several can be drawn in a row. The newest is selected: dragging it or its handles changes it, dragging anywhere else draws the next. Escape returns to Select.

## Changing things

The bar shows, from the start: what is selected, its main options, Fixed or Loose, Duplicate, Bring to front, Send to back, More options, Delete. On phones, front and back move into More options, and a "Select several" button is added.

| Selected | In the bar | Under More options |
| --- | --- | --- |
| Shape | Material, Add corners, Fixed or Loose | Layer |
| Circle | Material, Fixed or Loose | Layer |
| Paint | Material, Add corners | Colour, opacity, layer |
| Hoppi | Ammo | Fixed or Loose, angle, layer with the camera tip |
| Door | Leads to, Fixed or Loose | Opens to the right, angle, layer |
| Text | The language, and the text in it, starting with English | Size, align, colour, opacity, angle, layer |
| Several things | How many; material if all are blocks, shapes, circles or paint; Fixed or Loose if all can be either | The button is hidden, except on phones, where it holds front and back |

- **Material** applies to everything selected. Paint is not offered if a circle is among them. Turning a block into Paint makes it white and opaque. Turning Paint into a block makes it Fixed. The shape and layer stay.
- **Mixed values** show no choice as active; picking one applies it to all.
- **Hoppi's ammo** is in the bar because it is changed often: first Infinite or Limited. Infinite then offers Bombs or Grenades. Limited shows today's shots strip, with adding, reordering, empty shots and its keys. Switching keeps the kind of ammo, as today.
- **Duplicate** copies the selection one grid cell to the right and up (20 without a grid) and selects the copies. It does not use the clipboard. The copies go on top, in the same order.
- **Front and back** move the selection together and keep its own order. Moving a Hoppi to the back can change which Hoppi holds the camera, so the camera tip stays.
- **A selected corner** adds a "Delete corner" button to the bar. The Delete key keeps working.
- **Add corners** starts drawing into the shape, like double-clicking it does today. A shape alone also has a small handle in the middle of each edge of at least 48 px: dragging it puts a corner there, and a mouse click on it draws into that edge.
- **A circle's edge** has a handle: dragging it sets the radius, through the grid point under the pointer. There is no radius field.
- **Text:** the bar's field takes several lines, in the language picked beside it. Languages that have a text are marked and come first; typing adds one, emptying removes it (except English). The level format requires English, and the game falls back to it, so a level maker who writes one language writes it there, as today.
- Every change is one undo step, also on several objects. Typing in a field or dragging a slider is one step, as today.

## Moving around and selecting

| | Mouse or pen | Finger |
| --- | --- | --- |
| Move the view | Space and drag, or middle button | One finger on the background, or two fingers |
| Zoom | Wheel, + and - | Pinch |
| Select | Click | Tap |
| Add to the selection | Ctrl, Cmd or Shift and click | Turn on Select several, then tap |
| Select an area | Drag on the background | Turn on Select several, then drag on the background |
| Move an object | Drag it | Tap it first, then drag it |

- A finger dragging an object that is not selected moves the view, so blocks don't shift by accident in a crowded level.
- Select several also works on corners, to move or delete several together.
- Select several turns off when nothing is selected any more or another tool is picked.
- With a drawing tool, one finger draws and two fingers move the view.

**Keyboard.** All of today's keys stay. New: V, B, P, C, H, D and T pick the tools in order, when no field has the focus and no Ctrl, Cmd or Alt is held.

## Constraints

- The code is the public repo getkey/ble. The game includes it as a submodule, and the standalone page uses the same code. The `Editor` component's props don't change.
- Keep Redux, @pixi/react and Emotion, and reuse the parameter components, the shots strip and the drawing logic. No new dependency.
- Every new label is translated into all nine languages the editor has.
- Tools and materials stay radio groups, with names for screen readers and arrow keys.
- Pushing ble's master publishes editor.bombhopper.io. That push, and any release of the game, need Julien's yes.

## Order of work

On one branch, released once, when all steps are done. Each step leaves a working editor.

1. Top bar, menu, tools and materials over today's modes, with the game's colours and the three layouts.
2. The selection bar and More options, replacing the side panel.
3. Changing material, Duplicate, front and back, Whole level, and actions on several objects.
4. Finger rules, Select several, and the drawing buttons.
5. Drawing rectangles and circles by dragging, and tools that stay active.
6. How shapes and handles are drawn.
7. Letter keys, the shortcuts list, and translations.

## Checks

- Store tests for each new action, including undo in one step and mixed selections. Component tests for the tools, the bar per kind of object, and the menu.
- Every ability in today's editor is ticked off against the new one, on desktop and by touch. The one exception by touch is nudging with the arrow keys: without a grid, dragging does it.
- Screens at 1280x720, 390x844, 844x390 and 667x375 (with Poki's 100 px taken off the sideways ones), in English, German, Russian and Arabic.
- Selecting, dragging and drawing in a level of 9,000 objects is no slower than today, measured before and after.
- Julien tries it on a real phone before release.

## Left to the builder

File layout, component names, exact spacing, icon drawing, and how the layouts are switched.
