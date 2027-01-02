export const doorColor = 0x00ff00; // green
export const darkSlateGray = 0x121f1f;
export const hoppiColor = 0xffff00; // yellow
export const eyeColor = 0xffffff; // white
export const primaryColor = 0x00ffff; // cyan
export const selectColor = 0xec407a; // pinkish

export const lineWidth = 2;

export const doorWidth = 100;
export const doorHeight = 160;

export const hoppiSize = 40;

/** the only level the editor kept before it had drafts */
export const levelStorageKey = 'level';
export const levelTakenOverStorageKey = 'levelTakenOver';
/** the id of the draft to start with */
export const currentDraftStorageKey = 'currentDraft';
/** edits the closing page may not have had the time to save */
export const unsavedDraftStorageKey = 'unsavedDraft';
export const gridCellSizeStorageKey = 'gridCellSize';

/** A level's name when it has none (new, or emptied: the level format needs one) */
export const DEFAULT_LEVEL_NAME = 'My level';

/** The view's centre (world coordinates) for a level without a Hoppi */
export const DEFAULT_VIEW_CENTER = { x: 400, y: 600 };
