pragma Ada_2022;
with Ada.Text_IO;
with Run_Context;
with Timing;

--  SPARK actual-log writer emitting tracecheck / safetycheck format lines
--  ("<message> # <bridge_ms> ms") after filtering received copies and
--  converting raw monotonic timestamps and StartTimer durations back to
--  bridge milliseconds (SPEC.md section 3.1, TEST.md section 3.4).
--  Implements: D8, D9
package Log_Writer with SPARK_Mode is

   procedure Write_Actual_Log
     (Output_Path : String;
      Speed       : Timing.Speed_Factor;
      OK          : out Boolean)
   with
     Global =>
       (In_Out => (Run_Context.Event_Log, Ada.Text_IO.File_System)),
     Pre    => Output_Path'Length > 0;

end Log_Writer;
