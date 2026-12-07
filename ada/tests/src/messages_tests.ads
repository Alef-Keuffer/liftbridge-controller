pragma Ada_2022;
with AUnit;
with AUnit.Test_Cases;

--  Unit tests for Messages formatting and received-copy filtering.
--  Verifies: D8
package Messages_Tests is

   type Test_Case is new AUnit.Test_Cases.Test_Case with null record;

   overriding procedure Register_Tests (T : in out Test_Case);
   overriding function Name (T : Test_Case) return AUnit.Message_String;

end Messages_Tests;
