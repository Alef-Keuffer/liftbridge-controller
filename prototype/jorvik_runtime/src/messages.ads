pragma Ada_2022;
package Messages with SPARK_Mode is

   --  Minimal prototype message vocabularies for the 8 bounded queues (C1)
   type Road_Msg is (Span_Occupied, Span_Clear, Barriers_Down, Barriers_Up, Revoke, Granted);
   type River_Msg is (Approach_Occupied, Approach_Clear, Channel_Occupied, Channel_Clear, Signal_Red, Granted);
   type Span_Msg is (Request, Release_Road, Release_River, Raised, Down);
   type Road_HW_Msg is (Enter, Leave, Light_Red, Light_Green, Barriers_Down_Cmd, Barriers_Up_Cmd, Alarm_Cmd);
   type River_HW_Msg is (Arrive, Pass, Turn_Back, Leave, Signal_Green_Cmd, Signal_Red_Cmd);
   type Span_HW_Msg is (Motor_Raise, Motor_Lower, Alarm_Cmd);
   type Road_Reply is (Green, Red, Entered, Stopped);
   type River_Reply is (Green, Red, Passed, Stopped);

   type Controller_Id is (Road, River, Span);
   type Direction is (Dir_In, Dir_Out);

   --  Minimal subset of logged message kinds to exercise RunContext filtering
   type Log_Msg_Kind is
     (Msg_Span_Occupied,
      Msg_Span_Clear,
      Msg_Request,
      Msg_Revoke,
      Msg_Release_Road,
      Msg_Release_River,
      Msg_Granted_Road,
      Msg_Granted_River,
      Msg_Start_Timer,
      Msg_Timeout);

   --  Raw monotonic reading in microseconds (0 .. 24 hours, matches Timing.Max_Run_Seconds)
   Max_Raw_Us : constant Long_Long_Integer := 86_400 * 1_000_000;
   subtype Raw_Us_Type is Long_Long_Integer range 0 .. Max_Raw_Us;

   type Log_Entry is record
      Elapsed_Us : Raw_Us_Type   := 0;
      Dir        : Direction     := Dir_Out;
      Source     : Controller_Id := Road;
      Kind       : Log_Msg_Kind  := Msg_Span_Occupied;
      Timer_Ms   : Natural       := 0;
   end record;

   --  SPEC.md section 3.1: received copies of controller-to-controller messages
   --  are logged by the receiver but omitted from *.actual.txt for tracecheck.
   function Is_Received_Copy (E : Log_Entry) return Boolean is
     (E.Dir = Dir_In
      and then E.Kind in Msg_Request
                       | Msg_Revoke
                       | Msg_Release_Road
                       | Msg_Release_River
                       | Msg_Granted_Road
                       | Msg_Granted_River)
   with Global => null;

end Messages;
