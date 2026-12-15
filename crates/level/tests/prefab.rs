//! The clipboard format against prefabs the editor's JS made (prefab/prefabs.json, from prefab/generate.mjs).

use std::fs;
use std::path::Path;

use level::prefab::{PREFIX, decode, encode};
use serde_json::Value;

struct Fixture {
	name: String,
	entities: Value,
	prefab: String,
}

fn fixtures() -> Vec<Fixture> {
	let path = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/prefab/prefabs.json");
	let all: Vec<Value> = serde_json::from_str(&fs::read_to_string(path).unwrap()).unwrap();
	all.into_iter()
		.map(|fixture| Fixture {
			name: fixture["name"].as_str().unwrap().to_owned(),
			entities: fixture["entities"].clone(),
			prefab: fixture["prefab"].as_str().unwrap().to_owned(),
		})
		.collect()
}

#[test]
fn reads_what_the_js_wrote() {
	for fixture in fixtures() {
		let decoded = decode(&fixture.prefab).unwrap_or_else(|error| panic!("{}: {error}", fixture.name));
		assert_eq!(decoded, fixture.entities, "{}", fixture.name);
		level::validate_prefab(&decoded).unwrap_or_else(|issues| panic!("{}: {issues:?}", fixture.name));
	}
}

#[test]
fn reads_back_what_it_writes() {
	for fixture in fixtures() {
		let prefab = encode(&fixture.entities).unwrap();
		assert!(prefab.starts_with(PREFIX));
		assert_eq!(decode(&prefab).unwrap(), fixture.entities, "{}", fixture.name);
	}
}

/// Same header as the JS: properties byte 93, 64 KiB dictionary, the exact size (so older decoders need nothing new).
#[test]
fn writes_the_same_header() {
	for fixture in fixtures() {
		let mine = header(&encode(&fixture.entities).unwrap());
		let theirs = header(&fixture.prefab);
		assert_eq!(mine, theirs, "{}", fixture.name);
	}
}

fn header(prefab: &str) -> Vec<u8> {
	use base64::Engine;
	let bytes = base64::engine::general_purpose::STANDARD.decode(&prefab[PREFIX.len()..]).unwrap();
	bytes[..13].to_vec()
}

/// For the size report (`-- --nocapture`), and for the JS to read what Rust wrote: `PREFAB_OUT=<file>`.
#[test]
fn compares_sizes() {
	let mut written = Vec::new();
	let (mut js_total, mut rust_total) = (0, 0);
	for fixture in fixtures() {
		let prefab = encode(&fixture.entities).unwrap();
		js_total += fixture.prefab.len();
		rust_total += prefab.len();
		if ["sample", "example", "many", "unicode"].contains(&fixture.name.as_str()) {
			println!("{:>8}: js {:>6} chars, rust {:>6}", fixture.name, fixture.prefab.len(), prefab.len());
		}
		written.push(serde_json::json!({ "name": fixture.name, "entities": fixture.entities, "prefab": prefab }));
	}
	println!("   total: js {js_total:>6} chars, rust {rust_total:>6}");
	if let Ok(out) = std::env::var("PREFAB_OUT") {
		fs::write(out, serde_json::to_string(&written).unwrap()).unwrap();
	}
}

#[test]
fn refuses_what_isnt_a_prefab() {
	assert!(decode("hello").is_err());
	assert!(decode(&format!("{PREFIX}not base64!")).is_err());
	assert!(decode(&format!("{PREFIX}AAAA")).is_err());
	// cut short
	let prefab = encode(&serde_json::json!([{ "type": "normal" }])).unwrap();
	assert!(decode(&prefab[..prefab.len() - 8]).is_err());
}

/// A small paste that decompresses to more than 16 MiB is refused, not decompressed.
#[test]
fn refuses_a_decompression_bomb() {
	let bomb = encode(&Value::String("a".repeat(17 << 20))).unwrap();
	assert!(bomb.len() < 200_000, "{}", bomb.len());
	assert_eq!(decode(&bomb).unwrap_err(), "too big");
}
