pragma Ada_2022;
with AUnit;
with AUnit.Test_Cases;

--  AUnit unit tests for Scenario_Reader (TEST.md section 3.1).
--  Verifies: P11, D14, S18, S19
package Scenario_Reader_Tests is

   type Test_Case is new AUnit.Test_Cases.Test_Case with null record;

   overriding procedure Register_Tests (T : in out Test_Case);
   overriding function Name (T : Test_Case) return AUnit.Message_String;

end Scenario_Reader_Tests;
