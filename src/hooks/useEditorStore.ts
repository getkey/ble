import { createContext } from 'react';
import {
	createDispatchHook,
	createSelectorHook,
	createStoreHook,
	type ReactReduxContextValue,
	type TypedUseSelectorHook,
} from 'react-redux';
import type { UnknownAction } from '@reduxjs/toolkit';

import type { EditorDispatch, EditorRootState, EditorStore } from '../store';

/** Dedicated Redux context so ble's store never collides with a host app's Redux <Provider>. */
export const EditorReduxContext = createContext<ReactReduxContextValue<EditorRootState, UnknownAction> | null>(null);

export const useEditorStore = createStoreHook(EditorReduxContext) as () => EditorStore;
export const useEditorDispatch = createDispatchHook(EditorReduxContext) as () => EditorDispatch;
export const useEditorSelector: TypedUseSelectorHook<EditorRootState> = createSelectorHook(EditorReduxContext);
