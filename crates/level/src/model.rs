//! Levels as typed values. Reading is lenient, like the game: unknown keys are ignored and missing optional ones
//! take their default, so the game's older built-in levels load too. To judge a level a player made, use
//! [`crate::validate_level`] first.

use std::collections::BTreeMap;

use serde::{Deserialize, Deserializer, Serialize, de::Error};

use crate::geom::Point;

/// The longest a star timing can be (ms): the largest whole number JavaScript holds exactly (2⁵³ − 1)
pub const MAX_TIMING: u64 = (1 << 53) - 1;

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Level {
	pub name: String,
	/// The longest times (milliseconds) that earn 2 stars, then 3
	#[serde(deserialize_with = "whole_pair")]
	pub timings: [u64; 2],
	#[serde(default, deserialize_with = "whole_u64")]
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
	#[serde(deserialize_with = "whole_u32")]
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
	#[serde(default = "white", deserialize_with = "whole_u32")]
	pub fill_color: u32,
	#[serde(default = "default_font_size", deserialize_with = "whole_u32")]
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

/// A whole number that isn't negative, however it is written: JSON has one kind of number, so `2.0` and `1e3` are
/// whole too (the validator takes them, like JavaScript's `Number.isInteger`).
fn whole<'de, D: Deserializer<'de>>(deserializer: D) -> Result<f64, D::Error> {
	let number = f64::deserialize(deserializer)?;
	if number.fract() == 0.0 && number >= 0.0 {
		Ok(number)
	} else {
		Err(D::Error::custom(format!(
			"{number} isn't a whole number, 0 or more"
		)))
	}
}

// `as` stops at the type's largest value: nothing caps a font size or a format version in the validator
fn whole_u64<'de, D: Deserializer<'de>>(deserializer: D) -> Result<u64, D::Error> {
	whole(deserializer).map(|number| number as u64)
}

fn whole_u32<'de, D: Deserializer<'de>>(deserializer: D) -> Result<u32, D::Error> {
	whole(deserializer).map(|number| number as u32)
}

fn whole_pair<'de, D: Deserializer<'de>>(deserializer: D) -> Result<[u64; 2], D::Error> {
	#[derive(Deserialize)]
	struct Whole(#[serde(deserialize_with = "whole_u64")] u64);
	let [first, second] = <[Whole; 2]>::deserialize(deserializer)?;
	Ok([first.0, second.0])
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
