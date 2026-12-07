pragma Ada_2022;
with AUnit.Assertions; use AUnit.Assertions;
with Timing;

package body Timing_Tests is

   procedure Assert_Eq
     (Actual   : Long_Long_Integer;
      Expected : Long_Long_Integer;
      Message  : String)
   is
   begin
      Assert (Actual = Expected, Message);
   end Assert_Eq;

   procedure Assert_At_Most
     (Actual  : Positive;
      Limit   : Positive;
      Message : String)
   is
   begin
      Assert (Actual <= Limit, Message);
   end Assert_At_Most;

   procedure Assert_At_Least
     (Actual  : Positive;
      Minimum : Positive;
      Message : String)
   is
   begin
      Assert (Actual >= Minimum, Message);
   end Assert_At_Least;

   --  Verifies: D9, D18, D19
   procedure Test_Constants
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
   begin
      Assert_Eq (Long_Long_Integer (Timing.BARRIER_TIME), 5_000,
                 "BARRIER_TIME = 5000");
      Assert_Eq (Long_Long_Integer (Timing.SPAN_TIME), 20_000,
                 "SPAN_TIME = 20000");
      Assert_Eq (Long_Long_Integer (Timing.CROSSING_TIME), 10_000,
                 "CROSSING_TIME = 10000");
      Assert_Eq (Long_Long_Integer (Timing.BOAT_WAIT_LIMIT), 30_000,
                 "BOAT_WAIT_LIMIT = 30000");
      Assert_Eq (Long_Long_Integer (Timing.ROAD_REOPEN_LIMIT), 25_000,
                 "ROAD_REOPEN_LIMIT = 25000");
      Assert_Eq (Long_Long_Integer (Timing.BOAT_GIVE_UP), 20_000,
                 "BOAT_GIVE_UP = 20000");
      Assert_Eq (Long_Long_Integer (Timing.ROAD_MIN_OPEN), 30_000,
                 "ROAD_MIN_OPEN = 30000");
      Assert_Eq (Long_Long_Integer (Timing.NEXT_BOAT_LIMIT), 85_000,
                 "NEXT_BOAT_LIMIT = 85000");

      Assert_Eq (Long_Long_Integer (Timing.CAR_CROSS), 5_000,
                 "CAR_CROSS = 5000");
      Assert_Eq (Long_Long_Integer (Timing.BOAT_ENTER), 5_000,
                 "BOAT_ENTER = 5000");
      Assert_Eq (Long_Long_Integer (Timing.BOAT_PASS), 10_000,
                 "BOAT_PASS = 10000");
      Assert_Eq (Long_Long_Integer (Timing.BARRIER_TRAVEL), 4_000,
                 "BARRIER_TRAVEL = 4000");
      Assert_Eq (Long_Long_Integer (Timing.SPAN_TRAVEL), 15_000,
                 "SPAN_TRAVEL = 15000");
      Assert_At_Most (Timing.POLL, 2, "POLL <= 2 ms");
      Assert_Eq (Long_Long_Integer (Timing.QUIET_TIME), 40_000,
                 "QUIET_TIME = 40000");
      Assert_Eq (Long_Long_Integer (Timing.RUN_LIMIT), 300_000,
                 "RUN_LIMIT = 300000");
      Assert_Eq (Long_Long_Integer (Timing.SLACK), 500, "SLACK = 500");
      Assert_At_Least (Timing.QUEUE, 16, "QUEUE >= 16");
      Assert_Eq (Long_Long_Integer (Timing.Reference_Speed), 10,
                 "Reference_Speed = 10");
      Assert_Eq (Long_Long_Integer (Timing.CI_Speed), 20,
                 "CI_Speed = 20");
   end Test_Constants;

   --  Verifies: D9
   procedure Test_Scale
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      Scaled_10 : constant Timing.Timing_Config :=
        Timing.Scale (Timing.Spec_Timing, 10);
      Scaled_20 : constant Timing.Timing_Config :=
        Timing.Scale (Timing.Spec_Timing, 20);
      Scaled_1  : constant Timing.Timing_Config :=
        Timing.Scale (Timing.Spec_Timing, 1);
   begin
      Assert_Eq (Long_Long_Integer (Scaled_10.Barrier_Time_Ms), 500,
                 "speed 10 BARRIER_TIME = 500");
      Assert_Eq (Long_Long_Integer (Scaled_10.Span_Time_Ms), 2_000,
                 "speed 10 SPAN_TIME = 2000");
      Assert_Eq (Long_Long_Integer (Scaled_10.Boat_Give_Up_Ms), 2_000,
                 "speed 10 BOAT_GIVE_UP = 2000");
      Assert_Eq (Long_Long_Integer (Scaled_10.Road_Min_Open_Ms), 3_000,
                 "speed 10 ROAD_MIN_OPEN = 3000");

      Assert_Eq (Long_Long_Integer (Scaled_20.Barrier_Time_Ms), 250,
                 "speed 20 BARRIER_TIME = 250");
      Assert_Eq (Long_Long_Integer (Scaled_20.Span_Time_Ms), 1_000,
                 "speed 20 SPAN_TIME = 1000");
      Assert_Eq (Long_Long_Integer (Scaled_20.Boat_Give_Up_Ms), 1_000,
                 "speed 20 BOAT_GIVE_UP = 1000");
      Assert_Eq (Long_Long_Integer (Scaled_20.Road_Min_Open_Ms), 1_500,
                 "speed 20 ROAD_MIN_OPEN = 1500");

      Assert_Eq (Long_Long_Integer (Scaled_1.Barrier_Time_Ms), 5_000,
                 "speed 1 identity");
      Assert_Eq (Long_Long_Integer (Scaled_1.Road_Min_Open_Ms), 30_000,
                 "speed 1 identity");
   end Test_Scale;

   --  Verifies: D9
   procedure Test_To_Bridge_Ms_Truncation
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
   begin
      --  Must multiply before integer division truncating toward zero:
      --  99 us * 10 / 1000 = 0 (not rounded to 1)
      Assert_Eq (Timing.To_Bridge_Ms (0, 10), 0, "0 us -> 0 ms");
      Assert_Eq (Timing.To_Bridge_Ms (99, 10), 0,
                 "99 us at speed 10 truncates to 0");
      Assert_Eq (Timing.To_Bridge_Ms (100, 10), 1,
                 "100 us at speed 10 -> 1 ms");
      Assert_Eq (Timing.To_Bridge_Ms (199, 10), 1,
                 "199 us at speed 10 truncates to 1");
      --  Never truncate to real ms first: 1_500 us = 1.5 ms -> 15 ms (not 10 ms)
      Assert_Eq (Timing.To_Bridge_Ms (1_500, 10), 15,
                 "1500 us at speed 10 -> 15 ms (sub-ms preserved)");
      Assert_Eq (Timing.To_Bridge_Ms (123_456, 20), 2_469,
                 "123456 us at speed 20 truncates to 2469 ms");
   end Test_To_Bridge_Ms_Truncation;

   --  Verifies: D9
   procedure Test_Unscale_Timer_Ms
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
   begin
      Assert_Eq (Long_Long_Integer (Timing.Unscale_Timer_Ms (500, 10)),
                 5_000, "500 * 10 = 5000");
      Assert_Eq (Long_Long_Integer (Timing.Unscale_Timer_Ms (2_000, 10)),
                 20_000, "2000 * 10 = 20000");
      Assert_Eq (Long_Long_Integer (Timing.Unscale_Timer_Ms (3_000, 10)),
                 30_000, "3000 * 10 = 30000");
      Assert_Eq (Long_Long_Integer (Timing.Unscale_Timer_Ms (250, 20)),
                 5_000, "250 * 20 = 5000");
      Assert_Eq (Long_Long_Integer (Timing.Unscale_Timer_Ms (1_500, 20)),
                 30_000, "1500 * 20 = 30000");
   end Test_Unscale_Timer_Ms;

   overriding procedure Register_Tests (T : in out Test_Case) is
      use AUnit.Test_Cases.Registration;
   begin
      Register_Routine
        (T, Test_Constants'Access, "SPEC.md and TEST.md named constants");
      Register_Routine
        (T, Test_Scale'Access, "Scale divides required times exactly (D9)");
      Register_Routine
        (T, Test_To_Bridge_Ms_Truncation'Access,
         "To_Bridge_Ms truncates toward zero with sub-ms precision (D9)");
      Register_Routine
        (T, Test_Unscale_Timer_Ms'Access,
         "Unscale_Timer_Ms restores bridge ms (D9)");
   end Register_Tests;

   overriding function Name (T : Test_Case) return AUnit.Message_String is
      pragma Unreferenced (T);
   begin
      return AUnit.Format ("Timing unit tests");
   end Name;

end Timing_Tests;
