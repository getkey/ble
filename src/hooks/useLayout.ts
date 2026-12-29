import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, type RefObject } from 'react';

/**
 * How the interface is laid out: tools with labels down the side (desktop), a row of tools at the bottom (a phone held
 * upright), or everything thin (a phone held sideways)
 */
export type LayoutKind = 'desktop' | 'upright' | 'sideways';
export type Layout = {
	layout: LayoutKind;
	/** used with fingers: what needs a keyboard with a mouse has a button */
	touch: boolean;
};

/** By the room the editor itself gets, not the window's */
export function layoutFor(width: number, height: number): LayoutKind {
	if (height < 560) return 'sideways';
	return width < 960 ? 'upright' : 'desktop';
}

export const LayoutContext = createContext<Layout>({ layout: 'desktop', touch: false });

export function useLayout(): Layout {
	return useContext(LayoutContext);
}

function useCoarsePointer(): boolean {
	const [coarse, setCoarse] = useState(false);
	useEffect(() => {
		const query = window.matchMedia('(pointer: coarse)');
		const update = (): void => setCoarse(query.matches);
		update();
		query.addEventListener('change', update);
		return () => query.removeEventListener('change', update);
	}, []);
	return coarse;
}

/** The layout for the size of `root`, followed as it changes */
export function useMeasuredLayout(root: RefObject<HTMLElement | null>): Layout {
	const [layout, setLayout] = useState<LayoutKind>('desktop');
	const coarse = useCoarsePointer();
	useLayoutEffect(() => {
		const element = root.current;
		if (!element) return undefined;
		const update = (): void => setLayout(layoutFor(element.clientWidth, element.clientHeight));
		update();
		const observer = new ResizeObserver(update);
		observer.observe(element);
		return () => observer.disconnect();
	}, [root]);
	const touch = coarse || layout !== 'desktop';
	return useMemo(() => ({ layout, touch }), [layout, touch]);
}
