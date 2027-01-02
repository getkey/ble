import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { loadLevelAndCenter } from '../store/index';
import { useEditorDispatch } from './useEditorStore';

let lastLoadedInitialKey: string | undefined;

/** Offers the host's level once per key, and tells the host whether it replaced what was in the editor */
export function useInitialLevel(
	initialLevel: Record<string, unknown> | undefined,
	initialLevelKey: string | undefined,
	onInitialLevel?: (key: string, opened: boolean) => void,
): void {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();

	useEffect(() => {
		if (!initialLevel || !initialLevelKey) return;
		if (initialLevelKey === lastLoadedInitialKey) return;
		lastLoadedInitialKey = initialLevelKey;
		const opened = window.confirm(t('confirm_overwrite_level'));
		if (opened) dispatch(loadLevelAndCenter(initialLevel));
		onInitialLevel?.(initialLevelKey, opened);
	}, [dispatch, initialLevel, initialLevelKey, onInitialLevel, t]);
}
