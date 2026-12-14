// 共用測試工具：直接驅動 module app。tick 固定為 1，所以 1 個 clock = 10 ms。
reg clk = 0, por = 1;
reg [3:0] pb = 0, pb_p = 0, sw = 0, sw_p = 0;
wire [3:0] led;
integer errors = 0;
always #5 clk = ~clk;

// 閃爍訊號固定為 1，閃爍中的 LED 讀起來就是亮
app dut (.clk(clk), .por(por), .tick(1'b1), .pb(pb), .pb_p(pb_p), .sw(sw), .sw_p(sw_p),
         .slow(1'b1), .mid(1'b1), .fast(1'b1), .led(led));

task cycles(input integer n); begin repeat (n) @(negedge clk); end endtask

// 按下再放開一顆按鈕
task press(input integer i);
    begin
        pb[i] = 1; pb_p[i] = 1; cycles(1);
        pb_p[i] = 0;            cycles(2);
        pb[i] = 0;              cycles(2);
    end
endtask

task check(input [3:0] state, input [3:0] cnt, input [3:0] want);
    if (dut.state !== state || dut.cnt !== cnt || led !== want) begin
        errors = errors + 1;
        $display("FAIL t=%0t state=%0d cnt=%0d led=%b, want state=%0d cnt=%0d led=%b",
                 $time, dut.state, dut.cnt, led, state, cnt, want);
    end
endtask

task finish_test;
    begin
        if (errors == 0) $display("PASS");
        $finish;
    end
endtask
