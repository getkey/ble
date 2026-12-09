//! Levels as typed values. Reading is lenient, like the game: unknown keys are ignored and missing optional ones
//! take their default, so the game's older built-in levels load too. To judge a level a player made, use
//! [`crate::validate_level`] first.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use crate::geom::Point;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Level {
	pub name: String,
	/// The longest times (milliseconds) that earn 2 stars, then 3. Floats: validation wants whole numbers, but JSON's
	/// can be past `u64` (levels players made have `1e222`)
	pub timings: [f64; 2],
	#[serde(default)]
	pub format_version: u64,
	pub entities: Vec<Entity>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", content = "params", rename_all = "camelCase")]
pub enum Entity {
	Normal(Block),
	Ice(Block),
	Bouncy(Block),
	Breakable(Block),
	/// Kills the player on contact
	Deadly(Block),
	/// Decoration
	Paint(Paint),
	Text(Text),
	/// A door: where the level ends
	Endpoint(Door),
	Player(Player),
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Block {
	#[serde(default)]
	pub is_static: bool,
	#[serde(flatten)]
	pub shape: Shape,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum Shape {
	Polygon { vertices: Vec<Point> },
	Circle { x: f64, y: f64, radius: f64 },
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Paint {
	pub vertices: Vec<Point>,
	pub fill_color: u32,
	#[serde(default = "one")]
	pub opacity: f64,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Text {
	pub x: f64,
	pub y: f64,
	/// By language code (`en` is always there)
	pub copy: BTreeMap<String, String>,
	/// Which point of the text is at (x, y), from (0, 0) the top left to (1, 1) the bottom right
	pub anchor: Point,
	#[serde(default)]
	pub angle: f64,
	#[serde(default = "one")]
	pub opacity: f64,
	#[serde(default)]
	pub align: Align,
	#[serde(default = "white")]
	pub fill_color: u32,
	#[serde(default = "default_font_size")]
	pub font_size: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Align {
	#[default]
	Left,
	Center,
	Right,
	Justify,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Door {
	pub x: f64,
	pub y: f64,
	pub is_static: bool,
	#[serde(default)]
	pub angle: f64,
	#[serde(default)]
	pub right_facing: bool,
	/// The level it leads to: a level id, or a built-in level's name
	#[serde(default)]
	pub destination: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Player {
	pub x: f64,
	pub y: f64,
	#[serde(default)]
	pub angle: f64,
	#[serde(default)]
	pub is_static: bool,
	#[serde(default)]
	pub right_facing: bool,
	#[serde(flatten)]
	pub ammo: Ammo,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Ammo {
	/// Shots in order, the last one first
	Magazine(Vec<Slot>),
	InfiniteAmmo(Weapon),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Weapon {
	Bullet,
	Grenade,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Slot {
	Bullet,
	Grenade,
	/// Clicking does nothing, but uses the slot
	Empty,
}

/// Reads a level from its JSON like the game does (`JSON.parse`): a key given twice keeps its last value (a level
/// players made has a block with two `radius`), where serde would refuse it.
/// # Errors
/// When the JSON isn't a level.
pub fn parse(json: &str) -> Result<Level, serde_json::Error> {
	serde_json::from_value(serde_json::from_str::<serde_json::Value>(json)?)
}

fn one() -> f64 {
	1.0
}

fn white() -> u32 {
	0xff_ff_ff
}

fn default_font_size() -> u32 {
	16
}
