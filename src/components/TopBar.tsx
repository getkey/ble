import React, { useState, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faPlay } from '@fortawesome/free-solid-svg-icons';

import { hintKeys } from '../aliases';
import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { useEditorHost } from '../hooks/useHost';
import { useLayout } from '../hooks/useLayout';
import { useLevelFile } from '../hooks/useLevelFile';
import { useUndoGroupHandlers } from '../hooks/useUndoGroupHandlers';
import { editorRedo, editorUndo, selectCanUndo, selectEditorCanRedo, selectLevel } from '../store/index';
import { setLevelName } from '../store/levelSlice';
import DraftsDialog from './DraftsDialog';
import EditorMenu from './EditorMenu';
import { Icon } from './icons';
import { IconButton, TextButton, fieldCss, theme } from './ui';

const Bar = styled.div`
	position: relative;
	z-index: 2;
	flex: none;
	box-sizing: border-box;
	min-height: 42px;
	padding: 0 8px;
	display: flex;
	align-items: center;
	gap: 4px;
	background: ${theme.onPrimary};
	border-bottom: 2px solid ${theme.raised};

	&.phone {
		min-height: 46px;
		padding: 0 6px;
		gap: 2px;
	}
`;

const NameInput = styled.input`
	${fieldCss}
	flex: 0 1 200px;
	min-width: 40px;
	font-weight: 600;

	.phone > & {
		font-size: 16px; /* smaller, and iOS zooms the page in when it's tapped */
	}
`;

const Hint = styled.div`
	flex: 1;
	min-width: 0;
	overflow: hidden;
	text-overflow: ellipsis;
	white-space: nowrap;
	text-align: center;
	color: ${theme.muted};
`;

const TopBar: FunctionComponent = () => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();
	const { onHome } = useEditorHost();
	const { layout } = useLayout();
	const levelFile = useLevelFile();
	const name = useEditorSelector((state) => selectLevel(state).name);
	const drawing = useEditorSelector((state) => state.editor.draft !== null);
	const tool = useEditorSelector((state) => state.editor.tool);
	// while drawing, undo/redo remove/put back the last drawn point
	const canUndo = useEditorSelector(selectCanUndo) || drawing;
	const canRedo = useEditorSelector(selectEditorCanRedo);
	const undoGroup = useUndoGroupHandlers();
	const [draftsOpen, setDraftsOpen] = useState(false);

	return (
		<Bar className={layout === 'desktop' ? undefined : 'phone'}>
			{onHome && (
				<IconButton type="button" aria-label={t('home')} title={t('home')} onClick={onHome}>
					<Icon name="home" />
				</IconButton>
			)}
			<IconButton type="button" aria-label={t('drafts')} title={t('drafts')} aria-haspopup="dialog" onClick={() => setDraftsOpen(true)}>
				<Icon name="drafts" />
			</IconButton>
			<NameInput
				type="text"
				value={name}
				onChange={(ev) => dispatch(setLevelName(ev.target.value))}
				onFocus={undoGroup.onFocus}
				onBlur={(ev) => {
					undoGroup.onBlur();
					ev.target.reportValidity();
				}}
				placeholder={t('level_name_placeholder')}
				aria-label={t('level_name_placeholder')}
				required
			/>
			<IconButton type="button" aria-label={t('undo')} title={t('undo')} disabled={!canUndo} onClick={() => dispatch(editorUndo())}>
				<Icon name="undo" />
			</IconButton>
			<IconButton type="button" aria-label={t('redo')} title={t('redo')} disabled={!canRedo} onClick={() => dispatch(editorRedo())}>
				<Icon name="redo" />
			</IconButton>
			<Hint>{layout === 'desktop' && (drawing ? t('hint_drawing') : t(hintKeys[tool]))}</Hint>
			<EditorMenu levelFile={levelFile} />
			{levelFile.upload && layout !== 'upright' && (
				<TextButton type="button" onClick={levelFile.upload}>{t('upload')}</TextButton>
			)}
			{levelFile.test && (
				<TextButton type="button" look="primary" onClick={levelFile.test}>
					<FontAwesomeIcon icon={faPlay} />
					{t('test')}
				</TextButton>
			)}
			{draftsOpen && <DraftsDialog onClose={() => setDraftsOpen(false)} />}
		</Bar>
	);
};

export default TopBar;
