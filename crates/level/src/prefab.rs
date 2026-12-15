//! Prefabs: entities copied to the clipboard, as text (a data URL) that pastes into any editor.
//!
//! `data:application/vnd.bombhopperio-prefab+msgpack;compression=lzma;base64,…`: the entities (an array, as in a
//! level) as msgpack, compressed in the .lzma ("LZMA alone") format, in standard base64. The editor wrote these
//! with the `lzma` npm package (mode 1); [`decode`] reads those, and [`encode`] writes the same format, with the same
//! LZMA settings, so the editors that use that package read them too (tests/prefab.rs checks both ways).
//!
//! What a prefab holds isn't checked here: see [`crate::validate_prefab`].

use std::io::{Read, Write};

use base64::Engine;
use base64::engine::general_purpose::STANDARD as BASE64;
use lzma_rust2::{LzmaOptions, LzmaReader, LzmaWriter};
use serde_json::Value;

pub const PREFIX: &str = "data:application/vnd.bombhopperio-prefab+msgpack;compression=lzma;base64,";

/// The header the `lzma` npm package's mode 1 writes, which every prefab so far was written with: lc=3, lp=0, pb=2
/// (properties byte 93) and a 64 KiB dictionary. Preset 6 (normal mode, no faster) compresses the fixtures a bit
/// better than that package; the dictionary stays small, as prefabs are.
const DICT_SIZE: u32 = 1 << 16;
const PRESET: u32 = 6;

/// Pasted text is untrusted: a few bytes of LZMA can claim gigabytes. A prefab of a whole big level is well under this.
const MAX_DECOMPRESSED: u64 = 16 << 20;
/// The decoder's memory (mostly its dictionary): what any sensible .lzma header asks for, and no more.
const MAX_DECODER_MEMORY_KIB: u32 = 64 << 10;

/// Writes `entities` (a JSON array) as prefab text.
///
/// # Errors
/// If msgpack or LZMA fails, which they don't for JSON values (kept as an error rather than a panic).
pub fn encode(entities: &Value) -> Result<String, String> {
	let packed = rmp_serde::to_vec(entities).map_err(|error| format!("msgpack: {error}"))?;
	let mut options = LzmaOptions::with_preset(PRESET);
	options.dict_size = DICT_SIZE;
	let mut writer = LzmaWriter::new_use_header(Vec::new(), &options, Some(packed.len() as u64))
		.map_err(|error| format!("lzma: {error}"))?;
	writer.write_all(&packed).map_err(|error| format!("lzma: {error}"))?;
	let compressed = writer.finish().map_err(|error| format!("lzma: {error}"))?;
	Ok(format!("{PREFIX}{}", BASE64.encode(compressed)))
}

/// Reads prefab text back to its JSON value (not validated).
///
/// # Errors
/// If the text isn't a prefab: wrong prefix, base64, LZMA or msgpack, or too big once decompressed.
pub fn decode(text: &str) -> Result<Value, String> {
	let base64 = text.trim().strip_prefix(PREFIX).ok_or("not a prefab")?;
	let compressed = BASE64.decode(base64).map_err(|error| format!("base64: {error}"))?;
	let reader = LzmaReader::new_mem_limit(compressed.as_slice(), MAX_DECODER_MEMORY_KIB, None)
		.map_err(|error| format!("lzma: {error}"))?;
	let mut packed = Vec::new();
	// one byte more than allowed, to tell "too big" from "exactly the limit"
	reader
		.take(MAX_DECOMPRESSED + 1)
		.read_to_end(&mut packed)
		.map_err(|error| format!("lzma: {error}"))?;
	if packed.len() as u64 > MAX_DECOMPRESSED {
		return Err("too big".to_owned());
	}
	rmp_serde::from_slice(&packed).map_err(|error| format!("msgpack: {error}"))
}
