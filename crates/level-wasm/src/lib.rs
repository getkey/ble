//! The level crate for the editor. Documents cross as JSON strings, polygons as flat `[x0, y0, x1, y1…]` arrays;
//! src/utils/level.ts wraps this with the API bombhopperio-level-tools had.

use level::{Issue, Point, geom};
use serde::Serialize;
use wasm_bindgen::prelude::wasm_bindgen;

#[derive(Serialize)]
#[serde(untagged)]
enum Verdict {
	Valid {
		#[serde(rename = "formatVersion")]
		format_version: u64,
	},
	Invalid {
		issues: Vec<Issue>,
	},
}

fn verdict(
	json: &str,
	validate: impl FnOnce(&serde_json::Value) -> Result<u64, Vec<Issue>>,
) -> String {
	let result = match serde_json::from_str(json) {
		Ok(document) => validate(&document),
		Err(error) => Err(vec![Issue {
			path: String::new(),
			message: format!("not JSON: {error}"),
		}]),
	};
	let verdict = match result {
		Ok(format_version) => Verdict::Valid { format_version },
		Err(issues) => Verdict::Invalid { issues },
	};
	serde_json::to_string(&verdict).expect("a verdict serializes")
}

/// `{"formatVersion": n}` if the level is valid, `{"issues": [{"path", "message"}…]}` otherwise.
#[wasm_bindgen(js_name = validateLevel)]
#[must_use]
pub fn validate_level(level_json: &str) -> String {
	verdict(level_json, level::validate_level)
}

/// `{"formatVersion": 0}` if the prefab is valid, `{"issues": […]}` otherwise.
#[wasm_bindgen(js_name = validatePrefab)]
#[must_use]
pub fn validate_prefab(prefab_json: &str) -> String {
	verdict(prefab_json, |prefab| {
		level::validate_prefab(prefab).map(|()| 0)
	})
}

fn points(coordinates: &[f64]) -> Vec<Point> {
	coordinates
		.as_chunks::<2>()
		.0
		.iter()
		.map(|&[x, y]| Point { x, y })
		.collect()
}

#[wasm_bindgen(js_name = polygonIsSimple)]
#[must_use]
pub fn polygon_is_simple(coordinates: &[f64]) -> bool {
	geom::polygon_is_simple(&points(coordinates))
}

#[wasm_bindgen(js_name = polygonArea)]
#[must_use]
pub fn polygon_area(coordinates: &[f64]) -> f64 {
	geom::polygon_area(&points(coordinates))
}

#[wasm_bindgen(js_name = canBeDecomposed)]
#[must_use]
pub fn can_be_decomposed(coordinates: &[f64]) -> bool {
	geom::can_be_decomposed(&points(coordinates))
}

/// The first rule the polygon breaks (the validator's message), or `undefined` if it is valid.
/// Doesn't check the vertex count: the validator requires at least 3.
#[wasm_bindgen(js_name = polygonProblem)]
#[must_use]
pub fn polygon_problem(coordinates: &[f64]) -> Option<String> {
	level::validate::polygon_problem(&points(coordinates)).map(str::to_owned)
}

#[cfg(test)]
mod tests {
	use super::*;

	#[test]
	fn verdicts() {
		assert_eq!(
			validate_level(r#"{"name":"a","timings":[2,1],"entities":[]}"#),
			r#"{"formatVersion":0}"#
		);
		assert_eq!(
			validate_level(r#"{"name":"","timings":[2,1],"entities":[]}"#),
			r#"{"issues":[{"path":"/name","message":"must not be empty"}]}"#
		);
		assert!(validate_level("{").starts_with(r#"{"issues":[{"path":"","message":"not JSON"#));
		assert_eq!(validate_prefab("[]"), r#"{"formatVersion":0}"#);
	}

	#[test]
	fn polygons() {
		let square = [0.0, 0.0, 10.0, 0.0, 10.0, 10.0, 0.0, 10.0];
		assert!(polygon_is_simple(&square));
		assert_eq!(polygon_area(&square), 100.0);
		assert!(can_be_decomposed(&square));
		let bowtie = [0.0, 0.0, 10.0, 10.0, 10.0, 0.0, 0.0, 10.0];
		assert!(!polygon_is_simple(&bowtie));
	}
}
