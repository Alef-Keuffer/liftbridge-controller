pragma Ada_2022;
with AUnit;
with AUnit.Test_Cases;

--  Deterministic fake-hardware unit tests (TEST.md criterion 1).
--  Verifies: AS1, AS2, C4, C8, D4, D12, D17, D21, P11, P12
package Hardware_Tests is

   type Test_Case is new AUnit.Test_Cases.Test_Case with null record;

   overriding procedure Register_Tests (T : in out Test_Case);
   overriding function Name (T : Test_Case) return AUnit.Message_String;

end Hardware_Tests;
