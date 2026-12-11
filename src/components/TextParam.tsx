import React, { Fragment, useRef, type ChangeEvent, type FunctionComponent } from 'react';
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
	text-align: right;
`;

const SizeInput = styled(NumberInput)`
	width: 6ex;
`;

type Props = {
	entityId: string;
	params: TextEntity['params'];
};

const TextParam: FunctionComponent<Props> = ({ entityId, params }) => {
	const selectRef = useRef<HTMLSelectElement | null>(null);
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

	const onAddLanguage = (): void => {
		if (selectRef.current === null) return;
		dispatch(setTextCopy({ id: entityId, lang: selectRef.current.value, text: '' }));
	};

	const onRemoveLanguage = (code: string): void => {
		dispatch(removeTextLang({ id: entityId, lang: code }));
	};

	const unusedLanguages = ALL_LANGUAGE_CODES.filter((code) => params.copy[code] === undefined);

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
										title="Remove language"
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
					<select ref={selectRef} defaultValue="es">
						{unusedLanguages.map((code) => (
							<option key={code} value={code}>{languages.getNativeName(code)}</option>
						))}
					</select>
					<button onClick={onAddLanguage}>
						<FontAwesomeIcon icon={faLanguage} />
						&#32;
						Add language
					</button>
				</div>
			)}
			<label>
				<FontAwesomeIcon icon={faAlignLeft} />
				&#32;
				align:
				&#32;
				<select value={params.align} onChange={onChangeAlign}>
					{ALIGN_OPTIONS.map((align) => (
						<option key={align} value={align}>{align}</option>
					))}
				</select>
			</label>
			<label>
				<FontAwesomeIcon icon={faTextHeight} />
				&#32;
				size:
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
