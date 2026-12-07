pragma Ada_2022;
with AUnit;
with AUnit.Test_Cases;

--  Deterministic pure-controller unit tests (TEST.md criterion 1).
--  Calls Road_Controller.Step, River_Controller.Step, and Span_Controller.Step
--  directly; never `with`s Bridge (ADR-0014).
--  Verifies: T1, T2, T3, T4, T7, T8, T9, T10, T11, T12, T13, T14, T15, T16,
--            T17, T23, T25, T33, T35, T36, P9, P13, P14, D5, D11, D13, D14, D15
package Controller_Tests is

   type Test_Case is new AUnit.Test_Cases.Test_Case with null record;

   overriding procedure Register_Tests (T : in out Test_Case);
   overriding function Name (T : Test_Case) return AUnit.Message_String;

end Controller_Tests;
