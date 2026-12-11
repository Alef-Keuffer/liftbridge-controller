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

   --  Log_Overflowed is Run_Context.Event_Log.Has_Overflowed, read by the
   --  caller once every worker has stopped: SPARK forbids a protected
   --  function call in a postcondition (SPARK RM 7.1.3(9)).
   procedure Write_Actual_Log
     (Output_Path    : String;
      Speed          : Timing.Speed_Factor;
      Log_Overflowed : Boolean;
      OK             : out Boolean)
   with
     Global =>
       (In_Out => (Run_Context.Event_Log, Ada.Text_IO.File_System)),
     Pre    => Output_Path'Length > 0,
     --  Implements: D8 (an overflowed Event_Log is never written as if whole)
     --  Not provable in SPARK: the file's contents (Ada.Text_IO models none);
     --  each line is proved by Format_Line in the body, and the whole file
     --  is checked by tracecheck and safetycheck through scenariocheck.
     Post   => (if Log_Overflowed then not OK);

end Log_Writer;
