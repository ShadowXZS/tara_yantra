#![forbid(unsafe_code)]

use wasm_bindgen::prelude::wasm_bindgen;

/// Returns the bootstrap readiness sentinel for the Tara Yantra WASM core.
#[wasm_bindgen]
pub fn ready() -> String {
    "tara-yantra-core-ready".to_string()
}

#[cfg(test)]
mod tests {
    use super::ready;

    #[test]
    fn ready_returns_bootstrap_sentinel() {
        assert_eq!(ready(), "tara-yantra-core-ready");
    }
}
