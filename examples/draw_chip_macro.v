// draw_chip_macro.v — Macro-mode Verilog example
// Suitable for manual / macro-level PCB/IC illustration
// (simple 2-input AND macro)

/* MACRO_MODE */
module chip_macro(
  input  wire A,
  input  wire B,
  output wire Y
);
  // Simple AND gate (macro wrapper)
  assign Y = A & B;
endmodule
