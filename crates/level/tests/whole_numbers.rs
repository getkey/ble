//! Whole numbers must be written as integers (`2`, not `2.0` or `2e0`) and fit what the game reads them into:
//! whatever the validator accepts then reads as a typed level.

use level::{Level, validate_level};
use serde_json::Value;

const VERTICES: &str = r#"[{"x": 0, "y": 0}, {"x": 1, "y": 0}, {"x": 0, "y": 1}]"#;

/// A valid level, with `field` (one of the whole-number fields) written as `number`
fn level(field: &str, number: &str) -> String {
	let value = |name: &str, default: &str| if name == field { number.to_owned() } else { default.to_owned() };
	format!(
		r#"{{"formatVersion": {}, "name": "t", "timings": [{}, {}], "entities": [
			{{"type": "paint", "params": {{"fillColor": {}, "vertices": {VERTICES}}}}},
			{{"type": "text", "params": {{"x": 0, "y": 0, "copy": {{"en": "hi"}}, "anchor": {{"x": 0, "y": 0}},
				"fillColor": {}, "fontSize": {}}}}}
		]}}"#,
		value("formatVersion", "1"),
		value("timings/0", "2000"),
		value("timings/1", "1000"),
		value("paint fillColor", "255"),
		value("text fillColor", "16777215"),
		value("fontSize", "16"),
	)
}

fn issues(json: &str) -> Vec<String> {
	let value: Value = serde_json::from_str(json).unwrap();
	match validate_level(&value) {
		Ok(_) => Vec::new(),
		Err(issues) => issues.iter().map(|issue| format!("{}: {}", issue.path, issue.message)).collect(),
	}
}

const FIELDS: [(&str, &str); 6] = [
	("formatVersion", "/formatVersion"),
	("timings/0", "/timings/0"),
	("timings/1", "/timings/1"),
	("paint fillColor", "/entities/0/params/fillColor"),
	("text fillColor", "/entities/1/params/fillColor"),
	("fontSize", "/entities/1/params/fontSize"),
];

#[test]
fn the_example_reads() {
	let json = level("", "");
	assert_eq!(issues(&json), Vec::<String>::new());
	serde_json::from_str::<Level>(&json).unwrap();
}

#[test]
fn whole_numbers_written_otherwise_are_refused() {
	for (field, path) in FIELDS {
		for number in ["1.0", "1e0", "1E0", "10e-1"] {
			let found = issues(&level(field, number));
			assert!(
				found.iter().any(|issue| issue == &format!("{path}: must be an integer")),
				"{field} = {number}: {found:?}"
			);
		}
	}
}

#[test]
fn a_font_size_is_at_most_100_000() {
	assert_eq!(issues(&level("fontSize", "100000")), Vec::<String>::new());
	assert_eq!(
		issues(&level("fontSize", "100001")),
		["/entities/1/params/fontSize: must be <= 100000"]
	);
	assert_eq!(
		issues(&level("fontSize", "10000000000")),
		["/entities/1/params/fontSize: must be <= 100000"]
	);
}

/// Whatever the validator accepts reads, at the limits too
#[test]
fn what_is_accepted_reads() {
	for (field, number) in [
		("formatVersion", "18446744073709551615"),
		("timings/0", "9007199254740991"),
		("fontSize", "100000"),
		("paint fillColor", "0"),
		("text fillColor", "16777215"),
	] {
		let json = level(field, number);
		assert_eq!(issues(&json), Vec::<String>::new(), "{field} = {number}");
		serde_json::from_str::<Level>(&json).unwrap_or_else(|e| panic!("{field} = {number}: {e}"));
	}
}
