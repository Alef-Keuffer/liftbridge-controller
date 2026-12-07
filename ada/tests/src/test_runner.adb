pragma Ada_2022;
with Ada.Text_IO;
with AUnit;
with AUnit.Reporter.Text;
with AUnit.Run;
with OS_Exit_Boundary;
with Unit_Suite;

--  Non-SPARK AUnit test runner using AUnit.Run.Test_Runner_With_Status so any
--  failing test exits non-zero and fails `alr test`. Never `with`s Bridge and
--  never uses Ada.Command_Line.
procedure Test_Runner is
   function Run is new AUnit.Run.Test_Runner_With_Status (Unit_Suite.Suite);
   Reporter : AUnit.Reporter.Text.Text_Reporter;
   Outcome  : constant AUnit.Status := Run (Reporter);
begin
   Ada.Text_IO.Flush;
   if AUnit."=" (Outcome, AUnit.Success) then
      OS_Exit_Boundary.Halt (0);
   else
      OS_Exit_Boundary.Halt (1);
   end if;
end Test_Runner;
