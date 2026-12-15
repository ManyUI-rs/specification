//! Experiment-only synthetic TOON decoder; errors never print source text.
use std::io::{self, Read};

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
    println!("{}", serde_json::to_string(&value)?);
    Ok(())
}
