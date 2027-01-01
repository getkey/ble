//! Validation of the levels players make (and of prefabs, the editor's reusable groups of entities).
//!
//! The rules are bombhopperio-level-tools' JSON schema and polygon checks, as published in 0.13.4 (the version the
//! API and the editor run), kept identical so that a level is accepted exactly when it was before, but for one rule
//! added since: no empty slots after Hoppi's last shot. The other differences are in reporting: every problem is listed,
//! each with the JSON pointer of where it is, instead of the first one.
//!
//! Levels saved before these rules may not pass (blocks with an `angle`, door destinations that aren't level ids): read
//! those with [`crate::Level`], which is lenient.

use serde::Serialize;
use serde_json::{Map, Value};

use crate::geom::{self, Point};
use crate::model::MAX_TIMING;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Issue {
	/// JSON pointer to the faulty value, like `/entities/3/params/vertices` (empty for the whole document)
	pub path: String,
	pub message: String,
}

const BLOCK_TYPES: [&str; 5] = ["normal", "ice", "bouncy", "breakable", "deadly"];
const MAX_COLOR: f64 = 16_777_215.0;
/// Larger than any honest level's (21,010 in December 2026), and it fits the u32 a typed level reads it into
const MAX_FONT_SIZE: f64 = 100_000.0;

struct Validator {
	issues: Vec<Issue>,
}

/// Validates a level. On success, returns its format version (0 when it has none).
///
/// # Errors
/// Every rule the level breaks.
pub fn validate_level(level: &Value) -> Result<u64, Vec<Issue>> {
	let mut v = Validator { issues: Vec::new() };
	let format_version = v.level(level);
	if v.issues.is_empty() {
		Ok(format_version)
	} else {
		Err(v.issues)
	}
}

/// Validates a prefab: a list of entities.
///
/// # Errors
/// Every rule the prefab breaks.
pub fn validate_prefab(prefab: &Value) -> Result<(), Vec<Issue>> {
	let mut v = Validator { issues: Vec::new() };
	match prefab {
		Value::Array(entities) => {
			for (i, entity) in entities.iter().enumerate() {
				v.entity(&format!("/{i}"), entity);
			}
		}
		_ => v.issue("", "must be an array"),
	}
	if v.issues.is_empty() {
		Ok(())
	} else {
		Err(v.issues)
	}
}

/// The number, if it's written as an integer that fits 64 bits (`3`, not `3.0` or `3e0`, which typed readers refuse).
fn as_integer(value: &Value) -> Option<f64> {
	value
		.as_i64()
		.map(|n| n as f64)
		.or_else(|| value.as_u64().map(|n| n as f64))
}

/// Like ajv-formats' `uuid` (case-insensitive, `urn:uuid:` prefix included).
fn is_uuid(s: &str) -> bool {
	let prefix = "urn:uuid:";
	let s = match s.get(..prefix.len()) {
		Some(start) if start.eq_ignore_ascii_case(prefix) => &s[prefix.len()..],
		_ => s,
	};
	let groups: Vec<&str> = s.split('-').collect();
	groups.len() == 5
		&& groups
			.iter()
			.zip([8, 4, 4, 4, 12])
			.all(|(group, len)| group.len() == len && group.chars().all(|c| c.is_ascii_hexdigit()))
}

/// The first polygon rule the vertices break, in level-tools' order.
#[must_use]
pub fn polygon_problem(vertices: &[Point]) -> Option<&'static str> {
	if !geom::polygon_is_simple(vertices) {
		Some("Complex polygons aren't allowed")
	} else if geom::has_equal_consecutive_vertices(vertices) {
		Some("Consecutive vertices can't have the same position")
	} else if geom::polygon_area(vertices) <= 0.0 || geom::polygon_area(vertices).is_nan() {
		Some("Polygons areas must be > 0")
	} else if geom::consecutive_points_form_empty_triangles(vertices) {
		Some("The triangle formed by 3 consecutive points in a polygon must be of area > 0")
	} else if !geom::can_be_decomposed(vertices) {
		Some("Can't decompose properly")
	} else {
		None
	}
}

impl Validator {
	fn issue(&mut self, path: &str, message: impl Into<String>) {
		self.issues.push(Issue {
			path: path.to_owned(),
			message: message.into(),
		});
	}

	fn object<'a>(&mut self, path: &str, value: &'a Value) -> Option<&'a Map<String, Value>> {
		let object = value.as_object();
		if object.is_none() {
			self.issue(path, "must be an object");
		}
		object
	}

	/// Reports missing required keys and keys that aren't allowed.
	fn keys(
		&mut self,
		path: &str,
		object: &Map<String, Value>,
		required: &[&str],
		optional: &[&str],
	) {
		for key in required {
			if !object.contains_key(*key) {
				self.issue(path, format!("must have the property '{key}'"));
			}
		}
		for key in object.keys() {
			if !required.contains(&key.as_str()) && !optional.contains(&key.as_str()) {
				self.issue(&format!("{path}/{key}"), "isn't an allowed property");
			}
		}
	}

	fn number(&mut self, path: &str, object: &Map<String, Value>, key: &str) -> Option<f64> {
		let value = object.get(key)?;
		let number = value.as_f64();
		if number.is_none() {
			self.issue(&format!("{path}/{key}"), "must be a number");
		}
		number
	}

	fn integer(&mut self, path: &str, value: &Value) -> Option<f64> {
		let integer = as_integer(value);
		if integer.is_none() {
			self.issue(path, "must be an integer");
		}
		integer
	}

	fn boolean(&mut self, path: &str, object: &Map<String, Value>, key: &str) {
		if object.get(key).is_some_and(|value| !value.is_boolean()) {
			self.issue(&format!("{path}/{key}"), "must be a boolean");
		}
	}

	fn one_of(&mut self, path: &str, object: &Map<String, Value>, key: &str, allowed: &[&str]) {
		if let Some(value) = object.get(key)
			&& !value.as_str().is_some_and(|s| allowed.contains(&s))
		{
			self.issue(
				&format!("{path}/{key}"),
				format!("must be one of: {}", allowed.join(", ")),
			);
		}
	}

	fn level(&mut self, level: &Value) -> u64 {
		let Some(level) = self.object("", level) else {
			return 0;
		};
		self.keys(
			"",
			level,
			&["name", "timings", "entities"],
			&["formatVersion"],
		);

		if let Some(name) = level.get("name") {
			match name.as_str() {
				Some(name) if name.chars().count() >= 1 => {}
				Some(_) => self.issue("/name", "must not be empty"),
				None => self.issue("/name", "must be a string"),
			}
		}

		if let Some(timings) = level.get("timings") {
			self.timings(timings);
		}

		let mut format_version = 0;
		if let Some(version) = level.get("formatVersion") {
			match self.integer("/formatVersion", version) {
				Some(version) if version < 0.0 => self.issue("/formatVersion", "must be >= 0"),
				Some(version) => format_version = version as u64,
				None => {}
			}
		}

		if let Some(entities) = level.get("entities") {
			match entities.as_array() {
				Some(entities) => {
					for (i, entity) in entities.iter().enumerate() {
						self.entity(&format!("/entities/{i}"), entity);
					}
				}
				None => self.issue("/entities", "must be an array"),
			}
		}

		format_version
	}

	fn timings(&mut self, timings: &Value) {
		let Some(timings) = timings.as_array() else {
			self.issue("/timings", "must be an array");
			return;
		};
		if timings.len() != 2 {
			self.issue("/timings", "must have 2 items: the times for 2 and 3 stars");
		}
		let mut previous = None;
		for (i, timing) in timings.iter().enumerate().take(2) {
			let path = format!("/timings/{i}");
			if let Some(timing) = self.integer(&path, timing) {
				if timing < 0.0 {
					self.issue(&path, "must be >= 0");
				}
				if timing > MAX_TIMING as f64 {
					self.issue(&path, format!("must be <= {MAX_TIMING} (ms)"));
				}
				if previous.is_some_and(|previous| previous < timing) {
					self.issue(
						"/timings",
						"the time for 3 stars can't be longer than the time for 2 stars",
					);
				}
				previous = Some(timing);
			}
		}
	}

	fn entity(&mut self, path: &str, entity: &Value) {
		let Some(entity) = self.object(path, entity) else {
			return;
		};
		self.keys(path, entity, &["type", "params"], &[]);

		let Some(kind) = entity.get("type") else {
			return;
		};
		let Some(kind) = kind.as_str() else {
			self.issue(&format!("{path}/type"), "must be a string");
			return;
		};
		let Some(params) = entity.get("params") else {
			return;
		};
		let params_path = format!("{path}/params");
		let Some(params) = self.object(&params_path, params) else {
			return;
		};

		match kind {
			_ if BLOCK_TYPES.contains(&kind) => self.block(&params_path, params),
			"paint" => self.paint(&params_path, params),
			"text" => self.text(&params_path, params),
			"endpoint" => self.door(&params_path, params),
			"player" => self.player(&params_path, params),
			_ => self.issue(
				&format!("{path}/type"),
				"must be one of: normal, ice, bouncy, breakable, deadly, paint, text, endpoint, player",
			),
		}
	}

	fn block(&mut self, path: &str, params: &Map<String, Value>) {
		// a polygon or a circle
		if params.contains_key("vertices") {
			self.keys(path, params, &["vertices"], &["isStatic"]);
			self.vertices(&format!("{path}/vertices"), &params["vertices"]);
		} else {
			self.keys(path, params, &["x", "y", "radius"], &["isStatic"]);
			self.number(path, params, "x");
			self.number(path, params, "y");
			if self
				.number(path, params, "radius")
				.is_some_and(|radius| radius <= 0.0)
			{
				self.issue(&format!("{path}/radius"), "must be > 0");
			}
		}
		self.boolean(path, params, "isStatic");
	}

	fn paint(&mut self, path: &str, params: &Map<String, Value>) {
		self.keys(path, params, &["vertices", "fillColor"], &["opacity"]);
		if let Some(vertices) = params.get("vertices") {
			self.vertices(&format!("{path}/vertices"), vertices);
		}
		self.color(path, params, "fillColor");
		self.fraction(path, params, "opacity");
	}

	fn text(&mut self, path: &str, params: &Map<String, Value>) {
		self.keys(
			path,
			params,
			&["x", "y", "copy", "anchor"],
			&["angle", "opacity", "align", "fillColor", "fontSize"],
		);
		self.number(path, params, "x");
		self.number(path, params, "y");
		self.number(path, params, "angle");
		self.fraction(path, params, "opacity");
		self.one_of(
			path,
			params,
			"align",
			&["left", "center", "right", "justify"],
		);
		self.color(path, params, "fillColor");
		if let Some(size) = params.get("fontSize") {
			let size_path = format!("{path}/fontSize");
			match self.integer(&size_path, size) {
				Some(size) if size <= 0.0 => self.issue(&size_path, "must be > 0"),
				Some(size) if size > MAX_FONT_SIZE => {
					self.issue(&size_path, format!("must be <= {MAX_FONT_SIZE}"));
				}
				_ => {}
			}
		}

		if let Some(copy) = params.get("copy") {
			let copy_path = format!("{path}/copy");
			if let Some(copy) = self.object(&copy_path, copy) {
				if !copy.contains_key("en") {
					self.issue(&copy_path, "must have the property 'en'");
				}
				for (language, text) in copy {
					if !text.is_string() {
						self.issue(&format!("{copy_path}/{language}"), "must be a string");
					}
				}
			}
		}

		if let Some(anchor) = params.get("anchor") {
			let anchor_path = format!("{path}/anchor");
			if let Some(anchor) = self.object(&anchor_path, anchor) {
				self.keys(&anchor_path, anchor, &["x", "y"], &[]);
				self.fraction(&anchor_path, anchor, "x");
				self.fraction(&anchor_path, anchor, "y");
			}
		}
	}

	fn door(&mut self, path: &str, params: &Map<String, Value>) {
		self.keys(
			path,
			params,
			&["x", "y", "isStatic", "angle"],
			&["rightFacing", "destination"],
		);
		self.number(path, params, "x");
		self.number(path, params, "y");
		self.number(path, params, "angle");
		self.boolean(path, params, "isStatic");
		self.boolean(path, params, "rightFacing");
		if let Some(destination) = params.get("destination")
			&& !destination.as_str().is_some_and(is_uuid)
		{
			self.issue(
				&format!("{path}/destination"),
				"must be the id (a UUID) of a level",
			);
		}
	}

	fn player(&mut self, path: &str, params: &Map<String, Value>) {
		// a finite magazine or infinite ammo
		if params.contains_key("infiniteAmmo") {
			self.keys(
				path,
				params,
				&["x", "y", "angle", "infiniteAmmo"],
				&["isStatic", "rightFacing"],
			);
			self.one_of(path, params, "infiniteAmmo", &["grenade", "bullet"]);
		} else {
			self.keys(
				path,
				params,
				&["x", "y", "angle", "magazine"],
				&["isStatic", "rightFacing"],
			);
			if let Some(magazine) = params.get("magazine") {
				let magazine_path = format!("{path}/magazine");
				match magazine.as_array() {
					Some(slots) => {
						for (i, slot) in slots.iter().enumerate() {
							if !slot
								.as_str()
								.is_some_and(|s| ["grenade", "bullet", "empty"].contains(&s))
							{
								self.issue(
									&format!("{magazine_path}/{i}"),
									"must be one of: grenade, bullet, empty",
								);
							}
						}
						// the next shot is stored last, so the last one is first
						if slots.first().is_some_and(|slot| slot == "empty") {
							self.issue(
								&format!("{magazine_path}/0"),
								"must not be empty: nothing is shot after it",
							);
						}
					}
					None => self.issue(&magazine_path, "must be an array"),
				}
			}
		}
		self.number(path, params, "x");
		self.number(path, params, "y");
		self.number(path, params, "angle");
		self.boolean(path, params, "isStatic");
		self.boolean(path, params, "rightFacing");
	}

	fn color(&mut self, path: &str, params: &Map<String, Value>, key: &str) {
		let Some(color) = params.get(key) else { return };
		let color_path = format!("{path}/{key}");
		if self
			.integer(&color_path, color)
			.is_some_and(|color| !(0.0..=MAX_COLOR).contains(&color))
		{
			self.issue(
				&color_path,
				"must be a color: between 0 and 16777215 (0xffffff)",
			);
		}
	}

	/// A number between 0 and 1.
	fn fraction(&mut self, path: &str, params: &Map<String, Value>, key: &str) {
		if self
			.number(path, params, key)
			.is_some_and(|n| !(0.0..=1.0).contains(&n))
		{
			self.issue(&format!("{path}/{key}"), "must be between 0 and 1");
		}
	}

	fn vertices(&mut self, path: &str, vertices: &Value) {
		let Some(vertices) = vertices.as_array() else {
			self.issue(path, "must be an array");
			return;
		};
		if vertices.len() < 3 {
			self.issue(path, "must have at least 3 vertices");
			return;
		}
		let issues_before = self.issues.len();
		let mut points = Vec::with_capacity(vertices.len());
		for (i, vertex) in vertices.iter().enumerate() {
			let vertex_path = format!("{path}/{i}");
			let Some(vertex) = self.object(&vertex_path, vertex) else {
				continue;
			};
			self.keys(&vertex_path, vertex, &["x", "y"], &[]);
			if let (Some(x), Some(y)) = (
				self.number(&vertex_path, vertex, "x"),
				self.number(&vertex_path, vertex, "y"),
			) {
				points.push(Point { x, y });
			}
		}
		// the shape is checked once its vertices are
		if self.issues.len() == issues_before
			&& let Some(problem) = polygon_problem(&points)
		{
			self.issue(path, problem);
		}
	}
}
