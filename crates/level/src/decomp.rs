//! Convex decomposition: a port of `quickDecomp` and `makeCCW` from poly-decomp 0.3.0, the library matter-js
//! (and so the game) uses to split concave polygons. It must give exactly the same pieces as the JS, down to the
//! last bit of every coordinate: the operations are kept in the same order, quirks included.
//!
//! poly-decomp is under the MIT license:
//!
//! > The MIT License (MIT)
//! >
//! > Copyright (c) 2013 Stefan Hedman
//! >
//! > Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
//! > documentation files (the "Software"), to deal in the Software without restriction, including without
//! > limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the
//! > Software, and to permit persons to whom the Software is furnished to do so, subject to the following
//! > conditions:
//! >
//! > The above copyright notice and this permission notice shall be included in all copies or substantial
//! > portions of the Software.
//! >
//! > THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT
//! > LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO
//! > EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN
//! > AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE
//! > OR OTHER DEALINGS IN THE SOFTWARE.

use crate::geom::Point;

/// The deepest recursion before giving up, like poly-decomp's default `maxlevel`.
const MAX_LEVEL: u32 = 100;

fn triangle_area(a: Point, b: Point, c: Point) -> f64 {
	((b.x - a.x) * (c.y - a.y)) - ((c.x - a.x) * (b.y - a.y))
}

fn is_left(a: Point, b: Point, c: Point) -> bool {
	triangle_area(a, b, c) > 0.0
}

fn is_left_on(a: Point, b: Point, c: Point) -> bool {
	triangle_area(a, b, c) >= 0.0
}

fn is_right(a: Point, b: Point, c: Point) -> bool {
	triangle_area(a, b, c) < 0.0
}

fn is_right_on(a: Point, b: Point, c: Point) -> bool {
	triangle_area(a, b, c) <= 0.0
}

fn sqdist(a: Point, b: Point) -> f64 {
	let dx = b.x - a.x;
	let dy = b.y - a.y;
	dx * dx + dy * dy
}

/// The vertex at `i`, wrapping around in both directions.
fn at(polygon: &[Point], i: isize) -> Point {
	let s = polygon.len() as isize;
	polygon[if i < 0 { (i % s + s) % s } else { i % s } as usize]
}

/// poly-decomp's `lineSegmentsIntersect`: touching segments intersect (unlike [`crate::geom`]'s).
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

	(0.0..=1.0).contains(&s) && (0.0..=1.0).contains(&t)
}

fn get_intersection_point(p1: Point, p2: Point, q1: Point, q2: Point) -> Point {
	let a1 = p2.y - p1.y;
	let b1 = p1.x - p2.x;
	let c1 = (a1 * p1.x) + (b1 * p1.y);
	let a2 = q2.y - q1.y;
	let b2 = q1.x - q2.x;
	let c2 = (a2 * q1.x) + (b2 * q1.y);
	let det = (a1 * b2) - (a2 * b1);

	// scalar_eq(det, 0, 0)
	if (det - 0.0).abs() <= 0.0 {
		Point { x: 0.0, y: 0.0 }
	} else {
		Point {
			x: ((b2 * c1) - (b1 * c2)) / det,
			y: ((a1 * c2) - (a2 * c1)) / det,
		}
	}
}

fn is_reflex(polygon: &[Point], i: isize) -> bool {
	is_right(at(polygon, i - 1), at(polygon, i), at(polygon, i + 1))
}

/// `b` isn't wrapped on purpose: poly-decomp compares it unwrapped with the edges' indices.
fn can_see2(polygon: &[Point], a: isize, b: isize) -> bool {
	let len = polygon.len() as isize;
	for i in 0..len {
		// ignore incident edges
		if i == a || i == b || (i + 1) % len == a || (i + 1) % len == b {
			continue;
		}
		if line_segments_intersect(
			at(polygon, a),
			at(polygon, b),
			at(polygon, i),
			at(polygon, i + 1),
		) {
			return false;
		}
	}
	true
}

/// Reorders the polygon counter-clockwise (in a y-up frame). Returns whether it was reversed.
pub fn make_ccw(polygon: &mut [Point]) -> bool {
	if polygon.is_empty() {
		return false;
	}
	let mut br = 0;
	// find bottom right point
	for i in 1..polygon.len() {
		if polygon[i].y < polygon[br].y
			|| (polygon[i].y == polygon[br].y && polygon[i].x > polygon[br].x)
		{
			br = i;
		}
	}

	let br = br as isize;
	// reverse poly if clockwise
	if is_left(at(polygon, br - 1), at(polygon, br), at(polygon, br + 1)) {
		false
	} else {
		polygon.reverse();
		true
	}
}

/// Splits a polygon (counter-clockwise, see [`make_ccw`]) into convex pieces. An empty result means it can't be
/// decomposed; a partial one is possible too, like in poly-decomp.
#[must_use]
pub fn quick_decomp(polygon: &[Point]) -> Vec<Vec<Point>> {
	let mut result = Vec::new();
	quick_decomp_into(polygon, &mut result, 0);
	result
}

fn append(target: &mut Vec<Point>, polygon: &[Point], from: isize, to: isize) {
	for i in from..to {
		target.push(polygon[i as usize]);
	}
}

#[allow(clippy::too_many_lines)]
fn quick_decomp_into(polygon: &[Point], result: &mut Vec<Vec<Point>>, level: u32) {
	if polygon.len() < 3 {
		return;
	}

	let level = level + 1;
	if level > MAX_LEVEL {
		return;
	}

	let len = polygon.len() as isize;
	let poly = polygon;
	// like in poly-decomp, these aren't reset between reflex vertices (only the first one is used anyway)
	let mut upper_int = Point { x: 0.0, y: 0.0 };
	let mut lower_int = Point { x: 0.0, y: 0.0 };
	let mut upper_index: isize = 0;
	let mut lower_index: isize = 0;
	let mut closest_index: isize = 0;
	let mut lower_poly = Vec::new();
	let mut upper_poly = Vec::new();

	for i in 0..len {
		if !is_reflex(poly, i) {
			continue;
		}
		let mut upper_dist = f64::MAX;
		let mut lower_dist = f64::MAX;

		for j in 0..len {
			// if line intersects with an edge
			if is_left(at(poly, i - 1), at(poly, i), at(poly, j))
				&& is_right_on(at(poly, i - 1), at(poly, i), at(poly, j - 1))
			{
				// find the point of intersection
				let p = get_intersection_point(
					at(poly, i - 1),
					at(poly, i),
					at(poly, j),
					at(poly, j - 1),
				);
				// make sure it's inside the poly
				if is_right(at(poly, i + 1), at(poly, i), p) {
					let d = sqdist(poly[i as usize], p);
					// keep only the closest intersection
					if d < lower_dist {
						lower_dist = d;
						lower_int = p;
						lower_index = j;
					}
				}
			}
			if is_left(at(poly, i + 1), at(poly, i), at(poly, j + 1))
				&& is_right_on(at(poly, i + 1), at(poly, i), at(poly, j))
			{
				let p = get_intersection_point(
					at(poly, i + 1),
					at(poly, i),
					at(poly, j),
					at(poly, j + 1),
				);
				if is_left(at(poly, i - 1), at(poly, i), p) {
					let d = sqdist(poly[i as usize], p);
					if d < upper_dist {
						upper_dist = d;
						upper_int = p;
						upper_index = j;
					}
				}
			}
		}

		if lower_index == (upper_index + 1) % len {
			// no vertex to connect to: cut in the middle (a Steiner point)
			let p = Point {
				x: f64::midpoint(lower_int.x, upper_int.x),
				y: f64::midpoint(lower_int.y, upper_int.y),
			};

			if i < upper_index {
				append(&mut lower_poly, poly, i, upper_index + 1);
				lower_poly.push(p);
				upper_poly.push(p);
				if lower_index != 0 {
					append(&mut upper_poly, poly, lower_index, len);
				}
				append(&mut upper_poly, poly, 0, i + 1);
			} else {
				if i != 0 {
					append(&mut lower_poly, poly, i, len);
				}
				append(&mut lower_poly, poly, 0, upper_index + 1);
				lower_poly.push(p);
				upper_poly.push(p);
				append(&mut upper_poly, poly, lower_index, i + 1);
			}
		} else {
			// connect to the closest vertex within the triangle
			if lower_index > upper_index {
				upper_index += len;
			}
			let mut closest_dist = f64::MAX;

			if upper_index < lower_index {
				return;
			}

			for j in lower_index..=upper_index {
				if is_left_on(at(poly, i - 1), at(poly, i), at(poly, j))
					&& is_right_on(at(poly, i + 1), at(poly, i), at(poly, j))
				{
					let d = sqdist(at(poly, i), at(poly, j));
					if d < closest_dist && can_see2(poly, i, j) {
						closest_dist = d;
						closest_index = j % len;
					}
				}
			}

			if i < closest_index {
				append(&mut lower_poly, poly, i, closest_index + 1);
				if closest_index != 0 {
					append(&mut upper_poly, poly, closest_index, len);
				}
				append(&mut upper_poly, poly, 0, i + 1);
			} else {
				if i != 0 {
					append(&mut lower_poly, poly, i, len);
				}
				append(&mut lower_poly, poly, 0, closest_index + 1);
				append(&mut upper_poly, poly, closest_index, i + 1);
			}
		}

		// solve smallest poly first
		if lower_poly.len() < upper_poly.len() {
			quick_decomp_into(&lower_poly, result, level);
			quick_decomp_into(&upper_poly, result, level);
		} else {
			quick_decomp_into(&upper_poly, result, level);
			quick_decomp_into(&lower_poly, result, level);
		}

		return;
	}

	result.push(polygon.to_vec());
}

/// poly-decomp's `collinear`: with a threshold angle (radians), whether the turn at `b` is smaller than it;
/// without, whether the three points are exactly aligned.
fn collinear(a: Point, b: Point, c: Point, threshold_angle: f64) -> bool {
	if threshold_angle == 0.0 {
		return triangle_area(a, b, c) == 0.0;
	}
	let ab = Point {
		x: b.x - a.x,
		y: b.y - a.y,
	};
	let bc = Point {
		x: c.x - b.x,
		y: c.y - b.y,
	};
	let dot = ab.x * bc.x + ab.y * bc.y;
	let mag_a = (ab.x * ab.x + ab.y * ab.y).sqrt();
	let mag_b = (bc.x * bc.x + bc.y * bc.y).sqrt();
	let angle = (dot / (mag_a * mag_b)).acos();
	angle < threshold_angle
}

/// Removes the vertices where the polygon turns by less than `threshold_angle` (radians), keeping at least 3.
/// Returns how many were removed. matter-js does it with 0.01 before decomposing a concave polygon.
pub fn remove_collinear_points(polygon: &mut Vec<Point>, threshold_angle: f64) -> usize {
	let mut removed = 0;
	let mut i = polygon.len() as isize - 1;
	while polygon.len() > 3 && i >= 0 {
		if collinear(
			at(polygon, i - 1),
			at(polygon, i),
			at(polygon, i + 1),
			threshold_angle,
		) {
			// remove the middle point
			let len = polygon.len() as isize;
			polygon.remove((i % len) as usize);
			removed += 1;
		}
		i -= 1;
	}
	removed
}

/// Removes the vertices equal (within `precision`) to an earlier one. A quirk is kept from poly-decomp: after a
/// removal, the comparisons go on, and can remove the vertex that took its place. matter-js does it with 0.01.
pub fn remove_duplicate_points(polygon: &mut Vec<Point>, precision: f64) {
	let eq = |a: Point, b: Point| (a.x - b.x).abs() <= precision && (a.y - b.y).abs() <= precision;
	for i in (1..polygon.len()).rev() {
		let pi = polygon[i];
		for j in (0..i).rev() {
			if eq(pi, polygon[j]) && i < polygon.len() {
				polygon.remove(i);
			}
		}
	}
}
