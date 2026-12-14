`timescale 1ns/1ps
// 每秒加一、暫停保留、歸零、reset
module tb;
`include "common.vh"
initial begin
    cycles(2); por = 0; cycles(2);
    press(0); cycles(50); check(1, 0, 4'b0000);
    cycles(101); check(1, 1, 4'b0001);
    cycles(202); check(1, 3, 4'b0011);
    press(0); cycles(300); check(0, 3, 4'b0011);
    press(1); check(0, 0, 4'b0000);
    press(0); cycles(150); check(1, 1, 4'b0001);
    press(3); check(0, 0, 4'b0000);
    finish_test;
end
endmodule
