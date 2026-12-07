pragma Ada_2022;
with Controller_Tests;
with Hardware_Tests;
with Messages_Tests;
with Scenario_Reader_Tests;
with Scenario_Runner_Tests;
with Timing_Tests;

package body Unit_Suite is

   Result_Suite : aliased AUnit.Test_Suites.Test_Suite;
   Ctrl_Case    : aliased Controller_Tests.Test_Case;
   HW_Case      : aliased Hardware_Tests.Test_Case;
   Msg_Case     : aliased Messages_Tests.Test_Case;
   Reader_Case  : aliased Scenario_Reader_Tests.Test_Case;
   Runner_Case  : aliased Scenario_Runner_Tests.Test_Case;
   Time_Case    : aliased Timing_Tests.Test_Case;

   function Suite return AUnit.Test_Suites.Access_Test_Suite is
   begin
      AUnit.Test_Suites.Add_Test (Result_Suite'Access, Ctrl_Case'Access);
      AUnit.Test_Suites.Add_Test (Result_Suite'Access, HW_Case'Access);
      AUnit.Test_Suites.Add_Test (Result_Suite'Access, Msg_Case'Access);
      AUnit.Test_Suites.Add_Test (Result_Suite'Access, Reader_Case'Access);
      AUnit.Test_Suites.Add_Test (Result_Suite'Access, Runner_Case'Access);
      AUnit.Test_Suites.Add_Test (Result_Suite'Access, Time_Case'Access);
      return Result_Suite'Access;
   end Suite;

end Unit_Suite;
