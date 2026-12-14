`timescale 1ns/1ps
// 投幣、滿額出貨、退幣；涵蓋「跳到自己」時只動作一次並重新計時
module tb;
`include "common.vh"
initial begin
    cycles(2); por = 0; cycles(300);
    check(0, 0, 4'b0000);             // 停在原地不會自己計數
    press(0); check(0, 1, 4'b0001);
    press(0); check(0, 2, 4'b0010);
    press(0); check(1, 3, 4'b1011);   // 滿 3 枚，出貨
    cycles(220); check(0, 0, 4'b0000);
    press(0); press(0); press(1);
    check(2, 2, 4'b0110);             // 退幣中
    cycles(50); check(2, 1, 4'b0101);
    cycles(52); check(0, 0, 4'b0000);
    finish_test;
end
endmodule
