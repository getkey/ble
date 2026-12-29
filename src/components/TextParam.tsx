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
import { Icon } from './icons';
import NumberWithSlider from './NumberWithSlider';
import { FieldRow, IconButton, TextButton, fieldCss } from './ui';

const ALIGN_OPTIONS: readonly Align[] = ['left', 'center', 'right', 'justify'];
const ALL_LANGUAGE_CODES = languages.getAllCodes();
/** offered first when adding a language: the game's main languages, in this order */
const SUGGESTED_LANGUAGE_CODES = ['es', 'fr', 'de', 'pt', 'ru', 'ar', 'zh'];

const Copy = styled.div`
	display: flex;
	flex-direction: column;
	gap: 2px;
`;
const CopyHeader = styled.div`
	display: flex;
	align-items: center;
	justify-content: space-between;
`;
const TextArea = styled.textarea`
	${fieldCss}
	padding: 8px;
	width: 100%;
	resize: vertical;
`;
const AddLanguage = styled.div`
	display: flex;
	gap: 6px;
`;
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

const BarTextArea = styled(TextArea)`
	flex: 1 1 260px;
	min-width: 120px;
	min-height: 52px;
	resize: none;
`;

/** The text the level shows: the English one (the level format requires it, and the game falls back to it) */
export const TextField: FunctionComponent<Props> = ({ entityId, params }) => {
	const { t } = useTranslation();
	const dispatch = useEditorDispatch();
	return (
		<BarTextArea
			dir="auto"
			rows={2}
			wrap="off"
			aria-label={t('entity_text')}
			value={params.copy.en ?? ''}
			onChange={(ev) => dispatch(setTextCopy({ id: entityId, lang: 'en', text: ev.target.value }))}
			{...useUndoGroupHandlers()}
		/>
	);
};

/** Its other languages, and how it looks */
const TextParam: FunctionComponent<Props> = ({ entityId, params }) => {
	const { t } = useTranslation();
	// the language to add: kept while it's still available, otherwise the next suggested one
	const [pickedLanguage, setPickedLanguage] = useState<string | null>(null);
	const dispatch = useEditorDispatch();

	const onChangeText = (ev: ChangeEvent<HTMLTextAreaElement>, code: string): void => {
		dispatch(setTextCopy({ id: entityId, lang: code, text: ev.target.value }));
	};

	const { onFocus, onBlur } = useUndoGroupHandlers();

	const unusedLanguages = ALL_LANGUAGE_CODES.filter((code) => params.copy[code] === undefined);
	const languageToAdd = pickedLanguage !== null && params.copy[pickedLanguage] === undefined
		? pickedLanguage
		: SUGGESTED_LANGUAGE_CODES.find((code) => params.copy[code] === undefined) ?? unusedLanguages[0];

	const onAddLanguage = (): void => {
		if (languageToAdd === undefined) return;
		dispatch(setTextCopy({ id: entityId, lang: languageToAdd, text: '' }));
		setPickedLanguage(null);
	};

	const onRemoveLanguage = (code: string): void => {
		dispatch(removeTextLang({ id: entityId, lang: code }));
	};

	const onChangeAlign = (ev: ChangeEvent<HTMLSelectElement>): void => {
		dispatch(setTextAlign({ id: entityId, align: ev.target.value as Align }));
	};

	const onChangeFontSize = (fontSize: number): void => {
		dispatch(setTextFontSize({ id: entityId, fontSize }));
	};

	return (
		<Fragment>
			{Object.entries(params.copy)
				// English is in the selection bar
				.filter(([code, copy]) => copy !== undefined && code !== 'en')
				.map(([code, copy]) => (
					<Copy key={code}>
						<CopyHeader>
							<label htmlFor={`text-param-${code}`}>{languages.getNativeName(code)}</label>
							<IconButton
								type="button"
								danger
								onClick={(): void => onRemoveLanguage(code)}
								title={t('remove_language')}
								aria-label={t('remove_language')}
							>
								<Icon name="delete" />
							</IconButton>
						</CopyHeader>
						<TextArea
							id={`text-param-${code}`}
							dir="auto"
							rows={2}
							wrap="off"
							value={copy}
							onChange={(ev): void => onChangeText(ev, code)}
							onFocus={onFocus}
							onBlur={onBlur}
							minLength={1}
						/>
					</Copy>
				))}
			{unusedLanguages.length > 0 && (
				<AddLanguage>
					<Select
						value={languageToAdd}
						onChange={(ev): void => setPickedLanguage(ev.target.value)}
						aria-label={t('add_language')}
					>
						{unusedLanguages.map((code) => (
							<option key={code} value={code}>{languages.getNativeName(code)}</option>
						))}
					</Select>
					<TextButton type="button" onClick={onAddLanguage}>{t('add_language')}</TextButton>
				</AddLanguage>
			)}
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
