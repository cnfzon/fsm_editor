`timescale 1ns/1ps
// 正確密碼、按錯、錯三次鎖定
module tb;
`include "common.vh"
initial begin
    cycles(2); por = 0; cycles(2);
    press(0); check(1, 0, 4'b0001);
    press(1); check(2, 0, 4'b0011);
    press(2); check(3, 0, 4'b1111);
    cycles(310); check(0, 0, 4'b0000);
    press(1); check(4, 1, 4'b1000); cycles(110); check(0, 1, 4'b0000);
    press(0); press(2); check(4, 2, 4'b1000); cycles(110);
    press(2); check(5, 3, 4'b1111);
    cycles(900); check(5, 3, 4'b1111);
    cycles(110); check(0, 0, 4'b0000);
    finish_test;
end
endmodule
