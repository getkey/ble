declare module '*.svg' {
	const content: string;
	export default content;
}
declare module '*.png' {
	const content: string;
	export default content;
}
declare module '*.fnt?raw' {
	const content: string;
	export default content;
}
declare module '*.fnt' {
	const content: string;
	export default content;
}
declare module '*.json' {
	const content: any;
	export default content;
}

// sat has these, @types/sat doesn't declare them
declare namespace SAT {
	interface Polygon {
		getAABBAsBox(): Box;
	}
	interface Circle {
		getAABBAsBox(): Box;
	}
}
