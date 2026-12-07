pragma Ada_2022;
with AUnit;
with AUnit.Test_Cases;

--  AUnit scenario runner discovering every scenario in ../scenarios and
--  spawning one bin/bridge_main child process per run via
--  Process_Launcher_Boundary (10 runs when the expected log has alternatives,
--  1 run otherwise). Never `with`s Bridge (ADR-0014).
--  Verifies: TEST.md section 3.1, 3.3, 3.4
package Scenario_Runner_Tests is

   type Test_Case is new AUnit.Test_Cases.Test_Case with null record;

   overriding procedure Register_Tests (T : in out Test_Case);
   overriding function Name (T : Test_Case) return AUnit.Message_String;

end Scenario_Runner_Tests;
