#!/usr/bin/env bash
# Builds the level crate for the editor into src/generated/level/ (webpack loads it as an async wasm module).
# Needs cargo with the wasm32 target, wasm-bindgen 0.2.130 (the version Cargo.toml pins) and wasm-opt (binaryen);
# with Nix: nix shell nixpkgs#cargo nixpkgs#rustc nixpkgs#lld nixpkgs#wasm-bindgen-cli nixpkgs#binaryen
set -euo pipefail
cd "$(dirname "$0")"
out=../../src/generated/level
# the workspace's `wasm` profile (Cargo.toml at the root), into its target/
cargo build --profile wasm --locked --target wasm32-unknown-unknown
wasm-bindgen --target bundler --out-name level --out-dir "$out" ../../target/wasm32-unknown-unknown/wasm/level_wasm.wasm
# Only the features browsers ship: --all-features emits compact imports that Chrome refuses
wasm-opt -Oz --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals \
	--enable-reference-types --enable-multivalue --strip-debug --strip-producers -o "$out/level_bg.wasm" "$out/level_bg.wasm"
