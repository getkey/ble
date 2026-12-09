//! Polygon checks, as bombhopperio-level-tools did them (same results, including in edge cases).

use serde::{Deserialize, Serialize};

use crate::decomp;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Point {
	pub x: f64,
	pub y: f64,
}

/// Whether two segments cross. Lenient: an end of a segment may touch the other segment, or its ends.
fn line_segments_intersect(p1: Point, p2: Point, q1: Point, q2: Point) -> bool {
	let dx = p2.x - p1.x;
	let dy = p2.y - p1.y;
	let da = q2.x - q1.x;
	let db = q2.y - q1.y;

	// segments are parallel
	if (da * dy - db * dx) == 0.0 {
		return false;
	}

	let s = (dx * (q1.y - p1.y) + dy * (p1.x - q1.x)) / (da * dy - db * dx);
	let t = (da * (p1.y - q1.y) + db * (q1.x - p1.x)) / (db * dx - da * dy);

	s > 0.0 && s < 1.0 && t > 0.0 && t < 1.0
}

/// The polygon closed: its first vertex repeated at the end.
fn closed(polygon: &[Point], extra: usize) -> Vec<Point> {
	let mut path = polygon.to_vec();
	path.extend(polygon.iter().cycle().take(extra));
	path
}

/// Whether no edge crosses another one (edges sharing a vertex don't count).
#[must_use]
pub fn polygon_is_simple(polygon: &[Point]) -> bool {
	if polygon.is_empty() {
		return true;
	}
	let path = closed(polygon, 1);

	(0..path.len() - 1).all(|i| {
		let (a, b) = (path[i], path[i + 1]);
		// the edges before the previous one, as level-tools' `path.slice(0, i - 1)` picks them: for i = 0 that's
		// `slice(0, -1)`, every edge (the first edge is checked against all the others)
		let before = if i == 0 { path.len() - 1 } else { i - 1 };
		(0..before).all(|j| !line_segments_intersect(a, b, path[j], path[j + 1]))
	})
}

#[must_use]
pub fn has_equal_consecutive_vertices(polygon: &[Point]) -> bool {
	if polygon.is_empty() {
		return false;
	}
	closed(polygon, 1)
		.windows(2)
		.any(|w| w[0].x == w[1].x && w[0].y == w[1].y)
}

/// The area, whatever the winding.
#[must_use]
pub fn polygon_area(vertices: &[Point]) -> f64 {
	let mut area = 0.0;
	let n = vertices.len();
	for i in 0..n {
		let j = if i == 0 { n - 1 } else { i - 1 };
		area += (vertices[i].x + vertices[j].x) * (vertices[j].y - vertices[i].y);
	}
	(area / 2.0).abs()
}

/// Whether three consecutive vertices are aligned (or two of them equal).
#[must_use]
pub fn consecutive_points_form_empty_triangles(polygon: &[Point]) -> bool {
	if polygon.len() <= 2 {
		return false;
	}
	closed(polygon, 2)
		.windows(3)
		.any(|w| polygon_area(w) == 0.0)
}

/// Whether matter-js can split it into convex pieces (it uses poly-decomp's `quickDecomp`).
#[must_use]
pub fn can_be_decomposed(polygon: &[Point]) -> bool {
	if polygon.len() < 2 {
		return false;
	}
	let mut vertices = polygon.to_vec();
	decomp::make_ccw(&mut vertices);
	!decomp::quick_decomp(&vertices).is_empty()
}
