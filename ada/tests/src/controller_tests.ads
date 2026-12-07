pragma Ada_2022;
with AUnit;
with AUnit.Test_Cases;

--  Deterministic pure-controller unit tests (TEST.md criterion 1).
--  Calls Road_Controller.Step, River_Controller.Step, and Span_Controller.Step
--  directly; never `with`s Bridge (ADR-0014).
--  Verifies: T1, T2, T3, T4, T5, T6, T7, T8, T9, T10, T11, T12, T13, T14,
--            T15, T16, T17, T18, T19, T20, T22, T23, T24, T25, T26, T27, T28,
--            T29, T30, T31, T32, T33, T34, T35, T36, E1, E2, E3, P2, P9, P11,
--            P12, P13, P14, D5, D6, D11, D13, D14, D15, D16, D18, D19, D20,
--            AS11, AS12
package Controller_Tests is

   type Test_Case is new AUnit.Test_Cases.Test_Case with null record;

   overriding procedure Register_Tests (T : in out Test_Case);
   overriding function Name (T : Test_Case) return AUnit.Message_String;

end Controller_Tests;
