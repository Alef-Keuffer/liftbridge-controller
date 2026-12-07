pragma Ada_2022;
package body Timing with SPARK_Mode is

   use type Ada.Real_Time.Time;
   use type Ada.Real_Time.Time_Span;

   Max_Span : constant Ada.Real_Time.Time_Span :=
     Ada.Real_Time.Seconds (Max_Run_Seconds);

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
      Speed      : Speed_Type) return Long_Long_Integer
   is
   begin
      return (Elapsed_Us * Long_Long_Integer (Speed)) / 1_000;
   end To_Bridge_Ms;

end Timing;
