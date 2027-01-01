//! The crate answers like the JS it replaces (bombhopperio-level-tools 0.13.4, poly-decomp 0.3.0), on the fixtures
//! tests/parity/generate.mjs recorded from them.

use std::{fs, path::Path};

use level::{Point, decomp, geom, validate_level};
use serde::Deserialize;
use serde_json::Value;

/// From tests/parity, or from `PARITY_DIR` for a one-off run on fixtures generated elsewhere (see generate.mjs).
fn fixture(name: &str) -> String {
	let dir = std::env::var_os("PARITY_DIR").map_or_else(
		|| Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/parity"),
		Into::into,
	);
	fs::read_to_string(dir.join(name)).unwrap()
}

fn points(raw: &[[f64; 2]]) -> Vec<Point> {
	raw.iter().map(|&[x, y]| Point { x, y }).collect()
}

/// Exact comparison, except for the sign of zeros: JSON.stringify writes -0 as 0.
fn same(a: &[Point], b: &[Point]) -> bool {
	let eq = |a: f64, b: f64| a == b || (a.is_nan() && b.is_nan());
	a.len() == b.len() && a.iter().zip(b).all(|(a, b)| eq(a.x, b.x) && eq(a.y, b.y))
}

#[derive(Deserialize)]
struct PolygonCase {
	vertices: Vec<[f64; 2]>,
	simple: bool,
	area: f64,
	decomposable: bool,
	ccw: Vec<[f64; 2]>,
	pieces: Vec<Vec<[f64; 2]>>,
	cleaned: Vec<[f64; 2]>,
}

#[test]
fn polygons_like_level_tools_and_poly_decomp() {
	let cases: Vec<PolygonCase> = serde_json::from_str(&fixture("polygons.json")).unwrap();
	let mut failures = Vec::new();

	for (i, case) in cases.iter().enumerate() {
		let vertices = points(&case.vertices);
		let mut ccw = vertices.clone();
		decomp::make_ccw(&mut ccw);
		let pieces = decomp::quick_decomp(&ccw);
		let expected_pieces: Vec<Vec<Point>> =
			case.pieces.iter().map(|piece| points(piece)).collect();

		let mut wrong = Vec::new();
		if geom::polygon_is_simple(&vertices) != case.simple {
			wrong.push("simple");
		}
		if geom::polygon_area(&vertices) != case.area {
			wrong.push("area");
		}
		if geom::can_be_decomposed(&vertices) != case.decomposable {
			wrong.push("decomposable");
		}
		if !same(&ccw, &points(&case.ccw)) {
			wrong.push("ccw");
		}
		if pieces.len() != expected_pieces.len()
			|| !pieces.iter().zip(&expected_pieces).all(|(a, b)| same(a, b))
		{
			wrong.push("pieces");
		}
		let mut cleaned = ccw.clone();
		decomp::remove_collinear_points(&mut cleaned, 0.01);
		decomp::remove_duplicate_points(&mut cleaned, 0.01);
		if !same(&cleaned, &points(&case.cleaned)) {
			wrong.push("cleaned");
		}
		if !wrong.is_empty() {
			failures.push(format!("polygon {i} {:?}: {wrong:?}", case.vertices));
		}
	}

	assert!(
		failures.is_empty(),
		"{} of {} polygons differ:\n{}",
		failures.len(),
		cases.len(),
		failures.join("\n")
	);
}

#[derive(Deserialize)]
struct LevelCases {
	bases: Vec<String>,
	levels: Vec<LevelCase>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LevelCase {
	base: String,
	changes: Vec<Change>,
	valid: bool,
	format_version: Option<u64>,
	first_error: Option<String>,
}

#[derive(Deserialize)]
struct Change {
	pointer: String,
	/// the key is removed (or the array item), instead of set to `value`
	#[serde(default)]
	delete: bool,
	#[serde(default)]
	value: Value,
}

/// Applies a change like the generator did in JS.
fn apply(document: &mut Value, change: &Change) {
	let (parent, key) = change.pointer.rsplit_once('/').unwrap();
	let parent = if parent.is_empty() {
		document
	} else {
		let shown = document.to_string();
		document
			.pointer_mut(parent)
			.unwrap_or_else(|| panic!("no {parent} in {shown:.300}"))
	};
	match (parent, (!change.delete).then_some(&change.value)) {
		(Value::Object(object), None) => {
			object.remove(key);
		}
		(Value::Object(object), Some(value)) => {
			object.insert(key.to_owned(), value.clone());
		}
		(Value::Array(array), None) => {
			// like splice: past the end, nothing happens
			let index: usize = key.parse().unwrap();
			if index < array.len() {
				array.remove(index);
			}
		}
		(Value::Array(array), Some(value)) => {
			let index: usize = key.parse().unwrap();
			if index == array.len() {
				array.push(value.clone());
			} else {
				array[index] = value.clone();
			}
		}
		(parent, _) => panic!("can't change {} in {parent}", change.pointer),
	}
}

/// Whether a magazine has empty slots after the last shot (the next shot is stored last).
fn has_empty_last_slot(level: &Value) -> bool {
	level["entities"]
		.as_array()
		.is_some_and(|entities| entities.iter().any(|e| e["params"]["magazine"][0] == "empty"))
}

#[test]
fn levels_like_level_tools() {
	let cases: LevelCases = serde_json::from_str(&fixture("levels.json")).unwrap();
	let bases: Vec<(String, Value)> = cases
		.bases
		.iter()
		.map(|name| {
			(
				name.clone(),
				serde_json::from_str(&fixture(&format!("{name}.json"))).unwrap(),
			)
		})
		.collect();
	let mut failures = Vec::new();

	for (i, case) in cases.levels.iter().enumerate() {
		let mut document = bases
			.iter()
			.find(|(name, _)| *name == case.base)
			.unwrap()
			.1
			.clone();
		for change in &case.changes {
			apply(&mut document, change);
		}

		let result = validate_level(&document);
		// the one rule level-tools doesn't have (tests/magazine.rs)
		if case.valid && has_empty_last_slot(&document) {
			if result.is_ok() {
				failures.push(format!("level {i} ({}): has an empty last slot, but is accepted", case.base));
			}
			continue;
		}
		let agrees = match &result {
			Ok(version) => case.valid && case.format_version == Some(*version),
			Err(_) => !case.valid,
		};
		if !agrees {
			let changes: Vec<String> = case
				.changes
				.iter()
				.map(|c| {
					if c.delete {
						format!("delete {}", c.pointer)
					} else {
						format!("{} = {}", c.pointer, c.value)
					}
				})
				.collect();
			failures.push(format!(
				"level {i} ({}, {}): level-tools says {}, the crate {result:?}",
				case.base,
				changes.join(", "),
				case.first_error.as_deref().unwrap_or("valid"),
			));
		}
	}

	assert!(
		failures.is_empty(),
		"{} of {} levels differ:\n{}",
		failures.len(),
		cases.levels.len(),
		failures.join("\n")
	);
}
