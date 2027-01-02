import React, { type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import styled from '@emotion/styled';

import type { LevelDraft } from '../drafts/storage';
import { useDraftLibrary, useDrafts } from '../hooks/useDrafts';
import Dialog from './Dialog';
import { Icon } from './icons';
import LevelPicture from './LevelPicture';
import { controlCss, IconButton, TextButton, theme } from './ui';

const Note = styled.p`
	margin: 4px 0 10px;
	color: ${theme.muted};
`;

const List = styled.ul`
	margin: 10px 0 0;
	padding: 0;
	list-style: none;
`;

const Row = styled.li`
	display: flex;
	align-items: center;
	gap: 2px;
`;

const OpenButton = styled.button`
	${controlCss}
	flex: 1;
	min-width: 0;
	display: flex;
	align-items: center;
	gap: 10px;
	padding: 5px;
	text-align: start;

	&[aria-current=true] {
		background: ${theme.raised};
	}
	@media (hover: hover) {
		&:hover {
			background: ${theme.raised};
		}
	}
`;

const About = styled.span`
	min-width: 0;
	display: flex;
	flex-direction: column;
`;

const Name = styled.span`
	/* two lines: what tells copies apart is at the end */
	display: -webkit-box;
	-webkit-box-orient: vertical;
	-webkit-line-clamp: 2;
	overflow: hidden;
	overflow-wrap: anywhere;
`;

const Detail = styled.span`
	color: ${theme.muted};
	font-size: 0.85em;
`;

/** The levels being worked on: each opens with a press, and can be duplicated or deleted */
const DraftsDialog: FunctionComponent<{ onClose: () => void }> = ({ onClose }) => {
	const { t, i18n } = useTranslation();
	const library = useDraftLibrary();
	const { drafts, current } = useDrafts();

	const when = new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium', timeStyle: 'short' });
	const remove = ({ id, name }: LevelDraft): void => {
		if (window.confirm(t('confirm_delete_draft', { name }))) void library.remove(id);
	};

	return (
		<Dialog title={t('drafts')} onClose={onClose}>
			<Note>{t('drafts_note')}</Note>
			<TextButton
				type="button"
				onClick={() => {
					library.create();
					onClose();
				}}
			>
				{t('new_level')}
			</TextButton>
			{drafts?.length === 0 && <Note style={{ marginTop: 10 }}>{t('drafts_empty')}</Note>}
			<List>
				{drafts?.map((draft) => (
					<Row key={draft.id}>
						<OpenButton
							type="button"
							aria-current={draft.id === current.id}
							onClick={() => {
								void library.open(draft.id);
								onClose();
							}}
						>
							<LevelPicture draft={draft} />
							<About>
								<Name>{draft.name}</Name>
								<Detail>
									{draft.id === current.id ? t('draft_open_now') : when.format(draft.updatedAt)}
								</Detail>
							</About>
						</OpenButton>
						<IconButton
							type="button"
							aria-label={`${t('duplicate')}: ${draft.name}`}
							title={t('duplicate')}
							onClick={() => void library.duplicate(draft.id)}
						>
							<Icon name="duplicate" />
						</IconButton>
						<IconButton
							type="button"
							danger
							aria-label={`${t('delete')}: ${draft.name}`}
							title={t('delete')}
							onClick={() => remove(draft)}
						>
							<Icon name="delete" />
						</IconButton>
					</Row>
				))}
			</List>
		</Dialog>
	);
};

export default DraftsDialog;
