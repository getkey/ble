import React, { useRef, useState, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';

import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { useLayout } from '../hooks/useLayout';
import type { useLevelFile } from '../hooks/useLevelFile';
import { copySelection, cutSelection, fitLevel, pasteFromSystem, selectAll } from '../store/index';
import { clearLevel } from '../store/levelSlice';
import { GridDialog } from './GridControls';
import { Icon } from './icons';
import LevelSettings from './LevelSettings';
import Menu, { type MenuEntry } from './Menu';
import Shortcuts from './Shortcuts';

type OpenDialog = 'settings' | 'grid' | 'shortcuts' | null;

/** The "…" menu: what isn't needed all the time, and on phones what the bars have no room for */
const EditorMenu: FunctionComponent<{ levelFile: ReturnType<typeof useLevelFile> }> = ({ levelFile }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();
	const { layout } = useLayout();
	const nothingSelected = useEditorSelector((state) => state.editor.selectionIds.length === 0);
	const [dialog, setDialog] = useState<OpenDialog>(null);
	const filePicker = useRef<HTMLInputElement>(null);
	const phone = layout !== 'desktop';

	const entries: MenuEntry[] = [
		...(layout === 'upright' && levelFile.upload ? [{ key: 'upload', label: t('upload'), onSelect: levelFile.upload }] : []),
		{ key: 'copy', label: t('copy'), disabled: nothingSelected, onSelect: () => void dispatch(copySelection()) },
		{ key: 'cut', label: t('cut'), disabled: nothingSelected, onSelect: () => void dispatch(cutSelection()) },
		{ key: 'paste', label: t('paste'), onSelect: () => void dispatch(pasteFromSystem()) },
		{ key: 'all', label: t('select_all'), onSelect: () => dispatch(selectAll()) },
		...(phone ? [
			{ key: 'fit', label: t('whole_level'), onSelect: () => dispatch(fitLevel()) },
			{ key: 'grid', label: t('grid'), onSelect: () => setDialog('grid') },
		] : []),
		{ key: 'settings', label: t('level_settings'), onSelect: () => setDialog('settings') },
		{ key: 'import', label: t('import'), onSelect: () => filePicker.current?.click() },
		{ key: 'export', label: t('export'), onSelect: levelFile.exportFile },
		{ key: 'shortcuts', label: t('shortcuts'), onSelect: () => setDialog('shortcuts') },
		{ key: 'clear', label: t('clear'), danger: true, onSelect: () => dispatch(clearLevel()) },
	];
	const closeDialog = (): void => setDialog(null);

	return (
		<>
			<Menu label={t('menu')} entries={entries}>
				<Icon name="menu" />
			</Menu>
			<input
				ref={filePicker}
				type="file"
				accept="application/json"
				hidden
				onChange={(ev) => {
					const file = ev.target.files?.[0];
					ev.target.value = '';
					if (file) void levelFile.importFile(file);
				}}
			/>
			{dialog === 'settings' && <LevelSettings onClose={closeDialog} />}
			{dialog === 'grid' && <GridDialog onClose={closeDialog} />}
			{dialog === 'shortcuts' && <Shortcuts onClose={closeDialog} />}
		</>
	);
};

export default EditorMenu;
