//! A magazine (next shot last) can't have empty slots after Hoppi's last shot: clicking them does nothing.

use level::{Issue, validate_level, validate_prefab};
use serde_json::{Value, json};

fn hoppi(magazine: &Value) -> Value {
	json!({"type": "player", "params": {"x": 0, "y": 0, "angle": 0, "magazine": magazine}})
}

fn issues(magazine: &Value) -> Vec<Issue> {
	let level = json!({"name": "t", "timings": [2, 1], "entities": [hoppi(magazine)]});
	validate_level(&level).err().unwrap_or_default()
}

#[test]
fn no_empty_slot_after_the_last_shot() {
	for magazine in [
		json!(["empty", "bullet"]),
		json!(["empty", "empty", "grenade", "empty", "bullet"]),
		json!(["empty"]),
	] {
		assert_eq!(
			issues(&magazine),
			[Issue {
				path: "/entities/0/params/magazine/0".to_owned(),
				message: "must not be empty: nothing is shot after it".to_owned(),
			}],
			"{magazine}"
		);
	}
	assert!(validate_prefab(&json!([hoppi(&json!(["empty", "bullet"]))])).is_err());
}

#[test]
fn empty_slots_before_a_shot_are_allowed() {
	for magazine in [
		json!([]),
		json!(["bullet"]),
		json!(["bullet", "empty"]),
		json!(["grenade", "empty", "bullet", "empty", "empty"]),
	] {
		assert_eq!(issues(&magazine), [], "{magazine}");
	}
}
