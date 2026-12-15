import React, { useMemo, type FunctionComponent } from 'react';
import type { FederatedPointerEvent, Rectangle } from 'pixi.js';

import { useEditorSelector } from '../hooks/useEditorStore';
import { useEntityCursor } from '../hooks/useEntityCursor';
import type IPoint from '../types/point';
import type { Align } from '../types/snapshot';
import { PIXEL_FONT_FAMILY, editorFontSupports } from '../utils/font';
import './pixiExtend';

type Props = {
	text: string | number;
	fillColor: number;
	fontSize?: number;
	align?: Align;
	x?: number;
	y?: number;
	position?: IPoint;
	anchor?: IPoint;
	scale?: number | IPoint;
	rotation?: number;
	alpha?: number;
	interactive?: boolean;
	hitArea?: Rectangle;
	onPointerDown?: (ev: FederatedPointerEvent) => void;
};

const ProgressiveText: FunctionComponent<Props> = ({
	text,
	fillColor,
	fontSize = 16,
	align = 'left',
	x,
	y,
	position,
	anchor,
	scale,
	rotation,
	alpha = 1,
	interactive = true,
	hitArea,
	onPointerDown,
}) => {
	const fontLoaded = useEditorSelector((state) => state.editor.fontLoaded);
	const entityCursor = useEntityCursor();
	const textStr = String(text);

	const fallbackStyle = useMemo(() => ({
		fontFamily: ['Courier New', 'Courier', 'monospace', 'sans-serif'],
		fontWeight: '300' as const,
		fontSize: fontSize * 1.5,
		fill: fillColor,
		align,
	}), [fontSize, fillColor, align]);

	const bitmapStyle = useMemo(() => ({
		fontFamily: PIXEL_FONT_FAMILY,
		fontSize,
		fill: fillColor,
		align,
	}), [fontSize, fillColor, align]);

	const commonProps = {
		text: textStr,
		...(position !== undefined ? { position } : { x, y }),
		anchor,
		scale,
		rotation,
		alpha,
		eventMode: interactive ? ('static' as const) : ('none' as const),
		cursor: interactive ? entityCursor : 'auto',
		hitArea,
		onPointerDown: interactive ? onPointerDown : undefined,
	};

	// BitmapText draws unsupported characters as nothing, so fall back to a regular Text for them.
	if (!fontLoaded || !editorFontSupports(textStr)) {
		return <pixiText {...commonProps} style={fallbackStyle} />;
	}

	return <pixiBitmapText {...commonProps} style={bitmapStyle} />;
};

export default ProgressiveText;
