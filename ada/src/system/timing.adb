pragma Ada_2022;

package body Timing with SPARK_Mode is

   use type Ada.Real_Time.Time;
   use type Ada.Real_Time.Time_Span;

   Max_Span : constant Ada.Real_Time.Time_Span :=
     Ada.Real_Time.Seconds (Max_Run_Seconds);

   procedure Lemma_Div_Exact
     (Value : Positive;
      Speed : Speed_Factor)
   with
     Ghost,
     Global => null,
     Pre    => Value mod 1_000 = 0,
     Post   => (Value / Speed) >= 1
               and then (Value / Speed) * Speed = Value;

   procedure Lemma_Div_Exact
     (Value : Positive;
      Speed : Speed_Factor)
   is
      Sec_Factor : constant Positive := Value / 1_000;
      Sub_Factor : constant Positive := 1_000 / Speed;
   begin
      pragma Assert (Sub_Factor * Speed = 1_000);
      pragma Assert (Sec_Factor * 1_000 = Value);
      pragma Assert (Value = (Sec_Factor * Sub_Factor) * Speed);
   end Lemma_Div_Exact;

   function Scale
     (Times : Timing_Config;
      Speed : Speed_Factor) return Timing_Config
   is
   begin
      Lemma_Div_Exact (Times.Barrier_Time_Ms, Speed);
      Lemma_Div_Exact (Times.Span_Time_Ms, Speed);
      Lemma_Div_Exact (Times.Boat_Give_Up_Ms, Speed);
      Lemma_Div_Exact (Times.Road_Min_Open_Ms, Speed);
      return
        (Barrier_Time_Ms  => Times.Barrier_Time_Ms / Speed,
         Span_Time_Ms     => Times.Span_Time_Ms / Speed,
         Boat_Give_Up_Ms  => Times.Boat_Give_Up_Ms / Speed,
         Road_Min_Open_Ms => Times.Road_Min_Open_Ms / Speed);
   end Scale;

   function Scale_Ms
     (Ms    : Natural;
      Speed : Speed_Factor) return Natural
   is
   begin
      return Ms / Speed;
   end Scale_Ms;

   function Elapsed_Microseconds
     (Start_Time : Ada.Real_Time.Time;
      Now        : Ada.Real_Time.Time) return Elapsed_Us_Type
   is
      Span      : Ada.Real_Time.Time_Span;
      Whole_Sec : Integer;
      Rem_Span  : Ada.Real_Time.Time_Span;
      Rem_Us    : Integer;
   begin
      if Now <= Start_Time then
         return 0;
      elsif Start_Time <= Ada.Real_Time.Time_Last - Max_Span
        and then Now >= Start_Time + Max_Span
      then
         return Max_Elapsed_Us;
      else
         Span := Now - Start_Time;
         if Span >= Max_Span then
            return Max_Elapsed_Us;
         elsif Span <= Ada.Real_Time.Time_Span_Zero then
            return 0;
         else
            Whole_Sec := Span / Ada.Real_Time.Seconds (1);
            Rem_Span  := Span - Ada.Real_Time.Seconds (Whole_Sec);
            Rem_Us    := Rem_Span / Ada.Real_Time.Microseconds (1);
            return Long_Long_Integer (Whole_Sec) * 1_000_000
                   + Long_Long_Integer (Rem_Us);
         end if;
      end if;
   end Elapsed_Microseconds;

   function To_Bridge_Ms
     (Elapsed_Us : Elapsed_Us_Type;
      Speed      : Speed_Factor) return Long_Long_Integer
   is
   begin
      return (Elapsed_Us * Long_Long_Integer (Speed)) / 1_000;
   end To_Bridge_Ms;

   function Unscale_Timer_Ms
     (Real_Ms : Natural;
      Speed   : Speed_Factor) return Natural
   is
   begin
      return Real_Ms * Speed;
   end Unscale_Timer_Ms;

   function Add_Ms
     (Base : Ada.Real_Time.Time;
      Ms   : Positive) return Ada.Real_Time.Time
   is
      Span : constant Ada.Real_Time.Time_Span :=
        Ada.Real_Time.Milliseconds (Ms);
   begin
      if Base <= Ada.Real_Time.Time_Last - Span then
         return Base + Span;
      else
         return Ada.Real_Time.Time_Last;
      end if;
   end Add_Ms;

end Timing;
