pragma Ada_2022;
with Ada.Real_Time;

package Timing with SPARK_Mode is

   --  SPEC.md C1 & TEST.md section 3.4
   Queue_Capacity  : constant Positive := 16;
   Poll_Ms         : constant Positive := 2;
   Poll_Span       : constant Ada.Real_Time.Time_Span :=
     Ada.Real_Time.Milliseconds (Poll_Ms);

   --  Run-length bound (24 hours = 86_400 s, far above RUN_LIMIT = 300 s)
   Max_Run_Seconds : constant Positive := 86_400;
   Max_Elapsed_Us  : constant Long_Long_Integer :=
     Long_Long_Integer (Max_Run_Seconds) * 1_000_000;

   subtype Elapsed_Us_Type is Long_Long_Integer range 0 .. Max_Elapsed_Us;
   subtype Speed_Type is Positive range 1 .. 1_000;

   type Timing_Config is record
      Barrier_Time_Ms : Positive := 5_000;
      Span_Time_Ms    : Positive := 20_000;
      Boat_Give_Up_Ms : Positive := 20_000;
      Road_Min_Open_Ms : Positive := 30_000;
   end record;

   type Hardware_Config is record
      Barrier_Travel_Ms : Positive := 4_000;
      Span_Travel_Ms    : Positive := 15_000;
   end record;

   --  Verified #119 idiom: 3-way clamp + Seconds-split (1 us precision, zero Annotate)
   function Elapsed_Microseconds
     (Start_Time : Ada.Real_Time.Time;
      Now        : Ada.Real_Time.Time) return Elapsed_Us_Type
   with Global => null;

   --  TEST.md section 3.4: bridge_ms = elapsed_fine * speed / fine_per_ms
   --  multiplying before integer division that truncates toward zero.
   function To_Bridge_Ms
     (Elapsed_Us : Elapsed_Us_Type;
      Speed      : Speed_Type) return Long_Long_Integer
   with
     Global => null,
     Post   => To_Bridge_Ms'Result =
                 (Elapsed_Us * Long_Long_Integer (Speed)) / 1_000
               and then To_Bridge_Ms'Result >= 0;

end Timing;
