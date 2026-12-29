import React, { Fragment, useState, type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import languages from 'iso-639-1';
import styled from '@emotion/styled';

import { useEditorDispatch } from '../hooks/useEditorStore';
import { useUndoGroupHandlers } from '../hooks/useUndoGroupHandlers';
import {
	removeTextLang,
	setTextAlign,
	setTextCopy,
	setTextFontSize,
} from '../store/levelSlice';
import type { TextEntity } from '../store/types';
import type { Align } from '../types/snapshot';
import NumberWithSlider from './NumberWithSlider';
import { FieldRow, fieldCss } from './ui';

const ALIGN_OPTIONS: readonly Align[] = ['left', 'center', 'right', 'justify'];
const ALL_LANGUAGE_CODES = languages.getAllCodes();
/** offered first: the game's main languages, in this order */
const SUGGESTED_LANGUAGE_CODES = ['es', 'fr', 'de', 'pt', 'ru', 'ar', 'zh'];

const Select = styled.select`
	${fieldCss}
	min-width: 0;
	flex: 0 1 auto;
`;

type Props = {
	entityId: string;
	params: TextEntity['params'];
};

const ALIGN_LABEL_KEYS: Record<Align, string> = {
	left: 'align_left',
	center: 'align_center',
	right: 'align_right',
	justify: 'align_justify',
};

const TextArea = styled.textarea`
	${fieldCss}
	flex: 1 1 240px;
	min-width: 110px;
	height: calc(3em + 8px);
	padding: 3px 8px;
	resize: none;
`;
const LanguageSelect = styled(Select)`
	flex: none;
	width: 11em;
	max-width: 36%;
`;

/** The languages to choose from: English, then those the text has, those of the game, and the rest */
function orderedLanguages(copy: TextEntity['params']['copy']): string[] {
	const present = Object.keys(copy).filter((code) => copy[code] !== undefined);
	return [...new Set(['en', ...present, ...SUGGESTED_LANGUAGE_CODES, ...ALL_LANGUAGE_CODES])];
}

/**
 * The text in one language at a time. The level shows the English one (the level format requires it, and the game
 * falls back to it); any other exists as long as something is written in it.
 */
export const TextField: FunctionComponent<Props> = ({ entityId, params }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();
	const [lang, setLang] = useState('en');
	const undoGroup = useUndoGroupHandlers();
	const { copy } = params;

	const onChange = (ev: ChangeEvent<HTMLTextAreaElement>): void => {
		const text = ev.target.value;
		if (text === '' && lang !== 'en') dispatch(removeTextLang({ id: entityId, lang }));
		else dispatch(setTextCopy({ id: entityId, lang, text }));
	};
	const languageName = (code: string): string => languages.getNativeName(code) || code;

	return (
		<>
			<LanguageSelect value={lang} onChange={(ev) => setLang(ev.target.value)} aria-label={t('language')} title={t('language')}>
				{orderedLanguages(copy).map((code) => (
					<option key={code} value={code}>{`${languageName(code)}${copy[code] === undefined ? '' : ' ✓'}`}</option>
				))}
			</LanguageSelect>
			<TextArea
				dir="auto"
				rows={2}
				wrap="off"
				aria-label={`${t('entity_text')} (${languageName(lang)})`}
				placeholder={copy.en}
				value={copy[lang] ?? ''}
				onChange={onChange}
				{...undoGroup}
			/>
		</>
	);
};

/** How the text looks */
const TextParam: FunctionComponent<Props> = ({ entityId, params }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();

	const onChangeAlign = (ev: ChangeEvent<HTMLSelectElement>): void => {
		dispatch(setTextAlign({ id: entityId, align: ev.target.value as Align }));
	};

	const onChangeFontSize = (fontSize: number): void => {
		dispatch(setTextFontSize({ id: entityId, fontSize }));
	};

	return (
		<Fragment>
			<FieldRow>
				{t('param_align')}
				<Select value={params.align} onChange={onChangeAlign}>
					{ALIGN_OPTIONS.map((align) => (
						<option key={align} value={align}>{t(ALIGN_LABEL_KEYS[align])}</option>
					))}
				</Select>
			</FieldRow>
			<NumberWithSlider
				label={t('param_size')}
				value={params.fontSize}
				min={1}
				step={1}
				onChange={onChangeFontSize}
			/>
		</Fragment>
	);
};

export default TextParam;
