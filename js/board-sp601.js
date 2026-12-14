/*
 * SP601 開發板定義：top.v 的板子外殼（B 段）與 top.ucf 腳位檔。
 * 內容是 Verilog / UCF 原文；@SLOW@、@MID@、@FAST@ 由 verilog.js 代入閃爍毫秒數。
 */
(function (root) {
'use strict';
const FSM = root.FSM = root.FSM || {};

const SHELL = `// ==================================================================================
// B. 板子外殼（只有下面「可調參數」可以改，其他不要動）
// ==================================================================================
module top (
    input  wire       clk,      // V10, 27 MHz
    input  wire [3:0] pb,       // PB0~PB3: P4 F6 E4 F5
    input  wire [3:0] sw,       // SW0~SW3: D14 E12 F12 V13
    output wire [3:0] led       // LED0~LED3: E13 C14 C4 A4
);
    parameter CLK_HZ = 27000000;

    // ---- 可調參數（單位 ms）-------------------------------------------------------
    //   閃爍：填「多久切換一次」。題目說「閃爍週期 1 秒」= 亮 0.5 滅 0.5 -> 填 500
    localparam SLOW_MS = @SLOW@;               // slow：慢閃
    localparam MID_MS  = @MID@;               // mid ：中閃
    localparam FAST_MS = @FAST@;               // fast：快閃
    //   debounce：按鈕 / 開關要穩定多久才算數；按鈕彈跳嚴重就加長（最多約 600）
    localparam DB_MS   = 20;
    // ---------------------------------------------------------------------------------

    localparam CYC_PER_MS = CLK_HZ / 1000;

    reg [4:0] por_cnt = 5'd0;
    wire por = ~por_cnt[4];
    always @(posedge clk) if (por) por_cnt <= por_cnt + 1'b1;

    reg [31:0] tcnt = 32'd0;
    reg        tick = 1'b0;
    always @(posedge clk)
        if (por)                              begin tcnt <= 32'd0; tick <= 1'b0; end
        else if (tcnt >= CYC_PER_MS * 10 - 1) begin tcnt <= 32'd0; tick <= 1'b1; end
        else                                  begin tcnt <= tcnt + 1'b1; tick <= 1'b0; end

    wire [3:0] pb_db, sw_db, pb_p, sw_p;
    genvar i;
    generate
        for (i = 0; i < 4; i = i + 1) begin : io
            debounce #(.N(CYC_PER_MS * DB_MS)) dbp (.clk(clk), .reset(por), .in(pb[i]), .out(pb_db[i]));
            debounce #(.N(CYC_PER_MS * DB_MS)) dbs (.clk(clk), .reset(por), .in(sw[i]), .out(sw_db[i]));
            one_pulse                          opp (.clk(clk), .reset(por), .in(pb_db[i]), .pulse(pb_p[i]));
            one_pulse                          ops (.clk(clk), .reset(por), .in(sw_db[i]), .pulse(sw_p[i]));
        end
    endgenerate

    wire slow, mid, fast;
    blink #(.HALF(CYC_PER_MS * SLOW_MS)) b1 (.clk(clk), .reset(por), .q(slow));
    blink #(.HALF(CYC_PER_MS * MID_MS))  b2 (.clk(clk), .reset(por), .q(mid));
    blink #(.HALF(CYC_PER_MS * FAST_MS)) b3 (.clk(clk), .reset(por), .q(fast));

    wire [3:0] app_led;
    app u_app (.clk(clk), .por(por), .tick(tick),
               .pb(pb_db), .pb_p(pb_p), .sw(sw_db), .sw_p(sw_p),
               .slow(slow), .mid(mid), .fast(fast), .led(app_led));
    assign led = app_led;
endmodule

// 去彈跳：輸入要連續穩定 N 拍才改變輸出（先兩級同步，避免亞穩態）
module debounce #(parameter N = 540000) (input wire clk, input wire reset, input wire in, output reg out);
    reg s1, s2; reg [23:0] cnt;
    always @(posedge clk or posedge reset) begin
        if (reset) begin s1 <= 1'b0; s2 <= 1'b0; out <= 1'b0; cnt <= 24'd0; end
        else begin
            s1 <= in; s2 <= s1;
            if (s2 == out)           cnt <= 24'd0;
            else if (cnt >= N - 1) begin out <= s2; cnt <= 24'd0; end
            else                     cnt <= cnt + 1'b1;
        end
    end
endmodule

// 上升緣偵測：in 從 0 變 1 的那一拍 pulse = 1
module one_pulse (input wire clk, input wire reset, input wire in, output wire pulse);
    reg in_d;
    always @(posedge clk or posedge reset) if (reset) in_d <= 1'b0; else in_d <= in;
    assign pulse = in & ~in_d;
endmodule

// 方波：每 HALF 拍切換一次
module blink #(parameter HALF = 13500000) (input wire clk, input wire reset, output reg q);
    reg [31:0] cnt;
    always @(posedge clk or posedge reset)
        if (reset)                 begin cnt <= 32'd0; q <= 1'b0; end
        else if (cnt >= HALF - 1)  begin cnt <= 32'd0; q <= ~q; end
        else                       cnt <= cnt + 1'b1;
endmodule
`;

const UCF = `## SP601 universal pin file: 4 buttons, 4 DIP switches, 4 LEDs
## Pins from the SP601 Hardware User Guide (UG518). LVCMOS25 = ISE default.

NET "clk"    LOC = V10 | IOSTANDARD = LVCMOS25;

## Push buttons PB0~PB3 (pressed = 1)
NET "pb<0>"  LOC = P4  | IOSTANDARD = LVCMOS25;
NET "pb<1>"  LOC = F6  | IOSTANDARD = LVCMOS25;
NET "pb<2>"  LOC = E4  | IOSTANDARD = LVCMOS25;
NET "pb<3>"  LOC = F5  | IOSTANDARD = LVCMOS25;

## DIP switch SW0~SW3 (ON = 1)
NET "sw<0>"  LOC = D14 | IOSTANDARD = LVCMOS25;
NET "sw<1>"  LOC = E12 | IOSTANDARD = LVCMOS25;
NET "sw<2>"  LOC = F12 | IOSTANDARD = LVCMOS25;
NET "sw<3>"  LOC = V13 | IOSTANDARD = LVCMOS25;

## LED0~LED3
NET "led<0>" LOC = E13 | IOSTANDARD = LVCMOS25;
NET "led<1>" LOC = C14 | IOSTANDARD = LVCMOS25;
NET "led<2>" LOC = C4  | IOSTANDARD = LVCMOS25;
NET "led<3>" LOC = A4  | IOSTANDARD = LVCMOS25;
`;

FSM.board = { id: 'sp601', name: 'Xilinx SP601', SHELL, UCF };
})(globalThis);
