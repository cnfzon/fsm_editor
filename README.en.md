# FSM Block Editor

[繁體中文](README.md)

Draw a state diagram in the browser and get Verilog you can synthesize for the Xilinx SP601 board. It is meant for digital logic and FPGA courses. The interface, the examples and the comments in the generated code are in Traditional Chinese.

**[Try it online](https://cnfzon.github.io/fsm_editor/)**. No install, no board needed.

![Simulating a code lock: the diagram marks the current state, and the panel on the right has working buttons, switches and LEDs](docs/images/simulator.png)

## Features

- Drag states and connect them. Conditions cover buttons, switches, dwell time, a counter and flags.
- `top.v` updates on every edit and includes button debouncing, single-pulse detection and LED blinking.
- Simulation in the browser: press the on-screen buttons and switches and watch the states and LEDs change.
- Waveform viewer, VCD export and a self-checking testbench that replays what you did in the simulation.
- Built-in checks find unreachable states, states with no exit and conditions that can never be true.
- 14 examples, each with instructions for trying it on the board.
- Undo, redo, and JSON files for sharing designs.
- Works offline once downloaded. Designs stay in your browser.

## Getting started

1. Open the [online version](https://cnfzon.github.io/fsm_editor/). To work offline, choose **Code → Download ZIP** on GitHub and open `index.html` in a browser.
2. Click 範例 (Examples) and load the first one.
3. Open the 模擬 (Simulate) tab on the right and press PB0.
4. To use the board, download `top.v` and `top.ucf` from the lower panel and add both to an ISE project for Spartan6 XC6SLX16, package CSG324, speed -2.

To view waveforms in ISim, download `tb_top.v` from the testbench tab, add it to the project as a simulation source, run Simulate Behavioral Model on `tb_top` and type `run all` in the console. It prints `PASS` when every check succeeds.

## Limits

- SP601 only: 4 buttons, 4 switches and 4 LEDs.
- Up to 16 states, 2 flags and one counter of up to 4 bits.
- The simulation leaves out button bounce and circuit delays. Automated tests compare the simulator with the generated Verilog clock by clock. ISE synthesis and the SP601 board are checked by hand by the maintainer, not by the automated tests.
- Interface tests run in Chrome only.

## Development

The editor is plain HTML, CSS and JavaScript with no runtime dependencies. The scripts need Node.js 20 or later.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the unit tests |
| `npm run test:ui` | Runs the interface tests (run `npm ci` and `npm run build` first; needs Chrome) |
| `npm run sim` | Compiles every example, runs the testbenches and compares the simulator with the Verilog (needs [Icarus Verilog](https://steveicarus.github.io/iverilog/)) |
| `npm run build` | Writes the single-file version to `dist/fsm_editor.html` |
| `npm run export` | Writes the Verilog for every example to `build/verilog/` |

The [contributing guide](CONTRIBUTING.md) and [architecture notes](docs/architecture.md) are in Traditional Chinese. Issues and pull requests in English are welcome.

## License

[MIT](LICENSE). You can use the generated Verilog freely, without attribution.
