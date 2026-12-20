//! Levels read as typed values, without losing anything the game uses.

use std::{fs, path::PathBuf};

use level::{Ammo, Entity, Level, MAX_TIMING, Shape, Slot};

fn read(path: &PathBuf) -> Level {
	serde_json::from_str(&fs::read_to_string(path).unwrap())
		.unwrap_or_else(|e| panic!("{}: {e}", path.display()))
}

#[test]
fn reads_the_example_levels() {
	let dir = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/parity");
	let example = read(&dir.join("example.json"));

	assert_eq!(example.entities.len(), 25);
	let Entity::Player(player) = &example.entities[3] else {
		panic!("{:?}", example.entities[3])
	};
	let Ammo::Magazine(magazine) = &player.ammo else {
		panic!("{:?}", player.ammo)
	};
	assert_eq!(magazine[2], Slot::Empty);
	assert!(example.entities.iter().any(
		|entity| matches!(entity, Entity::Deadly(block) if matches!(block.shape, Shape::Circle { .. }))
	));

	read(&dir.join("sample.json"));
}

/// With `LEVELS_DIR` set: every level in it reads (the game's built-in levels are in the game's repository).
#[test]
fn reads_every_level_of_levels_dir() {
	let Some(dir) = std::env::var_os("LEVELS_DIR") else {
		return;
	};
	let mut count = 0;
	for file in fs::read_dir(dir).unwrap() {
		let path = file.unwrap().path();
		if path.extension().is_some_and(|e| e == "json") {
			let level = read(&path);
			// round trip: what's written reads back the same
			let again: Level =
				serde_json::from_str(&serde_json::to_string(&level).unwrap()).unwrap();
			assert_eq!(level, again, "{}", path.display());
			count += 1;
		}
	}
	assert!(count > 0);
}

#[test]
fn timings_stop_at_the_longest_time() {
	let level = |timings: &str| {
		format!(r#"{{"formatVersion": 0, "name": "t", "timings": {timings}, "entities": []}}"#)
	};
	let issues = |timings: &str| -> Vec<String> {
		let json: serde_json::Value = serde_json::from_str(&level(timings)).unwrap();
		level::validate_level(&json)
			.err()
			.unwrap_or_default()
			.into_iter()
			.map(|issue| issue.path)
			.collect()
	};
	assert_eq!(
		issues(&format!("[{MAX_TIMING}, {MAX_TIMING}]")),
		Vec::<String>::new()
	);
	assert_eq!(issues(&format!("[{}, 0]", MAX_TIMING + 1)), ["/timings/0"]);
	assert_eq!(issues("[1e222, 1e222]"), ["/timings/0", "/timings/1"]);
	// the longest is read as is
	let read: Level = serde_json::from_str(&level(&format!("[{MAX_TIMING}, 0]"))).unwrap();
	assert_eq!(read.timings, [MAX_TIMING, 0]);
}

/// What the validator accepts must read: whole numbers may be written like JavaScript prints or accepts them
/// (`2.0`, `1e3`), and nothing caps a font size or a format version.
#[test]
fn reads_whole_numbers_however_they_are_written() {
	let json = r#"{"formatVersion": 1.0, "name": "t", "timings": [1e3, 2.0], "entities": [
		{"type": "paint", "params": {"fillColor": 255.0, "vertices": [{"x": 0, "y": 0}, {"x": 1, "y": 0}, {"x": 0, "y": 1}]}},
		{"type": "text", "params": {"x": 0, "y": 0, "copy": {"en": "hi"}, "anchor": {"x": 0, "y": 0},
			"fillColor": 16777215.0, "fontSize": 1e10}}
	]}"#;
	let value: serde_json::Value = serde_json::from_str(json).unwrap();
	assert_eq!(level::validate_level(&value), Ok(1));

	let read: Level = serde_json::from_str(json).unwrap();
	assert_eq!(read.format_version, 1);
	assert_eq!(read.timings, [1000, 2]);
	let Entity::Paint(paint) = &read.entities[0] else {
		panic!("{:?}", read.entities[0])
	};
	assert_eq!(paint.fill_color, 255);
	let Entity::Text(text) = &read.entities[1] else {
		panic!("{:?}", read.entities[1])
	};
	assert_eq!(text.fill_color, 0xff_ff_ff);
	// larger than fits: the largest that does
	assert_eq!(text.font_size, u32::MAX);

	// still numbers only, and whole ones
	for timings in ["[1.5, 0]", r#"["2", 0]"#, "[-1, 0]"] {
		let json = format!(r#"{{"name": "t", "timings": {timings}, "entities": []}}"#);
		assert!(serde_json::from_str::<Level>(&json).is_err(), "{timings}");
	}
}
