#!/usr/bin/env bash
# Builds the editor's wasm modules into src/generated/ (ES module + wasm file each, loaded by Vite):
# - level (crates/level-wasm): validation and polygon checks, loaded at startup;
# - prefab (crates/prefab-wasm): the clipboard format, loaded on the first copy or paste.
# Needs cargo with the wasm32 target, wasm-bindgen 0.2.130 (the version the Cargo.toml files pin) and wasm-opt
# (binaryen); with Nix: nix shell nixpkgs#cargo nixpkgs#rustc nixpkgs#lld nixpkgs#wasm-bindgen-cli nixpkgs#binaryen
set -euo pipefail
cd "$(dirname "$0")/../.."
# the workspace's `wasm` profile (Cargo.toml at the root), into its target/
cargo build --profile wasm --locked --target wasm32-unknown-unknown -p level-wasm -p prefab-wasm
for name in level prefab; do
	out=src/generated/$name
	wasm-bindgen --target web --out-name "$name" --out-dir "$out" "target/wasm32-unknown-unknown/wasm/${name}_wasm.wasm"
	# Only the features browsers ship: --all-features emits compact imports that Chrome refuses
	wasm-opt -Oz --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals \
		--enable-reference-types --enable-multivalue --strip-debug --strip-producers -o "$out/${name}_bg.wasm" "$out/${name}_bg.wasm"
done
