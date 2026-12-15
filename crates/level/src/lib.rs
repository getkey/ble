//! BombHopper.io levels: their format, the validation of the ones players make, and polygon geometry.
//!
//! This replaces the npm package bombhopperio-level-tools, with the same rules (see [`validate`]).

pub mod decomp;
pub mod geom;
mod model;
pub mod prefab;
pub mod validate;

pub use geom::Point;
pub use model::{
	Align, Ammo, Block, Door, Entity, Level, MAX_TIMING, Paint, Player, Shape, Slot, Text, Weapon,
};
pub use validate::{Issue, validate_level, validate_prefab};
