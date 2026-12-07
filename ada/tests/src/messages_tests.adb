pragma Ada_2022;
with AUnit.Assertions; use AUnit.Assertions;
with Messages;

package body Messages_Tests is

   function Make
     (Dir      : Messages.Direction;
      Source   : Messages.Controller_Id;
      Kind     : Messages.Log_Msg_Kind;
      Timer_Ms : Natural := 0) return Messages.Log_Entry
   is
   begin
      return
        (Elapsed_Us => 0,
         Dir        => Dir,
         Source     => Source,
         Kind       => Kind,
         Timer_Ms   => Timer_Ms);
   end Make;

   --  Verifies: D8
   procedure Test_Non_Timer_Messages
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
   begin
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.Road, Messages.Msg_Span_Occupied)),
              "In(Road, SpanOccupied)", "SpanOccupied");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.Road, Messages.Msg_Span_Clear)),
              "In(Road, SpanClear)", "SpanClear");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.Road, Messages.Msg_Barriers_Down)),
              "In(Road, BarriersDown)", "BarriersDown");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.Road, Messages.Msg_Barriers_Up)),
              "In(Road, BarriersUp)", "BarriersUp");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Road, Messages.Msg_Light_Red)),
              "Out(Road, Light(Red))", "Light(Red)");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Road, Messages.Msg_Light_Green)),
              "Out(Road, Light(Green))", "Light(Green)");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Road, Messages.Msg_Barriers_Down_Cmd)),
              "Out(Road, Barriers(Down))", "Barriers(Down)");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Road, Messages.Msg_Barriers_Up_Cmd)),
              "Out(Road, Barriers(Up))", "Barriers(Up)");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Road, Messages.Msg_Alarm)),
              "Out(Road, Alarm)", "Road Alarm");

      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.River, Messages.Msg_Approach_Occupied)),
              "In(River, ApproachOccupied)", "ApproachOccupied");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.River, Messages.Msg_Approach_Clear)),
              "In(River, ApproachClear)", "ApproachClear");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.River, Messages.Msg_Channel_Occupied)),
              "In(River, ChannelOccupied)", "ChannelOccupied");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.River, Messages.Msg_Channel_Clear)),
              "In(River, ChannelClear)", "ChannelClear");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.River, Messages.Msg_Signal_Red)),
              "In(River, SignalRed)", "SignalRed");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.River, Messages.Msg_Signal_Green_Cmd)),
              "Out(River, Signal(Green))", "Signal(Green)");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.River, Messages.Msg_Signal_Red_Cmd)),
              "Out(River, Signal(Red))", "Signal(Red)");

      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Span, Messages.Msg_Motor_Raise)),
              "Out(Span, Motor(Raise))", "Motor(Raise)");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Span, Messages.Msg_Motor_Lower)),
              "Out(Span, Motor(Lower))", "Motor(Lower)");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.Span, Messages.Msg_Raised)),
              "In(Span, Raised)", "Raised");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.Span, Messages.Msg_Down)),
              "In(Span, Down)", "Down");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Span, Messages.Msg_Alarm)),
              "Out(Span, Alarm)", "Span Alarm");

      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.River, Messages.Msg_Request)),
              "Out(River, Request)", "Out Request");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.Span, Messages.Msg_Request)),
              "In(Span, Request)", "In Request");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Span, Messages.Msg_Revoke)),
              "Out(Span, Revoke)", "Out Revoke");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.Road, Messages.Msg_Revoke)),
              "In(Road, Revoke)", "In Revoke");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Road, Messages.Msg_Release_Road)),
              "Out(Road, Release)", "Out Road Release");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.Span, Messages.Msg_Release_Road)),
              "In(Span, Release(Road))", "In Span Release(Road)");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.River, Messages.Msg_Release_River)),
              "Out(River, Release)", "Out River Release");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.Span, Messages.Msg_Release_River)),
              "In(Span, Release(River))", "In Span Release(River)");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Span, Messages.Msg_Granted_River)),
              "Out(Span, Granted(River))", "Out Granted(River)");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.River, Messages.Msg_Granted_River)),
              "In(River, Granted)", "In River Granted");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Span, Messages.Msg_Granted_Road)),
              "Out(Span, Granted(Road))", "Out Granted(Road)");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.Road, Messages.Msg_Granted_Road)),
              "In(Road, Granted)", "In Road Granted");

      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Road, Messages.Msg_Stop_Timer)),
              "Out(Road, StopTimer)", "Road StopTimer");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.River, Messages.Msg_Stop_Timer)),
              "Out(River, StopTimer)", "River StopTimer");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Span, Messages.Msg_Stop_Timer)),
              "Out(Span, StopTimer)", "Span StopTimer");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.Road, Messages.Msg_Timeout)),
              "In(Road, Timeout)", "Road Timeout");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.River, Messages.Msg_Timeout)),
              "In(River, Timeout)", "River Timeout");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_In, Messages.Span, Messages.Msg_Timeout)),
              "In(Span, Timeout)", "Span Timeout");
   end Test_Non_Timer_Messages;

   --  Verifies: D8
   procedure Test_Start_Timer_And_Format_Natural
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
   begin
      Assert (Messages.Format_Natural (0), "0", "Format_Natural(0)");
      Assert (Messages.Format_Natural (1), "1", "Format_Natural(1)");
      Assert (Messages.Format_Natural (10), "10", "Format_Natural(10)");
      Assert (Messages.Format_Natural (5_000), "5000", "Format_Natural(5000)");
      Assert (Messages.Format_Natural (20_000), "20000", "Format_Natural(20000)");
      Assert (Messages.Format_Natural (30_000), "30000", "Format_Natural(30000)");
      Assert (Messages.Format_Natural (Natural'Last),
              "2147483647", "Format_Natural(Natural'Last)");

      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Road, Messages.Msg_Start_Timer, 5_000)),
              "Out(Road, StartTimer(5000))", "Road StartTimer(5000)");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Road, Messages.Msg_Start_Timer, 30_000)),
              "Out(Road, StartTimer(30000))", "Road StartTimer(30000)");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.River, Messages.Msg_Start_Timer, 20_000)),
              "Out(River, StartTimer(20000))", "River StartTimer(20000)");
      Assert (Messages.Format_Message
                (Make (Messages.Dir_Out, Messages.Span, Messages.Msg_Start_Timer, 20_000)),
              "Out(Span, StartTimer(20000))", "Span StartTimer(20000)");
   end Test_Start_Timer_And_Format_Natural;

   --  Verifies: D8
   procedure Test_Is_Received_Copy
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
   begin
      --  All 6 controller-to-controller received copies return True
      Assert (Messages.Is_Received_Copy
                (Make (Messages.Dir_In, Messages.Span, Messages.Msg_Request)),
              "In Request is received copy");
      Assert (Messages.Is_Received_Copy
                (Make (Messages.Dir_In, Messages.Road, Messages.Msg_Revoke)),
              "In Revoke is received copy");
      Assert (Messages.Is_Received_Copy
                (Make (Messages.Dir_In, Messages.Span, Messages.Msg_Release_Road)),
              "In Release(Road) is received copy");
      Assert (Messages.Is_Received_Copy
                (Make (Messages.Dir_In, Messages.Span, Messages.Msg_Release_River)),
              "In Release(River) is received copy");
      Assert (Messages.Is_Received_Copy
                (Make (Messages.Dir_In, Messages.Road, Messages.Msg_Granted_Road)),
              "In Road Granted is received copy");
      Assert (Messages.Is_Received_Copy
                (Make (Messages.Dir_In, Messages.River, Messages.Msg_Granted_River)),
              "In River Granted is received copy");

      --  Sent copies and hardware/timer messages return False
      Assert (not Messages.Is_Received_Copy
                (Make (Messages.Dir_Out, Messages.River, Messages.Msg_Request)),
              "Out Request is kept");
      Assert (not Messages.Is_Received_Copy
                (Make (Messages.Dir_Out, Messages.Span, Messages.Msg_Revoke)),
              "Out Revoke is kept");
      Assert (not Messages.Is_Received_Copy
                (Make (Messages.Dir_Out, Messages.Road, Messages.Msg_Release_Road)),
              "Out Road Release is kept");
      Assert (not Messages.Is_Received_Copy
                (Make (Messages.Dir_Out, Messages.River, Messages.Msg_Release_River)),
              "Out River Release is kept");
      Assert (not Messages.Is_Received_Copy
                (Make (Messages.Dir_Out, Messages.Span, Messages.Msg_Granted_Road)),
              "Out Granted(Road) is kept");
      Assert (not Messages.Is_Received_Copy
                (Make (Messages.Dir_Out, Messages.Span, Messages.Msg_Granted_River)),
              "Out Granted(River) is kept");
      Assert (not Messages.Is_Received_Copy
                (Make (Messages.Dir_In, Messages.Road, Messages.Msg_Span_Occupied)),
              "In SpanOccupied is kept");
      Assert (not Messages.Is_Received_Copy
                (Make (Messages.Dir_In, Messages.River, Messages.Msg_Signal_Red)),
              "In SignalRed is kept");
      Assert (not Messages.Is_Received_Copy
                (Make (Messages.Dir_In, Messages.Road, Messages.Msg_Timeout)),
              "In Timeout is kept");
   end Test_Is_Received_Copy;

   overriding procedure Register_Tests (T : in out Test_Case) is
      use AUnit.Test_Cases.Registration;
   begin
      Register_Routine
        (T, Test_Non_Timer_Messages'Access,
         "Exact SPEC.md section 3.1 strings for non-timer messages (D8)");
      Register_Routine
        (T, Test_Start_Timer_And_Format_Natural'Access,
         "Format_Natural and StartTimer(ms) formatting (D8)");
      Register_Routine
        (T, Test_Is_Received_Copy'Access,
         "Is_Received_Copy filtering (D8)");
   end Register_Tests;

   overriding function Name (T : Test_Case) return AUnit.Message_String is
      pragma Unreferenced (T);
   begin
      return AUnit.Format ("Messages unit tests");
   end Name;

end Messages_Tests;
