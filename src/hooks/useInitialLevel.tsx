import React, { useEffect } from 'react';

import { TextButton } from '../components/ui';
import { editorI18n } from '../i18n';
import { editorToast } from '../utils/toast';
import { useDraftLibrary } from './useDrafts';

let lastOpenedKey: string | undefined;

/** Opens the host's level, once per key. If a changed draft of it opens instead, offers to start over. */
export function useInitialLevel(
	level: Record<string, unknown> | undefined,
	key: string | undefined,
	origin: string | undefined = undefined,
): void {
	const library = useDraftLibrary();

	useEffect(() => {
		if (!level || !key || key === lastOpenedKey) return;
		lastOpenedKey = key;
		void library.openFromHost(level, origin ?? null).then((result) => {
			if (result !== 'resumed') return;
			editorToast.info(({ closeToast }) => (
				<>
					{editorI18n.t('toast_draft_resumed')}
					<TextButton
						type="button"
						style={{ marginTop: 6 }}
						onClick={() => {
							library.openLevel(level, origin ?? null);
							closeToast();
						}}
					>
						{editorI18n.t('start_over')}
					</TextButton>
				</>
			), { autoClose: 10_000, closeOnClick: false });
		});
	}, [library, level, key, origin]);
}
