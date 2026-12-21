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
