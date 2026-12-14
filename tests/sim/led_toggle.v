`timescale 1ns/1ps
// 走完整的 top：去彈跳、單脈衝、reset。CLK_HZ = 1000，所以 1 個 clock = 1 ms
module tb;
reg clk = 0; reg [3:0] pb = 0; wire [3:0] led; integer errors = 0;
always #5 clk = ~clk;
top #(.CLK_HZ(1000)) dut (.clk(clk), .pb(pb), .sw(4'd0), .led(led));
task cycles(input integer n); begin repeat (n) @(negedge clk); end endtask
task check(input [3:0] want);
    if (led !== want) begin errors = errors + 1; $display("FAIL t=%0t led=%b want=%b", $time, led, want); end
endtask
initial begin
    cycles(40); check(4'b0000);
    repeat (5) begin pb[0] = 1; cycles(5); pb[0] = 0; cycles(5); end   // 彈跳不算數
    check(4'b0000);
    pb[0] = 1; cycles(100); check(4'b0001);                            // 按住只算一次
    pb[0] = 0; cycles(40);  check(4'b0001);
    pb[0] = 1; cycles(40);  check(4'b0000);
    pb[0] = 0; cycles(40);
    pb[0] = 1; cycles(40);  pb[0] = 0; cycles(40); check(4'b0001);
    pb[3] = 1; cycles(40);  check(4'b0000);                            // reset
    if (errors == 0) $display("PASS");
    $finish;
end
endmodule
