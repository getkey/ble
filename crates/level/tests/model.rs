//! Levels read as typed values, without losing anything the game uses.

use std::{fs, path::PathBuf};

use level::{Ammo, Entity, Level, Shape, Slot, parse};

fn read(path: &PathBuf) -> Level {
	parse(&fs::read_to_string(path).unwrap())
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
	// all of them, to see every way levels fail
	let mut failures = Vec::new();
	for file in fs::read_dir(dir).unwrap() {
		let path = file.unwrap().path();
		if path.extension().is_some_and(|e| e == "json") {
			count += 1;
			let level = match parse(&fs::read_to_string(&path).unwrap()) {
				Ok(level) => level,
				Err(e) => {
					failures.push(format!("{}: {e}", path.display()));
					continue;
				}
			};
			// round trip: what's written reads back the same
			let again: Level =
				serde_json::from_str(&serde_json::to_string(&level).unwrap()).unwrap();
			assert_eq!(level, again, "{}", path.display());
		}
	}
	assert!(count > 0);
	assert!(failures.is_empty(), "{} of {count} levels don't read:\n{}", failures.len(), failures.join("\n"));
}

#[test]
fn reads_timings_past_u64() {
	let level: Level = serde_json::from_str(r#"{"name":"a","timings":[1.0000000000000002e+222,0],"entities":[]}"#).unwrap();
	assert_eq!(level.timings, [1.000_000_000_000_000_2e222, 0.0]);
}

#[test]
fn a_key_given_twice_keeps_its_last_value() {
	let level = parse(
		r#"{"name":"a","timings":[0,0],"entities":[{"type":"ice","params":{"x":1,"y":2,"radius":5,"radius":10,"isStatic":true}}]}"#,
	)
	.unwrap();
	let Entity::Ice(block) = &level.entities[0] else { panic!() };
	assert_eq!(block.shape, Shape::Circle { x: 1.0, y: 2.0, radius: 10.0 });
}
