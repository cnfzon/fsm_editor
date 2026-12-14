# FSM Block Editor

[繁體中文](README.md)

Draw a state diagram in the browser and get Verilog you can synthesize for the Xilinx SP601 board. It is meant for digital logic and FPGA courses. The interface, the examples and the comments in the generated code are in Traditional Chinese.

![The editor: state diagram and generated Verilog on the left, settings on the right](docs/images/editor-light.png)

## Features

- Drag states and connect them. Conditions cover buttons, switches, dwell time, a counter and flags.
- `top.v` updates on every edit and includes button debouncing, single-pulse detection and LED blinking.
- Built-in checks find unreachable states, states with no exit and conditions that can never be true.
- 14 examples, each with instructions for trying it on the board.
- Undo, redo, and JSON files for sharing designs.
- No install and no network access. Designs stay in your browser.

## Getting started

1. Choose **Code → Download ZIP** on GitHub, or run `git clone https://github.com/cnfzon/fsm_editor.git`.
2. Open `index.html` in a browser.
3. Click 範例 (Examples) and load the first one.
4. Download `top.v` and `top.ucf` from the lower panel and add both to an ISE project for Spartan6 XC6SLX16, package CSG324, speed -2.

## Limits

- SP601 only: 4 buttons, 4 switches and 4 LEDs.
- Up to 16 states, 2 flags and one counter of up to 4 bits.
- Automated tests cover compilation and simulation of selected examples. They do not cover ISE synthesis or real hardware.

## Development

The editor is plain HTML, CSS and JavaScript with no dependencies. The scripts need Node.js 20 or later.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the unit tests |
| `npm run sim` | Compiles every example and runs the testbenches (needs [Icarus Verilog](https://steveicarus.github.io/iverilog/)) |
| `npm run build` | Writes the single-file version to `dist/fsm_editor.html` |
| `npm run export` | Writes the Verilog for every example to `build/verilog/` |

The [contributing guide](CONTRIBUTING.md) and [architecture notes](docs/architecture.md) are in Traditional Chinese. Issues and pull requests in English are welcome.

## License

[MIT](LICENSE). You can use the generated Verilog freely, without attribution.
