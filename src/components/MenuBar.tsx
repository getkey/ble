import React, { type ChangeEvent, type FocusEvent, type FunctionComponent } from 'react';
import styled from '@emotion/styled';
import { faRedo, faUndo } from '@fortawesome/free-solid-svg-icons';
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome';

import { useEditorDispatch, useEditorSelector } from '../hooks/useEditorStore';
import { selectCanRedo, selectCanUndo, selectLevel } from '../store/index';
import {
	redo,
	set2StarsTime,
	set3StarsTime,
	setLevelName,
	startUndoGroup,
	stopUndoGroup,
	undo,
} from '../store/levelSlice';
import { buttonCss } from '../utils/buttons';
import { MAX_TIMING } from '../utils/level';
import HomeButton from './HomeButton';
import LoadSave from './LoadSave';
import NumberInput from './NumberInput';

const StarInput = styled(NumberInput)`
	width: 7ex;
	appearance: textfield; /* removes the arrows */
	text-align: center;
	display: table-cell;
`;

const Bar = styled.div`
	background-color: white; /* important when the background is black when embedded */
	width: 100%;
	display: flex;
	flex-wrap: wrap;
	justify-content: space-between;
	padding: 0 0.3em;
	box-sizing: border-box; /* to make the padding on the right work */
`;

const Line = styled.div`
	display: flex;
	align-items: center;
`;

const LevelNameInput = styled.input`
	max-width: 15ex;
	font-size: 1.2em;
`;

const Table = styled.div`
	display: table;
	margin-left: 0.5em;
`;
const TableRow = styled.label`
	display: table-row;
`;

const Text = styled.span`
	display: table-cell;
`;

const Button = styled.button`
	${buttonCss};
`;

const MenuBar: FunctionComponent = () => {
	const name = useEditorSelector((state) => selectLevel(state).name);
	const timings = useEditorSelector((state) => selectLevel(state).timings);
	const canUndo = useEditorSelector(selectCanUndo);
	const canRedo = useEditorSelector(selectCanRedo);
	const dispatch = useEditorDispatch();

	function on2StarsChange(value: number): void {
		dispatch(set2StarsTime(value * 1000));
	}
	function on3StarsChange(value: number): void {
		dispatch(set3StarsTime(value * 1000));
	}
	function onNameChange(ev: ChangeEvent<HTMLInputElement>): void {
		dispatch(setLevelName(ev.target.value));
	}

	function onNameFocus(): void {
		dispatch(startUndoGroup());
	}
	function onNameBlur(ev: FocusEvent<HTMLInputElement>): void {
		dispatch(stopUndoGroup());
		ev.target.reportValidity();
	}

	function onStarFocus(): void {
		dispatch(startUndoGroup());
	}
	function onStarBlur(): void {
		dispatch(stopUndoGroup());
	}

	function onUndo(): void {
		dispatch(undo());
	}

	function onRedo(): void {
		dispatch(redo());
	}

	return (
		<Bar>
			<Line>
				<LevelNameInput
					type="text"
					value={name}
					onChange={onNameChange}
					onFocus={onNameFocus}
					onBlur={onNameBlur}
					placeholder="Level name"
					required
				/>
				<Table>
					<TableRow
						title={`Finish in ${timings[0] / 1000}s or less to get 2 stars`}
					>
						<Text>★★</Text>
						<StarInput
							min={0}
							max={MAX_TIMING / 1000}
							step={0.001}
							value={timings[0] / 1000}
							onChange={on2StarsChange}
							onFocus={onStarFocus}
							onBlur={onStarBlur}
							required
						/>
						<Text>secs</Text>
					</TableRow>
					<TableRow
						title={`Finish in ${timings[1] / 1000}s or less to get 3 stars`}
					>
						<Text>★★★</Text>
						<StarInput
							min={0}
							max={MAX_TIMING / 1000}
							step={0.001}
							value={timings[1] / 1000}
							onChange={on3StarsChange}
							onFocus={onStarFocus}
							onBlur={onStarBlur}
							required
						/>
						<Text>secs</Text>
					</TableRow>
				</Table>
			</Line>
			<Line>
				<Button onClick={onUndo} disabled={!canUndo}>
					<FontAwesomeIcon icon={faUndo} />
					&#32;
					Undo
				</Button>
				<Button onClick={onRedo} disabled={!canRedo}>
					<FontAwesomeIcon icon={faRedo} />
					&#32;
					Redo
				</Button>
				<LoadSave />
				<HomeButton />
			</Line>
		</Bar>
	);
};

export default MenuBar;
