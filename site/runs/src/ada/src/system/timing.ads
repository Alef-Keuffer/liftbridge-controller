pragma Ada_2022;
with Ada.Real_Time;

--  Named required times (SPEC.md section 2.2), test and implementation times
--  (TEST.md section 3.4), speed scaling, and monotonic microsecond conversion.
--  Implements: C1, C2, D9, D15, D18, D19
package Timing with SPARK_Mode is

   --  Required times (SPEC.md section 2.2), in milliseconds
   BARRIER_TIME      : constant Positive := 5_000;
   SPAN_TIME         : constant Positive := 20_000;
   CROSSING_TIME     : constant Positive := 10_000;
   BOAT_WAIT_LIMIT   : constant Positive := 30_000;
   ROAD_REOPEN_LIMIT : constant Positive := 25_000;
   BOAT_GIVE_UP      : constant Positive := 20_000;
   ROAD_MIN_OPEN     : constant Positive := 30_000;
   NEXT_BOAT_LIMIT   : constant Positive := 85_000;

   --  Test and implementation constants (TEST.md section 3.4 & SPEC.md C1)
   CAR_CROSS      : constant Positive := 5_000;
   BOAT_ENTER     : constant Positive := 5_000;
   BOAT_PASS      : constant Positive := 10_000;
   BARRIER_TRAVEL : constant Positive := 4_000;
   SPAN_TRAVEL    : constant Positive := 15_000;
   POLL           : constant Positive := 2;
   QUIET_TIME     : constant Positive := 40_000;
   RUN_LIMIT      : constant Positive := 300_000;
   SLACK          : constant Positive := 500;
   QUEUE          : constant Positive := 16;

   Poll_Span : constant Ada.Real_Time.Time_Span :=
     Ada.Real_Time.Milliseconds (POLL);

   --  Run-length bound (24 hours = 86_400 s, far above RUN_LIMIT = 300 s)
   Max_Run_Seconds : constant Positive := 86_400;
   Max_Elapsed_Us  : constant Long_Long_Integer :=
     Long_Long_Integer (Max_Run_Seconds) * 1_000_000;

   subtype Elapsed_Us_Type is Long_Long_Integer range 0 .. Max_Elapsed_Us;

   --  TEST.md section 3.4: speed must divide 1000
   subtype Speed_Factor is Positive range 1 .. 1_000 with
     Dynamic_Predicate => 1_000 mod Speed_Factor = 0;

   Reference_Speed : constant Speed_Factor := 10;
   --  TEST.md section 3.4: safe upper bound for shared CI runners
   CI_Speed        : constant Speed_Factor := 20;

   type Timing_Config is record
      Barrier_Time_Ms  : Positive := BARRIER_TIME;
      Span_Time_Ms     : Positive := SPAN_TIME;
      Boat_Give_Up_Ms  : Positive := BOAT_GIVE_UP;
      Road_Min_Open_Ms : Positive := ROAD_MIN_OPEN;
   end record;

   Spec_Timing : constant Timing_Config :=
     (Barrier_Time_Ms  => BARRIER_TIME,
      Span_Time_Ms     => SPAN_TIME,
      Boat_Give_Up_Ms  => BOAT_GIVE_UP,
      Road_Min_Open_Ms => ROAD_MIN_OPEN);

   type Hardware_Config is record
      Barrier_Travel_Ms      : Positive := BARRIER_TRAVEL;
      Span_Travel_Ms         : Positive := SPAN_TRAVEL;
      Stuck_Barrier_Movement : Natural  := 0;
      Stuck_Span_Movement    : Natural  := 0;
   end record;

   Default_Hardware : constant Hardware_Config :=
     (Barrier_Travel_Ms      => BARRIER_TRAVEL,
      Span_Travel_Ms         => SPAN_TRAVEL,
      Stuck_Barrier_Movement => 0,
      Stuck_Span_Movement    => 0);

   --  Scales required controller times by Speed (whole seconds, exact division).
   --  Implements: D9
   function Scale
     (Times : Timing_Config;
      Speed : Speed_Factor) return Timing_Config
   with
     Global => null,
     Pre    => Times.Barrier_Time_Ms mod 1_000 = 0
               and then Times.Span_Time_Ms mod 1_000 = 0
               and then Times.Boat_Give_Up_Ms mod 1_000 = 0
               and then Times.Road_Min_Open_Ms mod 1_000 = 0,
     Post   => Scale'Result.Barrier_Time_Ms = Times.Barrier_Time_Ms / Speed
               and then Scale'Result.Barrier_Time_Ms * Speed =
                          Times.Barrier_Time_Ms
               and then Scale'Result.Span_Time_Ms = Times.Span_Time_Ms / Speed
               and then Scale'Result.Span_Time_Ms * Speed = Times.Span_Time_Ms
               and then Scale'Result.Boat_Give_Up_Ms =
                          Times.Boat_Give_Up_Ms / Speed
               and then Scale'Result.Boat_Give_Up_Ms * Speed =
                          Times.Boat_Give_Up_Ms
               and then Scale'Result.Road_Min_Open_Ms =
                          Times.Road_Min_Open_Ms / Speed
               and then Scale'Result.Road_Min_Open_Ms * Speed =
                          Times.Road_Min_Open_Ms;

   --  Integer scaling for scenario / hardware durations (TEST.md section 3.4).
   function Scale_Ms
     (Ms    : Natural;
      Speed : Speed_Factor) return Natural
   with
     Global => null,
     Post   => Scale_Ms'Result = Ms / Speed;

   --  3-way-clamped Seconds-split microsecond elapsed time (1 us precision,
   --  never uses To_Duration, zero overflow for any Start_Time / Now).
   function Elapsed_Microseconds
     (Start_Time : Ada.Real_Time.Time;
      Now        : Ada.Real_Time.Time) return Elapsed_Us_Type
   with Global => null;

   --  TEST.md section 3.4: bridge_ms = elapsed_fine * speed / fine_per_ms,
   --  multiplying before integer division that truncates toward zero.
   --  Implements: D9
   function To_Bridge_Ms
     (Elapsed_Us : Elapsed_Us_Type;
      Speed      : Speed_Factor) return Long_Long_Integer
   with
     Global => null,
     Post   => To_Bridge_Ms'Result =
                 (Elapsed_Us * Long_Long_Integer (Speed)) / 1_000
               and then To_Bridge_Ms'Result >= 0;

   --  Converts a controller's scaled StartTimer(ms) duration back to bridge ms.
   --  Implements: D9
   function Unscale_Timer_Ms
     (Real_Ms : Natural;
      Speed   : Speed_Factor) return Natural
   with
     Global => null,
     Pre    => Real_Ms <= Natural'Last / Speed,
     Post   => Unscale_Timer_Ms'Result = Real_Ms * Speed;

   --  Overflow-free deadline helper for controller timers and hardware travel.
   --  Implements: D15
   function Add_Ms
     (Base : Ada.Real_Time.Time;
      Ms   : Positive) return Ada.Real_Time.Time
   with Global => null;

end Timing;
