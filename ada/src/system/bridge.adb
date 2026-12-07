pragma Ada_2022;
with River_Controller;
with River_Hardware;
with Road_Controller;
with Road_Hardware;
with Span_Controller;
with Span_Hardware;

--  Implements: C1, C2, D1, D4, D5, D6, D8, D9, D14, D15, P12
package body Bridge with SPARK_Mode is

   use type Ada.Real_Time.Time;

   procedure Start
     (Times    : Timing.Timing_Config;
      Hardware : Timing.Hardware_Config)
   is
      T0  : constant Ada.Real_Time.Time := Ada.Real_Time.Clock;
      Cfg : constant Run_Context.Run_Config :=
        (Start_Time => T0,
         Times      => Times,
         Hardware   => Hardware);
   begin
      Run_Context.Event_Log.Set_Start_Time (T0);
      Run_Context.Coordinator.Publish_Start (Cfg);
   end Start;

   procedure Stop (Acked : out Run_Context.Ack_Range) is
   begin
      Run_Context.Coordinator.Request_Stop;
      Run_Context.Coordinator.Wait_All_Stopped (Acked);
   end Stop;

   procedure Try_Send_Car_Enter (Sent : out Boolean) is
   begin
      Queues.Road_HW_Inbox.Try_Send (Messages.Enter, Sent);
   end Try_Send_Car_Enter;

   procedure Try_Send_Car_Leave (Sent : out Boolean) is
   begin
      Queues.Road_HW_Inbox.Try_Send (Messages.Leave, Sent);
   end Try_Send_Car_Leave;

   procedure Try_Send_Boat_Arrive (Sent : out Boolean) is
   begin
      Queues.River_HW_Inbox.Try_Send (Messages.Arrive, Sent);
   end Try_Send_Boat_Arrive;

   procedure Try_Send_Boat_Pass (Sent : out Boolean) is
   begin
      Queues.River_HW_Inbox.Try_Send (Messages.Pass, Sent);
   end Try_Send_Boat_Pass;

   procedure Try_Send_Boat_Turn_Back (Sent : out Boolean) is
   begin
      Queues.River_HW_Inbox.Try_Send (Messages.Turn_Back, Sent);
   end Try_Send_Boat_Turn_Back;

   procedure Try_Send_Boat_Leave (Sent : out Boolean) is
   begin
      Queues.River_HW_Inbox.Try_Send (Messages.Leave, Sent);
   end Try_Send_Boat_Leave;

   procedure Try_Receive_Road_Reply
     (Reply    : out Messages.Road_Reply;
      Received : out Boolean)
   is
   begin
      Queues.Road_Reply_Queue.Try_Receive (Reply, Received);
   end Try_Receive_Road_Reply;

   procedure Try_Receive_River_Reply
     (Reply    : out Messages.River_Reply;
      Received : out Boolean)
   is
   begin
      Queues.River_Reply_Queue.Try_Receive (Reply, Received);
   end Try_Receive_River_Reply;

   --  Bounded retry-send helpers checking Coordinator.Stop_Requested every
   --  POLL under Jorvik (ADR-0014).

   procedure Send_Road
     (Msg     : Messages.Road_Msg;
      Stopped : in out Boolean)
   is
      Sent : Boolean;
   begin
      while not Stopped loop
         Queues.Road_Inbox.Try_Send (Msg, Sent);
         exit when Sent;
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;
         delay 0.002;
      end loop;
   end Send_Road;

   procedure Send_River
     (Msg     : Messages.River_Msg;
      Stopped : in out Boolean)
   is
      Sent : Boolean;
   begin
      while not Stopped loop
         Queues.River_Inbox.Try_Send (Msg, Sent);
         exit when Sent;
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;
         delay 0.002;
      end loop;
   end Send_River;

   procedure Send_Span
     (Msg     : Messages.Span_Msg;
      Stopped : in out Boolean)
   is
      Sent : Boolean;
   begin
      while not Stopped loop
         Queues.Span_Inbox.Try_Send (Msg, Sent);
         exit when Sent;
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;
         delay 0.002;
      end loop;
   end Send_Span;

   procedure Send_Road_HW
     (Msg     : Messages.Road_HW_Msg;
      Stopped : in out Boolean)
   is
      Sent : Boolean;
   begin
      while not Stopped loop
         Queues.Road_HW_Inbox.Try_Send (Msg, Sent);
         exit when Sent;
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;
         delay 0.002;
      end loop;
   end Send_Road_HW;

   procedure Send_River_HW
     (Msg     : Messages.River_HW_Msg;
      Stopped : in out Boolean)
   is
      Sent : Boolean;
   begin
      while not Stopped loop
         Queues.River_HW_Inbox.Try_Send (Msg, Sent);
         exit when Sent;
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;
         delay 0.002;
      end loop;
   end Send_River_HW;

   procedure Send_Span_HW
     (Msg     : Messages.Span_HW_Msg;
      Stopped : in out Boolean)
   is
      Sent : Boolean;
   begin
      while not Stopped loop
         Queues.Span_HW_Inbox.Try_Send (Msg, Sent);
         exit when Sent;
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;
         delay 0.002;
      end loop;
   end Send_Span_HW;

   procedure Send_Road_Reply
     (Rep     : Messages.Road_Reply;
      Stopped : in out Boolean)
   is
      Sent : Boolean;
   begin
      while not Stopped loop
         Queues.Road_Reply_Queue.Try_Send (Rep, Sent);
         exit when Sent;
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;
         delay 0.002;
      end loop;
   end Send_Road_Reply;

   procedure Send_River_Reply
     (Rep     : Messages.River_Reply;
      Stopped : in out Boolean)
   is
      Sent : Boolean;
   begin
      while not Stopped loop
         Queues.River_Reply_Queue.Try_Send (Rep, Sent);
         exit when Sent;
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;
         delay 0.002;
      end loop;
   end Send_River_Reply;

   --  Controller action dispatchers: log every outgoing message BEFORE send
   --  and every StartTimer BEFORE setting its deadline (SPEC.md D8, D15,
   --  TEST.md section 3.4).

   procedure Execute_Road_Actions
     (Actions        : Road_Controller.Action_List;
      Times          : Timing.Timing_Config;
      Timer_Active   : in out Boolean;
      Timer_Deadline : in out Ada.Real_Time.Time;
      Stopped        : in out Boolean)
   is
      Act    : Road_Controller.Action;
      Dur_Ms : Positive;
      Now    : Ada.Real_Time.Time;
   begin
      for I in 1 .. Actions.Count loop
         exit when Stopped;
         Act := Actions.Items (I);
         case Act.Kind is
            when Road_Controller.Send_Light_Red =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out, Messages.Road, Messages.Msg_Light_Red);
               Send_Road_HW (Messages.Light_Red, Stopped);
            when Road_Controller.Send_Light_Green =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out, Messages.Road, Messages.Msg_Light_Green);
               Send_Road_HW (Messages.Light_Green, Stopped);
            when Road_Controller.Send_Barriers_Down =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out,
                  Messages.Road,
                  Messages.Msg_Barriers_Down_Cmd);
               Send_Road_HW (Messages.Barriers_Down_Cmd, Stopped);
            when Road_Controller.Send_Barriers_Up =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out,
                  Messages.Road,
                  Messages.Msg_Barriers_Up_Cmd);
               Send_Road_HW (Messages.Barriers_Up_Cmd, Stopped);
            when Road_Controller.Send_Alarm =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out, Messages.Road, Messages.Msg_Alarm);
               Send_Road_HW (Messages.Alarm_Cmd, Stopped);
            when Road_Controller.Send_Release =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out, Messages.Road, Messages.Msg_Release_Road);
               Send_Span (Messages.Release_Road, Stopped);
            when Road_Controller.Start_Timer =>
               case Act.Timer is
                  when Road_Controller.Barrier_Timer =>
                     Dur_Ms := Times.Barrier_Time_Ms;
                  when Road_Controller.Min_Open_Timer =>
                     Dur_Ms := Times.Road_Min_Open_Ms;
               end case;
               Run_Context.Event_Log.Append
                 (Dir      => Messages.Dir_Out,
                  Source   => Messages.Road,
                  Kind     => Messages.Msg_Start_Timer,
                  Timer_Ms => Dur_Ms);
               Now := Ada.Real_Time.Clock;
               Timer_Active := True;
               Timer_Deadline := Timing.Add_Ms (Now, Dur_Ms);
            when Road_Controller.Stop_Timer =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out, Messages.Road, Messages.Msg_Stop_Timer);
               Timer_Active := False;
         end case;
      end loop;
   end Execute_Road_Actions;

   procedure Execute_River_Actions
     (Actions        : River_Controller.Action_List;
      Times          : Timing.Timing_Config;
      Timer_Active   : in out Boolean;
      Timer_Deadline : in out Ada.Real_Time.Time;
      Stopped        : in out Boolean)
   is
      Act    : River_Controller.Action;
      Dur_Ms : Positive;
      Now    : Ada.Real_Time.Time;
   begin
      for I in 1 .. Actions.Count loop
         exit when Stopped;
         Act := Actions.Items (I);
         case Act.Kind is
            when River_Controller.Send_Signal_Green =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out,
                  Messages.River,
                  Messages.Msg_Signal_Green_Cmd);
               Send_River_HW (Messages.Signal_Green_Cmd, Stopped);
            when River_Controller.Send_Signal_Red =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out,
                  Messages.River,
                  Messages.Msg_Signal_Red_Cmd);
               Send_River_HW (Messages.Signal_Red_Cmd, Stopped);
            when River_Controller.Send_Request =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out, Messages.River, Messages.Msg_Request);
               Send_Span (Messages.Request, Stopped);
            when River_Controller.Send_Release =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out,
                  Messages.River,
                  Messages.Msg_Release_River);
               Send_Span (Messages.Release_River, Stopped);
            when River_Controller.Start_Timer =>
               case Act.Timer is
                  when River_Controller.Give_Up_Timer =>
                     Dur_Ms := Times.Boat_Give_Up_Ms;
               end case;
               Run_Context.Event_Log.Append
                 (Dir      => Messages.Dir_Out,
                  Source   => Messages.River,
                  Kind     => Messages.Msg_Start_Timer,
                  Timer_Ms => Dur_Ms);
               Now := Ada.Real_Time.Clock;
               Timer_Active := True;
               Timer_Deadline := Timing.Add_Ms (Now, Dur_Ms);
            when River_Controller.Stop_Timer =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out, Messages.River, Messages.Msg_Stop_Timer);
               Timer_Active := False;
         end case;
      end loop;
   end Execute_River_Actions;

   procedure Execute_Span_Actions
     (Actions        : Span_Controller.Action_List;
      Times          : Timing.Timing_Config;
      Timer_Active   : in out Boolean;
      Timer_Deadline : in out Ada.Real_Time.Time;
      Stopped        : in out Boolean)
   is
      Act    : Span_Controller.Action;
      Dur_Ms : Positive;
      Now    : Ada.Real_Time.Time;
   begin
      for I in 1 .. Actions.Count loop
         exit when Stopped;
         Act := Actions.Items (I);
         case Act.Kind is
            when Span_Controller.Send_Revoke =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out, Messages.Span, Messages.Msg_Revoke);
               Send_Road (Messages.Revoke, Stopped);
            when Span_Controller.Send_Granted_Road =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out, Messages.Span, Messages.Msg_Granted_Road);
               Send_Road (Messages.Granted, Stopped);
            when Span_Controller.Send_Granted_River =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out, Messages.Span, Messages.Msg_Granted_River);
               Send_River (Messages.Granted, Stopped);
            when Span_Controller.Send_Motor_Raise =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out, Messages.Span, Messages.Msg_Motor_Raise);
               Send_Span_HW (Messages.Motor_Raise, Stopped);
            when Span_Controller.Send_Motor_Lower =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out, Messages.Span, Messages.Msg_Motor_Lower);
               Send_Span_HW (Messages.Motor_Lower, Stopped);
            when Span_Controller.Send_Alarm =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out, Messages.Span, Messages.Msg_Alarm);
               Send_Span_HW (Messages.Alarm_Cmd, Stopped);
            when Span_Controller.Start_Timer =>
               case Act.Timer is
                  when Span_Controller.Span_Timer =>
                     Dur_Ms := Times.Span_Time_Ms;
               end case;
               Run_Context.Event_Log.Append
                 (Dir      => Messages.Dir_Out,
                  Source   => Messages.Span,
                  Kind     => Messages.Msg_Start_Timer,
                  Timer_Ms => Dur_Ms);
               Now := Ada.Real_Time.Clock;
               Timer_Active := True;
               Timer_Deadline := Timing.Add_Ms (Now, Dur_Ms);
            when Span_Controller.Stop_Timer =>
               Run_Context.Event_Log.Append
                 (Messages.Dir_Out, Messages.Span, Messages.Msg_Stop_Timer);
               Timer_Active := False;
         end case;
      end loop;
   end Execute_Span_Actions;

   --  Hardware action dispatchers (non-blocking movement due times)

   procedure Execute_Road_HW_Actions
     (Actions   : Road_Hardware.Action_List;
      Travel_Ms : Positive;
      Moving    : in out Boolean;
      Move_Due  : in out Ada.Real_Time.Time;
      Stopped   : in out Boolean)
   is
      Now : Ada.Real_Time.Time;
   begin
      for I in 1 .. Actions.Count loop
         exit when Stopped;
         case Actions.Items (I) is
            when Road_Hardware.Send_Span_Occupied =>
               Send_Road (Messages.Span_Occupied, Stopped);
            when Road_Hardware.Send_Span_Clear =>
               Send_Road (Messages.Span_Clear, Stopped);
            when Road_Hardware.Send_Barriers_Down =>
               Send_Road (Messages.Barriers_Down, Stopped);
            when Road_Hardware.Send_Barriers_Up =>
               Send_Road (Messages.Barriers_Up, Stopped);
            when Road_Hardware.Reply_Green =>
               Send_Road_Reply (Messages.Green, Stopped);
            when Road_Hardware.Reply_Red =>
               Send_Road_Reply (Messages.Red, Stopped);
            when Road_Hardware.Reply_Entered =>
               Send_Road_Reply (Messages.Entered, Stopped);
            when Road_Hardware.Reply_Stopped =>
               Send_Road_Reply (Messages.Stopped, Stopped);
            when Road_Hardware.Start_Movement =>
               Now := Ada.Real_Time.Clock;
               Moving := True;
               Move_Due := Timing.Add_Ms (Now, Travel_Ms);
         end case;
      end loop;
   end Execute_Road_HW_Actions;

   procedure Execute_River_HW_Actions
     (Actions : River_Hardware.Action_List;
      Stopped : in out Boolean)
   is
   begin
      for I in 1 .. Actions.Count loop
         exit when Stopped;
         case Actions.Items (I) is
            when River_Hardware.Send_Approach_Occupied =>
               Send_River (Messages.Approach_Occupied, Stopped);
            when River_Hardware.Send_Approach_Clear =>
               Send_River (Messages.Approach_Clear, Stopped);
            when River_Hardware.Send_Channel_Occupied =>
               Send_River (Messages.Channel_Occupied, Stopped);
            when River_Hardware.Send_Channel_Clear =>
               Send_River (Messages.Channel_Clear, Stopped);
            when River_Hardware.Send_Signal_Red =>
               Send_River (Messages.Signal_Red, Stopped);
            when River_Hardware.Reply_Green =>
               Send_River_Reply (Messages.Green, Stopped);
            when River_Hardware.Reply_Red =>
               Send_River_Reply (Messages.Red, Stopped);
            when River_Hardware.Reply_Passed =>
               Send_River_Reply (Messages.Passed, Stopped);
            when River_Hardware.Reply_Stopped =>
               Send_River_Reply (Messages.Stopped, Stopped);
         end case;
      end loop;
   end Execute_River_HW_Actions;

   procedure Execute_Span_HW_Actions
     (Actions   : Span_Hardware.Action_List;
      Travel_Ms : Positive;
      Moving    : in out Boolean;
      Move_Due  : in out Ada.Real_Time.Time;
      Stopped   : in out Boolean)
   is
      Now : Ada.Real_Time.Time;
   begin
      for I in 1 .. Actions.Count loop
         exit when Stopped;
         case Actions.Items (I) is
            when Span_Hardware.Send_Raised =>
               Send_Span (Messages.Raised, Stopped);
            when Span_Hardware.Send_Down =>
               Send_Span (Messages.Down, Stopped);
            when Span_Hardware.Start_Movement =>
               Now := Ada.Real_Time.Clock;
               Moving := True;
               Move_Due := Timing.Add_Ms (Now, Travel_Ms);
         end case;
      end loop;
   end Execute_Span_HW_Actions;

   --  Six library-level Jorvik worker tasks isolated solely in Bridge's body.
   --  Under Partition_Elaboration_Policy (Sequential), all six activate before
   --  Bridge_Main and immediately block on Run_Context.Coordinator.Wait_Start.

   task Road_Ctrl_Task  with Priority => Run_Context.Worker_Priority;
   task River_Ctrl_Task with Priority => Run_Context.Worker_Priority;
   task Span_Ctrl_Task  with Priority => Run_Context.Worker_Priority;
   task Road_HW_Task    with Priority => Run_Context.Worker_Priority;
   task River_HW_Task   with Priority => Run_Context.Worker_Priority;
   task Span_HW_Task    with Priority => Run_Context.Worker_Priority;

   procedure Run_Road_Loop (Cfg : Run_Context.Run_Config) is
      Next           : Ada.Real_Time.Time := Cfg.Start_Time;
      Now            : Ada.Real_Time.Time;
      State          : Road_Controller.State := Road_Controller.Initial_State;
      Shadow         : Road_Controller.Log_Shadow :=
        Road_Controller.Initial_Shadow
        with Ghost;
      Msg            : Messages.Road_Msg;
      Input_Ev       : Road_Controller.Input;
      Received       : Boolean;
      Work_Done      : Boolean;
      Timer_Active   : Boolean := False;
      Timer_Deadline : Ada.Real_Time.Time := Ada.Real_Time.Time_First;
      Stopped        : Boolean;

      procedure Apply_Road_Event (Ev : Road_Controller.Input) with
        Pre  => Road_Controller.Inv_Timers (State)
                and then Road_Controller.Inv_P9_Structure (State, Shadow)
                and then Road_Controller.Inv_P12 (State, Shadow)
                and then Road_Controller.Inv_P14 (Shadow)
                and then Road_Controller.Shadow_Consistent (State, Shadow),
        Post => Road_Controller.Inv_Timers (State)
                and then Road_Controller.Inv_P9_Structure (State, Shadow)
                and then Road_Controller.Inv_P12 (State, Shadow)
                and then Road_Controller.Inv_P14 (Shadow)
                and then Road_Controller.Shadow_Consistent (State, Shadow)
      is
         Dec : constant Road_Controller.Decision :=
           Road_Controller.Step (State, Ev);
      begin
         Road_Controller.Prove_Step_Invariants (State, Shadow, Ev);
         Shadow := Road_Controller.Update_Shadow (Shadow, Ev, Dec.Actions);
         State := Dec.Next;
         Execute_Road_Actions
           (Dec.Actions, Cfg.Times, Timer_Active, Timer_Deadline, Stopped);
      end Apply_Road_Event;
   begin
      loop
         pragma Loop_Invariant (Road_Controller.Inv_Timers (State));
         pragma Loop_Invariant
           (Road_Controller.Inv_P9_Structure (State, Shadow));
         pragma Loop_Invariant (Road_Controller.Inv_P12 (State, Shadow));
         pragma Loop_Invariant (Road_Controller.Inv_P14 (Shadow));
         pragma Loop_Invariant
           (Road_Controller.Shadow_Consistent (State, Shadow));

         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;

         Work_Done := False;

         Queues.Road_Inbox.Try_Receive (Msg, Received);
         if Received then
            Work_Done := True;
            case Msg is
               when Messages.Span_Occupied =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In,
                     Messages.Road,
                     Messages.Msg_Span_Occupied);
                  Input_Ev := Road_Controller.Span_Occupied;
               when Messages.Span_Clear =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In, Messages.Road, Messages.Msg_Span_Clear);
                  Input_Ev := Road_Controller.Span_Clear;
               when Messages.Barriers_Down =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In,
                     Messages.Road,
                     Messages.Msg_Barriers_Down);
                  Input_Ev := Road_Controller.Barriers_Down;
               when Messages.Barriers_Up =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In, Messages.Road, Messages.Msg_Barriers_Up);
                  Input_Ev := Road_Controller.Barriers_Up;
               when Messages.Revoke =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In, Messages.Road, Messages.Msg_Revoke);
                  Input_Ev := Road_Controller.Revoke;
               when Messages.Granted =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In,
                     Messages.Road,
                     Messages.Msg_Granted_Road);
                  Input_Ev := Road_Controller.Granted;
            end case;
            Apply_Road_Event (Input_Ev);
            exit when Stopped;
         end if;

         if Timer_Active then
            Now := Ada.Real_Time.Clock;
            if Now >= Timer_Deadline then
               Work_Done := True;
               Timer_Active := False;
               Run_Context.Event_Log.Append
                 (Messages.Dir_In, Messages.Road, Messages.Msg_Timeout);
               Apply_Road_Event (Road_Controller.Timeout);
               exit when Stopped;
            end if;
         end if;

         if not Work_Done then
            Now := Ada.Real_Time.Clock;
            if Next < Now then
               Next := Now;
            end if;
            if Next <= Ada.Real_Time.Time_Last - Timing.Poll_Span then
               Next := Next + Timing.Poll_Span;
               delay until Next;
            else
               delay 0.002;
            end if;
         end if;
      end loop;
   end Run_Road_Loop;

   procedure Run_River_Loop (Cfg : Run_Context.Run_Config) is
      Next           : Ada.Real_Time.Time := Cfg.Start_Time;
      Now            : Ada.Real_Time.Time;
      State          : River_Controller.State :=
        River_Controller.Initial_State;
      Shadow         : River_Controller.Log_Shadow :=
        River_Controller.Initial_Shadow
        with Ghost;
      Msg            : Messages.River_Msg;
      Input_Ev       : River_Controller.Input;
      Received       : Boolean;
      Work_Done      : Boolean;
      Timer_Active   : Boolean := False;
      Timer_Deadline : Ada.Real_Time.Time := Ada.Real_Time.Time_First;
      Stopped        : Boolean;

      procedure Apply_River_Event (Ev : River_Controller.Input) with
        Pre  => River_Controller.Inv_Timers (State)
                and then River_Controller.Inv_P13 (Shadow)
                and then River_Controller.Shadow_Consistent (State, Shadow),
        Post => River_Controller.Inv_Timers (State)
                and then River_Controller.Inv_P13 (Shadow)
                and then River_Controller.Shadow_Consistent (State, Shadow)
      is
         Dec : constant River_Controller.Decision :=
           River_Controller.Step (State, Ev);
      begin
         River_Controller.Prove_Step_Invariants (State, Shadow, Ev);
         Shadow := River_Controller.Update_Shadow (Shadow, Ev, Dec.Actions);
         State := Dec.Next;
         Execute_River_Actions
           (Dec.Actions, Cfg.Times, Timer_Active, Timer_Deadline, Stopped);
      end Apply_River_Event;
   begin
      loop
         pragma Loop_Invariant (River_Controller.Inv_Timers (State));
         pragma Loop_Invariant (River_Controller.Inv_P13 (Shadow));
         pragma Loop_Invariant
           (River_Controller.Shadow_Consistent (State, Shadow));

         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;

         Work_Done := False;

         Queues.River_Inbox.Try_Receive (Msg, Received);
         if Received then
            Work_Done := True;
            case Msg is
               when Messages.Approach_Occupied =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In,
                     Messages.River,
                     Messages.Msg_Approach_Occupied);
                  Input_Ev := River_Controller.Approach_Occupied;
               when Messages.Approach_Clear =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In,
                     Messages.River,
                     Messages.Msg_Approach_Clear);
                  Input_Ev := River_Controller.Approach_Clear;
               when Messages.Channel_Occupied =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In,
                     Messages.River,
                     Messages.Msg_Channel_Occupied);
                  Input_Ev := River_Controller.Channel_Occupied;
               when Messages.Channel_Clear =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In,
                     Messages.River,
                     Messages.Msg_Channel_Clear);
                  Input_Ev := River_Controller.Channel_Clear;
               when Messages.Signal_Red =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In, Messages.River, Messages.Msg_Signal_Red);
                  Input_Ev := River_Controller.Signal_Red;
               when Messages.Granted =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In,
                     Messages.River,
                     Messages.Msg_Granted_River);
                  Input_Ev := River_Controller.Granted;
            end case;
            Apply_River_Event (Input_Ev);
            exit when Stopped;
         end if;

         if Timer_Active then
            Now := Ada.Real_Time.Clock;
            if Now >= Timer_Deadline then
               Work_Done := True;
               Timer_Active := False;
               Run_Context.Event_Log.Append
                 (Messages.Dir_In, Messages.River, Messages.Msg_Timeout);
               Apply_River_Event (River_Controller.Timeout);
               exit when Stopped;
            end if;
         end if;

         if not Work_Done then
            Now := Ada.Real_Time.Clock;
            if Next < Now then
               Next := Now;
            end if;
            if Next <= Ada.Real_Time.Time_Last - Timing.Poll_Span then
               Next := Next + Timing.Poll_Span;
               delay until Next;
            else
               delay 0.002;
            end if;
         end if;
      end loop;
   end Run_River_Loop;

   procedure Run_Span_Loop (Cfg : Run_Context.Run_Config) is
      Next           : Ada.Real_Time.Time := Cfg.Start_Time;
      Now            : Ada.Real_Time.Time;
      State          : Span_Controller.State := Span_Controller.Initial_State;
      Shadow         : Span_Controller.Log_Shadow :=
        Span_Controller.Initial_Shadow
        with Ghost;
      Msg            : Messages.Span_Msg;
      Input_Ev       : Span_Controller.Input;
      Received       : Boolean;
      Work_Done      : Boolean;
      Timer_Active   : Boolean := False;
      Timer_Deadline : Ada.Real_Time.Time := Ada.Real_Time.Time_First;
      Stopped        : Boolean;

      procedure Apply_Span_Event (Ev : Span_Controller.Input) with
        Pre  => Span_Controller.Inv_Timers (State)
                and then Span_Controller.Inv_P12 (State, Shadow)
                and then Span_Controller.Shadow_Consistent (State, Shadow),
        Post => Span_Controller.Inv_Timers (State)
                and then Span_Controller.Inv_P12 (State, Shadow)
                and then Span_Controller.Shadow_Consistent (State, Shadow)
      is
         Dec : constant Span_Controller.Decision :=
           Span_Controller.Step (State, Ev);
      begin
         Span_Controller.Prove_Step_Invariants (State, Shadow, Ev);
         Shadow := Span_Controller.Update_Shadow (Shadow, Ev, Dec.Actions);
         State := Dec.Next;
         Execute_Span_Actions
           (Dec.Actions, Cfg.Times, Timer_Active, Timer_Deadline, Stopped);
      end Apply_Span_Event;
   begin
      loop
         pragma Loop_Invariant (Span_Controller.Inv_Timers (State));
         pragma Loop_Invariant (Span_Controller.Inv_P12 (State, Shadow));
         pragma Loop_Invariant
           (Span_Controller.Shadow_Consistent (State, Shadow));

         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;

         Work_Done := False;

         Queues.Span_Inbox.Try_Receive (Msg, Received);
         if Received then
            Work_Done := True;
            case Msg is
               when Messages.Request =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In, Messages.Span, Messages.Msg_Request);
                  Input_Ev := Span_Controller.Request;
               when Messages.Release_Road =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In,
                     Messages.Span,
                     Messages.Msg_Release_Road);
                  Input_Ev := Span_Controller.Release_Road;
               when Messages.Release_River =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In,
                     Messages.Span,
                     Messages.Msg_Release_River);
                  Input_Ev := Span_Controller.Release_River;
               when Messages.Raised =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In, Messages.Span, Messages.Msg_Raised);
                  Input_Ev := Span_Controller.Raised;
               when Messages.Down =>
                  Run_Context.Event_Log.Append
                    (Messages.Dir_In, Messages.Span, Messages.Msg_Down);
                  Input_Ev := Span_Controller.Down;
            end case;
            Apply_Span_Event (Input_Ev);
            exit when Stopped;
         end if;

         if Timer_Active then
            Now := Ada.Real_Time.Clock;
            if Now >= Timer_Deadline then
               Work_Done := True;
               Timer_Active := False;
               Run_Context.Event_Log.Append
                 (Messages.Dir_In, Messages.Span, Messages.Msg_Timeout);
               Apply_Span_Event (Span_Controller.Timeout);
               exit when Stopped;
            end if;
         end if;

         if not Work_Done then
            Now := Ada.Real_Time.Clock;
            if Next < Now then
               Next := Now;
            end if;
            if Next <= Ada.Real_Time.Time_Last - Timing.Poll_Span then
               Next := Next + Timing.Poll_Span;
               delay until Next;
            else
               delay 0.002;
            end if;
         end if;
      end loop;
   end Run_Span_Loop;

   task body Road_Ctrl_Task is
      Cfg : Run_Context.Run_Config;
   begin
      Run_Context.Coordinator.Wait_Start (Cfg);
      Run_Road_Loop (Cfg);
      Run_Context.Coordinator.Acknowledge_Stop (Run_Context.Road_Ctrl);
      loop
         delay 3600.0;
      end loop;
   end Road_Ctrl_Task;

   task body River_Ctrl_Task is
      Cfg : Run_Context.Run_Config;
   begin
      Run_Context.Coordinator.Wait_Start (Cfg);
      Run_River_Loop (Cfg);
      Run_Context.Coordinator.Acknowledge_Stop (Run_Context.River_Ctrl);
      loop
         delay 3600.0;
      end loop;
   end River_Ctrl_Task;

   task body Span_Ctrl_Task is
      Cfg : Run_Context.Run_Config;
   begin
      Run_Context.Coordinator.Wait_Start (Cfg);
      Run_Span_Loop (Cfg);
      Run_Context.Coordinator.Acknowledge_Stop (Run_Context.Span_Ctrl);
      loop
         delay 3600.0;
      end loop;
   end Span_Ctrl_Task;

   task body Road_HW_Task is
      Cfg       : Run_Context.Run_Config;
      Next      : Ada.Real_Time.Time;
      Now       : Ada.Real_Time.Time;
      HW_State  : Road_Hardware.State;
      Dec       : Road_Hardware.Decision;
      Msg       : Messages.Road_HW_Msg;
      Input_Ev  : Road_Hardware.Input;
      Received  : Boolean;
      Work_Done : Boolean;
      Moving    : Boolean := False;
      Move_Due  : Ada.Real_Time.Time := Ada.Real_Time.Time_First;
      Stopped   : Boolean;
   begin
      Run_Context.Coordinator.Wait_Start (Cfg);
      Next := Cfg.Start_Time;
      HW_State :=
        Road_Hardware.Initial_State (Cfg.Hardware.Stuck_Barrier_Movement);

      loop
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;

         Work_Done := False;

         Queues.Road_HW_Inbox.Try_Receive (Msg, Received);
         if Received then
            Work_Done := True;
            case Msg is
               when Messages.Enter =>
                  Input_Ev := Road_Hardware.Enter;
               when Messages.Leave =>
                  Input_Ev := Road_Hardware.Leave;
               when Messages.Light_Red =>
                  Input_Ev := Road_Hardware.Light_Red;
               when Messages.Light_Green =>
                  Input_Ev := Road_Hardware.Light_Green;
               when Messages.Barriers_Down_Cmd =>
                  Input_Ev := Road_Hardware.Barriers_Down_Cmd;
               when Messages.Barriers_Up_Cmd =>
                  Input_Ev := Road_Hardware.Barriers_Up_Cmd;
               when Messages.Alarm_Cmd =>
                  Input_Ev := Road_Hardware.Alarm_Cmd;
            end case;
            Dec := Road_Hardware.Step (HW_State, Input_Ev);
            HW_State := Dec.Next;
            Execute_Road_HW_Actions
              (Dec.Actions,
               Cfg.Hardware.Barrier_Travel_Ms,
               Moving,
               Move_Due,
               Stopped);
            exit when Stopped;
         end if;

         if Moving then
            Now := Ada.Real_Time.Clock;
            if Now >= Move_Due then
               Work_Done := True;
               Moving := False;
               Dec :=
                 Road_Hardware.Step (HW_State, Road_Hardware.Movement_Done);
               HW_State := Dec.Next;
               Execute_Road_HW_Actions
                 (Dec.Actions,
                  Cfg.Hardware.Barrier_Travel_Ms,
                  Moving,
                  Move_Due,
                  Stopped);
               exit when Stopped;
            end if;
         end if;

         if not Work_Done then
            Now := Ada.Real_Time.Clock;
            if Next < Now then
               Next := Now;
            end if;
            if Next <= Ada.Real_Time.Time_Last - Timing.Poll_Span then
               Next := Next + Timing.Poll_Span;
               delay until Next;
            else
               delay 0.002;
            end if;
         end if;
      end loop;

      Run_Context.Coordinator.Acknowledge_Stop (Run_Context.Road_HW);
      loop
         delay 3600.0;
      end loop;
   end Road_HW_Task;

   task body River_HW_Task is
      Cfg       : Run_Context.Run_Config;
      Next      : Ada.Real_Time.Time;
      Now       : Ada.Real_Time.Time;
      HW_State  : River_Hardware.State := River_Hardware.Initial_State;
      Dec       : River_Hardware.Decision;
      Msg       : Messages.River_HW_Msg;
      Input_Ev  : River_Hardware.Input;
      Received  : Boolean;
      Stopped   : Boolean;
   begin
      Run_Context.Coordinator.Wait_Start (Cfg);
      Next := Cfg.Start_Time;

      loop
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;

         Queues.River_HW_Inbox.Try_Receive (Msg, Received);
         if Received then
            case Msg is
               when Messages.Arrive =>
                  Input_Ev := River_Hardware.Arrive;
               when Messages.Pass =>
                  Input_Ev := River_Hardware.Pass;
               when Messages.Turn_Back =>
                  Input_Ev := River_Hardware.Turn_Back;
               when Messages.Leave =>
                  Input_Ev := River_Hardware.Leave;
               when Messages.Signal_Green_Cmd =>
                  Input_Ev := River_Hardware.Signal_Green_Cmd;
               when Messages.Signal_Red_Cmd =>
                  Input_Ev := River_Hardware.Signal_Red_Cmd;
            end case;
            Dec := River_Hardware.Step (HW_State, Input_Ev);
            HW_State := Dec.Next;
            Execute_River_HW_Actions (Dec.Actions, Stopped);
            exit when Stopped;
         else
            Now := Ada.Real_Time.Clock;
            if Next < Now then
               Next := Now;
            end if;
            if Next <= Ada.Real_Time.Time_Last - Timing.Poll_Span then
               Next := Next + Timing.Poll_Span;
               delay until Next;
            else
               delay 0.002;
            end if;
         end if;
      end loop;

      Run_Context.Coordinator.Acknowledge_Stop (Run_Context.River_HW);
      loop
         delay 3600.0;
      end loop;
   end River_HW_Task;

   task body Span_HW_Task is
      Cfg       : Run_Context.Run_Config;
      Next      : Ada.Real_Time.Time;
      Now       : Ada.Real_Time.Time;
      HW_State  : Span_Hardware.State;
      Dec       : Span_Hardware.Decision;
      Msg       : Messages.Span_HW_Msg;
      Input_Ev  : Span_Hardware.Input;
      Received  : Boolean;
      Work_Done : Boolean;
      Moving    : Boolean := False;
      Move_Due  : Ada.Real_Time.Time := Ada.Real_Time.Time_First;
      Stopped   : Boolean;
   begin
      Run_Context.Coordinator.Wait_Start (Cfg);
      Next := Cfg.Start_Time;
      HW_State :=
        Span_Hardware.Initial_State (Cfg.Hardware.Stuck_Span_Movement);

      loop
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;

         Work_Done := False;

         Queues.Span_HW_Inbox.Try_Receive (Msg, Received);
         if Received then
            Work_Done := True;
            case Msg is
               when Messages.Motor_Raise =>
                  Input_Ev := Span_Hardware.Motor_Raise;
               when Messages.Motor_Lower =>
                  Input_Ev := Span_Hardware.Motor_Lower;
               when Messages.Alarm_Cmd =>
                  Input_Ev := Span_Hardware.Alarm_Cmd;
            end case;
            Dec := Span_Hardware.Step (HW_State, Input_Ev);
            HW_State := Dec.Next;
            Execute_Span_HW_Actions
              (Dec.Actions,
               Cfg.Hardware.Span_Travel_Ms,
               Moving,
               Move_Due,
               Stopped);
            exit when Stopped;
         end if;

         if Moving then
            Now := Ada.Real_Time.Clock;
            if Now >= Move_Due then
               Work_Done := True;
               Moving := False;
               Dec :=
                 Span_Hardware.Step (HW_State, Span_Hardware.Movement_Done);
               HW_State := Dec.Next;
               Execute_Span_HW_Actions
                 (Dec.Actions,
                  Cfg.Hardware.Span_Travel_Ms,
                  Moving,
                  Move_Due,
                  Stopped);
               exit when Stopped;
            end if;
         end if;

         if not Work_Done then
            Now := Ada.Real_Time.Clock;
            if Next < Now then
               Next := Now;
            end if;
            if Next <= Ada.Real_Time.Time_Last - Timing.Poll_Span then
               Next := Next + Timing.Poll_Span;
               delay until Next;
            else
               delay 0.002;
            end if;
         end if;
      end loop;

      Run_Context.Coordinator.Acknowledge_Stop (Run_Context.Span_HW);
      loop
         delay 3600.0;
      end loop;
   end Span_HW_Task;

end Bridge;
