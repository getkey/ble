//! The editor's clipboard format (see `level::prefab`), in its own wasm module: the LZMA codec is most of its size,
//! so the editor loads it on the first copy or paste rather than at startup. Entities cross as JSON strings; they are
//! validated by the level module (`validatePrefab`), not here.

use wasm_bindgen::prelude::wasm_bindgen;

/// Prefab text for `entities_json`, a JSON array of entities.
///
/// # Errors
/// If `entities_json` isn't JSON.
#[wasm_bindgen(js_name = encodePrefab)]
pub fn encode_prefab(entities_json: &str) -> Result<String, String> {
	let entities: serde_json::Value =
		serde_json::from_str(entities_json).map_err(|error| format!("not JSON: {error}"))?;
	level::prefab::encode(&entities)
}

/// The JSON of what prefab text holds (not validated).
///
/// # Errors
/// If `text` isn't prefab text: wrong prefix, base64, LZMA or msgpack, or too big once decompressed.
#[wasm_bindgen(js_name = decodePrefab)]
pub fn decode_prefab(text: &str) -> Result<String, String> {
	level::prefab::decode(text).map(|entities| entities.to_string())
}
