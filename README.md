# Star Chart Inverter

A local, fullscreen inversion target for focusing event-based cameras. The supplied `starchart.png` is embedded directly into the Rust executable.

## Run

```bash
cargo run --release
```

The app opens at `http://127.0.0.1:7878`. Use `--no-open` to suppress automatic browser launch, `--port 9000` to choose another local port, or `--host 0.0.0.0` to bind to all interfaces (e.g. so other devices on the network can reach it).

Set the desired transition rate, acknowledge the flashing-image warning, and start the output. One transition is one original-to-inverted (or inverted-to-original) change; a complete original/inverted cycle therefore takes `2 / rate` seconds.

Press <kbd>Space</kbd> to start or pause, and <kbd>F</kbd> to enter the distraction-free focus view.

> **Safety:** This app intentionally displays rapidly flashing, high-contrast imagery. Do not use it if you are sensitive to flashing visuals. The maximum rate is also limited by the display's physical refresh rate.
