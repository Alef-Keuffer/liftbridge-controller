pragma Ada_2022;

package body Messages with SPARK_Mode is

   procedure Lemma_Parse_Equal (A, B : String) with
     Ghost,
     Global             => null,
     Subprogram_Variant => (Decreases => A'Length),
     Pre                => A'Length in 1 .. 10
                           and then A'Length = B'Length
                           and then (for all I in A'Range => A (I) in Digit_Char)
                           and then (for all I in B'Range => B (I) in Digit_Char)
                           and then (for all K in 0 .. A'Length - 1 =>
                                       A (A'First + K) = B (B'First + K)),
     Post               => Parse_Natural (A) = Parse_Natural (B);

   procedure Lemma_Parse_Equal (A, B : String) is
   begin
      if A'Length > 1 then
         Lemma_Parse_Equal
           (A (A'First + 1 .. A'Last),
            B (B'First + 1 .. B'Last));
      end if;
   end Lemma_Parse_Equal;

   function Format_Natural (N : Natural) return String is
      Buf   : String (1 .. 10) := [others => '0'];
      Pos   : Positive range 1 .. 10 := 10;
      Rem_V : Natural := N;
      Digit : Natural range 0 .. 9;
   begin
      if N = 0 then
         return "0";
      end if;

      Digit := Rem_V mod 10;
      Rem_V := Rem_V / 10;
      Buf (10) := Character'Val (Character'Pos ('0') + Digit);

      while Rem_V > 0 loop
         pragma Loop_Variant (Decreases => Rem_V);
         pragma Loop_Invariant
           (for all I in Pos .. 10 => Buf (I) in Digit_Char);
         pragma Loop_Invariant
           (Long_Long_Integer (N) =
              Long_Long_Integer (Rem_V) * Pow10 (11 - Pos)
              + Parse_Natural (Buf (Pos .. 10)));
         pragma Loop_Invariant
           (Long_Long_Integer (Rem_V) < Pow10 (Pos - 1));
         pragma Loop_Invariant
           (if Rem_V = 0 then Buf (Pos) /= '0');

         Pos := Pos - 1;
         Digit := Rem_V mod 10;
         Rem_V := Rem_V / 10;
         Buf (Pos) := Character'Val (Character'Pos ('0') + Digit);
      end loop;
      pragma Assert (Long_Long_Integer (N) = Parse_Natural (Buf (Pos .. 10)));

      declare
         Len    : constant Positive range 1 .. 10 := 11 - Pos;
         Result : String (1 .. Len) := [others => '0'];
      begin
         for K in 0 .. Len - 1 loop
            Result (1 + K) := Buf (Pos + K);
            pragma Loop_Invariant
              (for all J in 0 .. K => Result (1 + J) = Buf (Pos + J));
            pragma Loop_Invariant
              (for all J in 1 .. 1 + K => Result (J) in Digit_Char);
         end loop;
         Lemma_Parse_Equal (Buf (Pos .. 10), Result);
         return Result;
      end;
   end Format_Natural;

   function Format_Message (E : Log_Entry) return String is
   begin
      case E.Kind is
         when Msg_Span_Occupied =>
            return "In(Road, SpanOccupied)";
         when Msg_Span_Clear =>
            return "In(Road, SpanClear)";
         when Msg_Barriers_Down =>
            return "In(Road, BarriersDown)";
         when Msg_Barriers_Up =>
            return "In(Road, BarriersUp)";
         when Msg_Light_Red =>
            return "Out(Road, Light(Red))";
         when Msg_Light_Green =>
            return "Out(Road, Light(Green))";
         when Msg_Barriers_Down_Cmd =>
            return "Out(Road, Barriers(Down))";
         when Msg_Barriers_Up_Cmd =>
            return "Out(Road, Barriers(Up))";
         when Msg_Approach_Occupied =>
            return "In(River, ApproachOccupied)";
         when Msg_Approach_Clear =>
            return "In(River, ApproachClear)";
         when Msg_Channel_Occupied =>
            return "In(River, ChannelOccupied)";
         when Msg_Channel_Clear =>
            return "In(River, ChannelClear)";
         when Msg_Signal_Red =>
            return "In(River, SignalRed)";
         when Msg_Signal_Green_Cmd =>
            return "Out(River, Signal(Green))";
         when Msg_Signal_Red_Cmd =>
            return "Out(River, Signal(Red))";
         when Msg_Motor_Raise =>
            return "Out(Span, Motor(Raise))";
         when Msg_Motor_Lower =>
            return "Out(Span, Motor(Lower))";
         when Msg_Raised =>
            return "In(Span, Raised)";
         when Msg_Down =>
            return "In(Span, Down)";
         when Msg_Alarm =>
            if E.Source = Road then
               return "Out(Road, Alarm)";
            else
               return "Out(Span, Alarm)";
            end if;
         when Msg_Request =>
            if E.Dir = Dir_Out then
               return "Out(River, Request)";
            else
               return "In(Span, Request)";
            end if;
         when Msg_Revoke =>
            if E.Dir = Dir_Out then
               return "Out(Span, Revoke)";
            else
               return "In(Road, Revoke)";
            end if;
         when Msg_Release_Road =>
            if E.Dir = Dir_Out then
               return "Out(Road, Release)";
            else
               return "In(Span, Release(Road))";
            end if;
         when Msg_Release_River =>
            if E.Dir = Dir_Out then
               return "Out(River, Release)";
            else
               return "In(Span, Release(River))";
            end if;
         when Msg_Granted_River =>
            if E.Dir = Dir_Out then
               return "Out(Span, Granted(River))";
            else
               return "In(River, Granted)";
            end if;
         when Msg_Granted_Road =>
            if E.Dir = Dir_Out then
               return "Out(Span, Granted(Road))";
            else
               return "In(Road, Granted)";
            end if;
         when Msg_Stop_Timer =>
            case E.Source is
               when Road  => return "Out(Road, StopTimer)";
               when River => return "Out(River, StopTimer)";
               when Span  => return "Out(Span, StopTimer)";
            end case;
         when Msg_Timeout =>
            case E.Source is
               when Road  => return "In(Road, Timeout)";
               when River => return "In(River, Timeout)";
               when Span  => return "In(Span, Timeout)";
            end case;
         when Msg_Start_Timer =>
            case E.Source is
               when Road =>
                  return "Out(Road, StartTimer("
                         & Format_Natural (E.Timer_Ms) & "))";
               when River =>
                  return "Out(River, StartTimer("
                         & Format_Natural (E.Timer_Ms) & "))";
               when Span =>
                  return "Out(Span, StartTimer("
                         & Format_Natural (E.Timer_Ms) & "))";
            end case;
      end case;
   end Format_Message;

end Messages;
