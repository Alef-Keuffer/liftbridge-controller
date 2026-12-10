pragma Ada_2022;
with AUnit;
with AUnit.Test_Cases;

--  Unit tests for Timing constants, Scale, To_Bridge_Ms, and Unscale_Timer_Ms.
--  Verifies: D9, D18, D19
package Timing_Tests is

   type Test_Case is new AUnit.Test_Cases.Test_Case with null record;

   overriding procedure Register_Tests (T : in out Test_Case);
   overriding function Name (T : Test_Case) return AUnit.Message_String;

end Timing_Tests;
