import React, { Fragment, useState, type ChangeEvent, type FunctionComponent } from 'react';
import { useTranslation } from 'react-i18next';
import languages from 'iso-639-1';
import styled from '@emotion/styled';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';
import { faAlignLeft, faLanguage, faTextHeight, faTrashAlt } from '@fortawesome/free-solid-svg-icons';

import { useEditorDispatch } from '../hooks/useEditorStore';
import {
	removeTextLang,
	setTextAlign,
	setTextCopy,
	setTextFontSize,
	startUndoGroup,
	stopUndoGroup,
} from '../store/levelSlice';
import type { TextEntity } from '../store/types';
import type { Align } from '../types/snapshot';
import DangerButton from './DangerButton';
import InfiniteRange from './InfiniteRange';
import NumberInput from './NumberInput';

const ALIGN_OPTIONS: readonly Align[] = ['left', 'center', 'right', 'justify'];
const ALL_LANGUAGE_CODES = languages.getAllCodes();
/** offered first when adding a language: the game's main languages, in this order */
const SUGGESTED_LANGUAGE_CODES = ['es', 'fr', 'de', 'pt', 'ru', 'ar', 'zh'];

const LanguageList = styled.div`
	display: table;
`;
const LanguageRow = styled.div`
	display: table-row;

	* {
		display: table-cell;
		vertical-align: middle;
	}
`;

const LangLabel = styled.label`
	text-align: end;
`;

const SizeInput = styled(NumberInput)`
	width: 6ex;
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

const TextParam: FunctionComponent<Props> = ({ entityId, params }) => {
	const { t } = useTranslation();
	// the language to add: kept while it's still available, otherwise the next suggested one
	const [pickedLanguage, setPickedLanguage] = useState<string | null>(null);
	const dispatch = useEditorDispatch();

	const onChangeText = (ev: ChangeEvent<HTMLTextAreaElement>, code: string): void => {
		dispatch(setTextCopy({ id: entityId, lang: code, text: ev.target.value }));
	};

	function onFocus(): void {
		dispatch(startUndoGroup());
	}
	function onBlur(): void {
		dispatch(stopUndoGroup());
	}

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
			<LanguageList>
				{Object.entries(params.copy)
					.filter(([, copy]) => copy !== undefined)
					.map(([code, copy]) => (
						<LanguageRow key={code}>
							<div>
								<LangLabel htmlFor={`text-param-${code}`}>{languages.getNativeName(code)}:</LangLabel>
								{code !== 'en' && (
									<DangerButton
										onClick={(): void => onRemoveLanguage(code)}
										title={t('remove_language')}
									>
										<FontAwesomeIcon icon={faTrashAlt} />
									</DangerButton>
								)}
							</div>
							<textarea
								id={`text-param-${code}`}
								rows={3}
								cols={40}
								wrap="off"
								value={copy}
								onChange={(ev): void => onChangeText(ev, code)}
								onFocus={onFocus}
								onBlur={onBlur}
								minLength={1}
							/>
						</LanguageRow>
					))}
			</LanguageList>
			{unusedLanguages.length > 0 && (
				<div>
					<select
						value={languageToAdd}
						onChange={(ev): void => setPickedLanguage(ev.target.value)}
						aria-label={t('add_language')}
					>
						{unusedLanguages.map((code) => (
							<option key={code} value={code}>{languages.getNativeName(code)}</option>
						))}
					</select>
					<button onClick={onAddLanguage}>
						<FontAwesomeIcon icon={faLanguage} />
						&#32;
						{t('add_language')}
					</button>
				</div>
			)}
			<label>
				<FontAwesomeIcon icon={faAlignLeft} />
				&#32;
				{t('param_align')}
				&#32;
				<select value={params.align} onChange={onChangeAlign}>
					{ALIGN_OPTIONS.map((align) => (
						<option key={align} value={align}>{t(ALIGN_LABEL_KEYS[align])}</option>
					))}
				</select>
			</label>
			<label>
				<FontAwesomeIcon icon={faTextHeight} />
				&#32;
				{t('param_size')}
				&#32;
				<SizeInput
					value={params.fontSize}
					min={1}
					step={1}
					onChange={onChangeFontSize}
					onFocus={onFocus}
					onBlur={onBlur}
				/>
			</label>
			<InfiniteRange
				value={params.fontSize}
				min={1}
				step={1}
				onChange={onChangeFontSize}
				onFocus={onFocus}
				onBlur={onBlur}
			/>
		</Fragment>
	);
};

export default TextParam;
