pragma Ada_2022;
with Ada.Text_IO;
with Bridge;
with OS_Exit_Boundary;
with Run_Context;
with Timing;

--  Minimal smoke main for #137: starts all six Jorvik worker tasks via
--  Bridge.Start, stops them with full stop acknowledgement via Bridge.Stop,
--  and terminates cleanly via OS_Exit_Boundary.Halt (0).
--  Implements: C1, C2, D9
procedure Bridge_Main with
  SPARK_Mode,
  No_Return,
  Program_Exit => True
is
   pragma Priority (Run_Context.Worker_Priority);

   Times    : constant Timing.Timing_Config :=
     Timing.Scale (Timing.Spec_Timing, Timing.Reference_Speed);
   Hardware : constant Timing.Hardware_Config := Timing.Default_Hardware;
   Acked    : Run_Context.Ack_Range;
begin
   Bridge.Start (Times => Times, Hardware => Hardware);
   Bridge.Stop (Acked);
   pragma Assert (Acked = Run_Context.Worker_Count);
   Ada.Text_IO.Flush;
   OS_Exit_Boundary.Halt (0);
end Bridge_Main;
