//! Experiment-only synthetic TOON decoder; errors never print source text.
use std::io::{self, Read};

// Only an explicitly typed u64 is interpreted. Other strings, notably disk
// serials, must remain opaque and are not passed to this function.
fn valid_u64(value: &serde_json::Value) -> bool {
    let Some(object) = value.as_object() else {
        return false;
    };
    if object.len() != 2 || object.get("type").and_then(|v| v.as_str()) != Some("u64") {
        return false;
    }
    let Some(decimal) = object.get("decimal").and_then(|v| v.as_str()) else {
        return false;
    };
    !decimal.is_empty()
        && decimal.len() <= 20
        && (decimal == "0" || !decimal.starts_with('0'))
        && decimal.bytes().all(|byte| byte.is_ascii_digit())
        && decimal.parse::<u64>().is_ok()
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let mut input = String::new();
    io::stdin().read_to_string(&mut input)?;
    let value: serde_json::Value = match toon_format::decode_default(&input) {
        Ok(value) => value,
        Err(_) => {
            eprintln!("TOON input refused");
            std::process::exit(2);
        }
    };
    if std::env::args().nth(1).as_deref() == Some("--validate-u64") && !valid_u64(&value) {
        eprintln!("u64 value refused");
        std::process::exit(2);
    }
    println!("{}", serde_json::to_string(&value)?);
    Ok(())
}
