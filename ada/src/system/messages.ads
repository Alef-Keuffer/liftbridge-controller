pragma Ada_2022;

--  Shared immutable vocabulary of SPEC.md section 3.1 messages and log entries.
--  Depends on nothing (SPEC.md Figure 7).
--  Implements: D8
package Messages with SPARK_Mode is

   --  Messages exchanged over the eight bounded queues (SPEC.md C1, 3.1)
   type Road_Msg is
     (Span_Occupied,
      Span_Clear,
      Barriers_Down,
      Barriers_Up,
      Revoke,
      Granted);

   type River_Msg is
     (Approach_Occupied,
      Approach_Clear,
      Channel_Occupied,
      Channel_Clear,
      Signal_Red,
      Granted);

   type Span_Msg is
     (Request,
      Release_Road,
      Release_River,
      Raised,
      Down);

   type Road_HW_Msg is
     (Enter,
      Leave,
      Light_Red,
      Light_Green,
      Barriers_Down_Cmd,
      Barriers_Up_Cmd,
      Alarm_Cmd);

   type River_HW_Msg is
     (Arrive,
      Pass,
      Turn_Back,
      Leave,
      Signal_Green_Cmd,
      Signal_Red_Cmd);

   type Span_HW_Msg is
     (Motor_Raise,
      Motor_Lower,
      Alarm_Cmd);

   type Road_Reply is (Green, Red, Entered, Stopped);
   type River_Reply is (Green, Red, Passed, Stopped);

   type Controller_Id is (Road, River, Span);
   type Direction is (Dir_In, Dir_Out);

   --  Every logged message kind of SPEC.md section 3.1
   type Log_Msg_Kind is
     (Msg_Span_Occupied,
      Msg_Span_Clear,
      Msg_Barriers_Down,
      Msg_Barriers_Up,
      Msg_Light_Red,
      Msg_Light_Green,
      Msg_Barriers_Down_Cmd,
      Msg_Barriers_Up_Cmd,
      Msg_Approach_Occupied,
      Msg_Approach_Clear,
      Msg_Channel_Occupied,
      Msg_Channel_Clear,
      Msg_Signal_Red,
      Msg_Signal_Green_Cmd,
      Msg_Signal_Red_Cmd,
      Msg_Motor_Raise,
      Msg_Motor_Lower,
      Msg_Raised,
      Msg_Down,
      Msg_Alarm,
      Msg_Request,
      Msg_Revoke,
      Msg_Release_Road,
      Msg_Release_River,
      Msg_Granted_River,
      Msg_Granted_Road,
      Msg_Start_Timer,
      Msg_Stop_Timer,
      Msg_Timeout);

   --  Raw monotonic reading in microseconds (0 .. 24 hours, matching
   --  Timing.Max_Run_Seconds while keeping Messages free of dependencies).
   Max_Raw_Us : constant Long_Long_Integer := 86_400 * 1_000_000;
   subtype Raw_Us_Type is Long_Long_Integer range 0 .. Max_Raw_Us;

   type Log_Entry is record
      Elapsed_Us : Raw_Us_Type   := 0;
      Dir        : Direction     := Dir_In;
      Source     : Controller_Id := Road;
      Kind       : Log_Msg_Kind  := Msg_Span_Occupied;
      Timer_Ms   : Natural       := 0;
   end record;

   --  Valid (Dir, Source, Kind) triples per SPEC.md section 3.1 table.
   function Is_Valid_Log_Entry (E : Log_Entry) return Boolean is
     (case E.Kind is
        when Msg_Span_Occupied
           | Msg_Span_Clear
           | Msg_Barriers_Down
           | Msg_Barriers_Up =>
          E.Dir = Dir_In and then E.Source = Road,
        when Msg_Light_Red
           | Msg_Light_Green
           | Msg_Barriers_Down_Cmd
           | Msg_Barriers_Up_Cmd =>
          E.Dir = Dir_Out and then E.Source = Road,
        when Msg_Approach_Occupied
           | Msg_Approach_Clear
           | Msg_Channel_Occupied
           | Msg_Channel_Clear
           | Msg_Signal_Red =>
          E.Dir = Dir_In and then E.Source = River,
        when Msg_Signal_Green_Cmd
           | Msg_Signal_Red_Cmd =>
          E.Dir = Dir_Out and then E.Source = River,
        when Msg_Motor_Raise
           | Msg_Motor_Lower =>
          E.Dir = Dir_Out and then E.Source = Span,
        when Msg_Raised
           | Msg_Down =>
          E.Dir = Dir_In and then E.Source = Span,
        when Msg_Alarm =>
          E.Dir = Dir_Out and then E.Source in Road | Span,
        when Msg_Request =>
          (E.Dir = Dir_Out and then E.Source = River)
          or else (E.Dir = Dir_In and then E.Source = Span),
        when Msg_Revoke =>
          (E.Dir = Dir_Out and then E.Source = Span)
          or else (E.Dir = Dir_In and then E.Source = Road),
        when Msg_Release_Road =>
          (E.Dir = Dir_Out and then E.Source = Road)
          or else (E.Dir = Dir_In and then E.Source = Span),
        when Msg_Release_River =>
          (E.Dir = Dir_Out and then E.Source = River)
          or else (E.Dir = Dir_In and then E.Source = Span),
        when Msg_Granted_River =>
          (E.Dir = Dir_Out and then E.Source = Span)
          or else (E.Dir = Dir_In and then E.Source = River),
        when Msg_Granted_Road =>
          (E.Dir = Dir_Out and then E.Source = Span)
          or else (E.Dir = Dir_In and then E.Source = Road),
        when Msg_Start_Timer
           | Msg_Stop_Timer =>
          E.Dir = Dir_Out,
        when Msg_Timeout =>
          E.Dir = Dir_In)
   with Global => null;

   subtype Valid_Log_Entry is Log_Entry with
     Dynamic_Predicate => Is_Valid_Log_Entry (Valid_Log_Entry);

   Default_Log_Entry : constant Valid_Log_Entry :=
     (Elapsed_Us => 0,
      Dir        => Dir_In,
      Source     => Road,
      Kind       => Msg_Span_Occupied,
      Timer_Ms   => 0);

   --  SPEC.md section 3.1: received copies of controller-to-controller
   --  messages are logged by the receiver but omitted from *.actual.txt.
   function Is_Received_Copy (E : Log_Entry) return Boolean is
     (E.Dir = Dir_In
      and then E.Kind in Msg_Request
                       | Msg_Revoke
                       | Msg_Release_Road
                       | Msg_Release_River
                       | Msg_Granted_Road
                       | Msg_Granted_River)
   with Global => null;

   subtype Digit_Char is Character range '0' .. '9';

   function Pow10 (E : Natural) return Long_Long_Integer is
     (case E is
        when 0      => 1,
        when 1      => 10,
        when 2      => 100,
        when 3      => 1_000,
        when 4      => 10_000,
        when 5      => 100_000,
        when 6      => 1_000_000,
        when 7      => 10_000_000,
        when 8      => 100_000_000,
        when 9      => 1_000_000_000,
        when 10     => 10_000_000_000,
        when others => 100_000_000_000)
   with
     Ghost,
     Global => null,
     Pre    => E <= 11;

   function Digit_Value (C : Digit_Char) return Long_Long_Integer is
     (Long_Long_Integer (Character'Pos (C) - Character'Pos ('0')))
   with
     Ghost,
     Global => null;

   function Parse_Natural (S : String) return Long_Long_Integer is
     (if S'Length = 1 then
         Digit_Value (S (S'First))
      else
         Digit_Value (S (S'First)) * Pow10 (S'Length - 1)
         + Parse_Natural (S (S'First + 1 .. S'Last)))
   with
     Ghost,
     Global             => null,
     Subprogram_Variant => (Decreases => S'Length),
     --  11 digits, not 10: Log_Writer.Format_Bridge_Ms reuses this inverse
     --  for bridge times up to Timing.Max_Elapsed_Us (86_400_000_000 ms).
     Pre                => S'Length in 1 .. 11
                           and then (for all I in S'Range =>
                                       S (I) in Digit_Char),
     Post               => Parse_Natural'Result in 0 .. Pow10 (S'Length) - 1;

   --  Pure SPARK decimal formatter (1..10 digits, no leading space, no leading
   --  zero when N > 0), proved via ghost inverse Parse_Natural.
   function Format_Natural (N : Natural) return String with
     Global => null,
     Post   =>
       Format_Natural'Result'First = 1
       and then Format_Natural'Result'Length in 1 .. 10
       and then (for all I in Format_Natural'Result'Range =>
                   Format_Natural'Result (I) in Digit_Char)
       and then (if N = 0 then
                    Format_Natural'Result = "0"
                 else
                    Format_Natural'Result (1) /= '0')
       and then Parse_Natural (Format_Natural'Result) = Long_Long_Integer (N);

   --  Gold-proved formatting matching SPEC.md section 3.1 message table.
   --  Implements: D8
   function Format_Message (E : Log_Entry) return String with
     Global         => null,
     Pre            => Is_Valid_Log_Entry (E),
     --  Bound for Log_Writer.Format_Line's concatenation: the longest line is
     --  "Out(River, StartTimer(" (22) & 10 digits & "))" (2).
     Post           =>
       Format_Message'Result'First = 1
       and then Format_Message'Result'Length <= 34,
     Contract_Cases =>
       (E.Kind = Msg_Span_Occupied =>
          Format_Message'Result = "In(Road, SpanOccupied)",
        E.Kind = Msg_Span_Clear =>
          Format_Message'Result = "In(Road, SpanClear)",
        E.Kind = Msg_Barriers_Down =>
          Format_Message'Result = "In(Road, BarriersDown)",
        E.Kind = Msg_Barriers_Up =>
          Format_Message'Result = "In(Road, BarriersUp)",
        E.Kind = Msg_Light_Red =>
          Format_Message'Result = "Out(Road, Light(Red))",
        E.Kind = Msg_Light_Green =>
          Format_Message'Result = "Out(Road, Light(Green))",
        E.Kind = Msg_Barriers_Down_Cmd =>
          Format_Message'Result = "Out(Road, Barriers(Down))",
        E.Kind = Msg_Barriers_Up_Cmd =>
          Format_Message'Result = "Out(Road, Barriers(Up))",
        E.Kind = Msg_Alarm and then E.Source = Road =>
          Format_Message'Result = "Out(Road, Alarm)",
        E.Kind = Msg_Approach_Occupied =>
          Format_Message'Result = "In(River, ApproachOccupied)",
        E.Kind = Msg_Approach_Clear =>
          Format_Message'Result = "In(River, ApproachClear)",
        E.Kind = Msg_Channel_Occupied =>
          Format_Message'Result = "In(River, ChannelOccupied)",
        E.Kind = Msg_Channel_Clear =>
          Format_Message'Result = "In(River, ChannelClear)",
        E.Kind = Msg_Signal_Red =>
          Format_Message'Result = "In(River, SignalRed)",
        E.Kind = Msg_Signal_Green_Cmd =>
          Format_Message'Result = "Out(River, Signal(Green))",
        E.Kind = Msg_Signal_Red_Cmd =>
          Format_Message'Result = "Out(River, Signal(Red))",
        E.Kind = Msg_Motor_Raise =>
          Format_Message'Result = "Out(Span, Motor(Raise))",
        E.Kind = Msg_Motor_Lower =>
          Format_Message'Result = "Out(Span, Motor(Lower))",
        E.Kind = Msg_Raised =>
          Format_Message'Result = "In(Span, Raised)",
        E.Kind = Msg_Down =>
          Format_Message'Result = "In(Span, Down)",
        E.Kind = Msg_Alarm and then E.Source = Span =>
          Format_Message'Result = "Out(Span, Alarm)",
        E.Kind = Msg_Request and then E.Dir = Dir_Out =>
          Format_Message'Result = "Out(River, Request)",
        E.Kind = Msg_Request and then E.Dir = Dir_In =>
          Format_Message'Result = "In(Span, Request)",
        E.Kind = Msg_Revoke and then E.Dir = Dir_Out =>
          Format_Message'Result = "Out(Span, Revoke)",
        E.Kind = Msg_Revoke and then E.Dir = Dir_In =>
          Format_Message'Result = "In(Road, Revoke)",
        E.Kind = Msg_Release_Road and then E.Dir = Dir_Out =>
          Format_Message'Result = "Out(Road, Release)",
        E.Kind = Msg_Release_Road and then E.Dir = Dir_In =>
          Format_Message'Result = "In(Span, Release(Road))",
        E.Kind = Msg_Release_River and then E.Dir = Dir_Out =>
          Format_Message'Result = "Out(River, Release)",
        E.Kind = Msg_Release_River and then E.Dir = Dir_In =>
          Format_Message'Result = "In(Span, Release(River))",
        E.Kind = Msg_Granted_River and then E.Dir = Dir_Out =>
          Format_Message'Result = "Out(Span, Granted(River))",
        E.Kind = Msg_Granted_River and then E.Dir = Dir_In =>
          Format_Message'Result = "In(River, Granted)",
        E.Kind = Msg_Granted_Road and then E.Dir = Dir_Out =>
          Format_Message'Result = "Out(Span, Granted(Road))",
        E.Kind = Msg_Granted_Road and then E.Dir = Dir_In =>
          Format_Message'Result = "In(Road, Granted)",
        E.Kind = Msg_Stop_Timer and then E.Source = Road =>
          Format_Message'Result = "Out(Road, StopTimer)",
        E.Kind = Msg_Stop_Timer and then E.Source = River =>
          Format_Message'Result = "Out(River, StopTimer)",
        E.Kind = Msg_Stop_Timer and then E.Source = Span =>
          Format_Message'Result = "Out(Span, StopTimer)",
        E.Kind = Msg_Timeout and then E.Source = Road =>
          Format_Message'Result = "In(Road, Timeout)",
        E.Kind = Msg_Timeout and then E.Source = River =>
          Format_Message'Result = "In(River, Timeout)",
        E.Kind = Msg_Timeout and then E.Source = Span =>
          Format_Message'Result = "In(Span, Timeout)",
        E.Kind = Msg_Start_Timer and then E.Source = Road =>
          Format_Message'Result =
            "Out(Road, StartTimer(" & Format_Natural (E.Timer_Ms) & "))",
        E.Kind = Msg_Start_Timer and then E.Source = River =>
          Format_Message'Result =
            "Out(River, StartTimer(" & Format_Natural (E.Timer_Ms) & "))",
        E.Kind = Msg_Start_Timer and then E.Source = Span =>
          Format_Message'Result =
            "Out(Span, StartTimer(" & Format_Natural (E.Timer_Ms) & "))");

end Messages;
