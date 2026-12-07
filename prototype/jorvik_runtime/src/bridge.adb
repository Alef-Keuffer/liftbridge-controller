pragma Ada_2022;
with Messages;
with Queues;

package body Bridge with SPARK_Mode is

   use type Ada.Real_Time.Time;
   use type Messages.Road_Msg;
   use type Messages.River_Msg;
   use type Messages.Span_Msg;
   use type Messages.Road_HW_Msg;
   use type Messages.River_HW_Msg;
   use type Messages.Span_HW_Msg;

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

   task body Road_Ctrl_Task is
      Cfg      : Run_Context.Run_Config;
      Next     : Ada.Real_Time.Time;
      Msg      : Messages.Road_Msg;
      Received : Boolean;
      Stopped  : Boolean;
   begin
      Run_Context.Coordinator.Wait_Start (Cfg);
      Next := Cfg.Start_Time;

      loop
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;

         Queues.Road_Inbox.Try_Receive (Msg, Received);
         if Received then
            if Msg = Messages.Span_Occupied then
               Run_Context.Event_Log.Append
                 (Dir    => Messages.Dir_In,
                  Source => Messages.Road,
                  Kind   => Messages.Msg_Span_Occupied);
            elsif Msg = Messages.Revoke then
               Run_Context.Event_Log.Append
                 (Dir    => Messages.Dir_In,
                  Source => Messages.Road,
                  Kind   => Messages.Msg_Revoke);
            end if;
         end if;

         if Next <= Ada.Real_Time.Time_Last - Timing.Poll_Span then
            Next := Next + Timing.Poll_Span;
            delay until Next;
         else
            delay 0.002;
         end if;
      end loop;

      Run_Context.Coordinator.Acknowledge_Stop (Run_Context.Road_Ctrl);
      loop
         delay 3600.0;
      end loop;
   end Road_Ctrl_Task;

   task body River_Ctrl_Task is
      Cfg      : Run_Context.Run_Config;
      Next     : Ada.Real_Time.Time;
      Msg      : Messages.River_Msg;
      Received : Boolean;
      Sent     : Boolean;
      Stopped  : Boolean;
   begin
      Run_Context.Coordinator.Wait_Start (Cfg);
      Next := Cfg.Start_Time;

      loop
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;

         Queues.River_Inbox.Try_Receive (Msg, Received);
         if Received and then Msg = Messages.Approach_Occupied then
            Run_Context.Event_Log.Append
              (Dir    => Messages.Dir_Out,
               Source => Messages.River,
               Kind   => Messages.Msg_Request);
            loop
               Queues.Span_Inbox.Try_Send (Messages.Request, Sent);
               exit when Sent;
               Stopped := Run_Context.Coordinator.Stop_Requested;
               exit when Stopped;
               delay 0.002;
            end loop;
         end if;

         if Next <= Ada.Real_Time.Time_Last - Timing.Poll_Span then
            Next := Next + Timing.Poll_Span;
            delay until Next;
         else
            delay 0.002;
         end if;
      end loop;

      Run_Context.Coordinator.Acknowledge_Stop (Run_Context.River_Ctrl);
      loop
         delay 3600.0;
      end loop;
   end River_Ctrl_Task;

   task body Span_Ctrl_Task is
      Cfg      : Run_Context.Run_Config;
      Next     : Ada.Real_Time.Time;
      Msg      : Messages.Span_Msg;
      Received : Boolean;
      Sent     : Boolean;
      Stopped  : Boolean;
   begin
      Run_Context.Coordinator.Wait_Start (Cfg);
      Next := Cfg.Start_Time;

      loop
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;

         Queues.Span_Inbox.Try_Receive (Msg, Received);
         if Received and then Msg = Messages.Request then
            Run_Context.Event_Log.Append
              (Dir    => Messages.Dir_In,
               Source => Messages.Span,
               Kind   => Messages.Msg_Request);
            Run_Context.Event_Log.Append
              (Dir    => Messages.Dir_Out,
               Source => Messages.Span,
               Kind   => Messages.Msg_Revoke);
            loop
               Queues.Road_Inbox.Try_Send (Messages.Revoke, Sent);
               exit when Sent;
               Stopped := Run_Context.Coordinator.Stop_Requested;
               exit when Stopped;
               delay 0.002;
            end loop;
            loop
               Queues.Span_HW_Inbox.Try_Send (Messages.Motor_Raise, Sent);
               exit when Sent;
               Stopped := Run_Context.Coordinator.Stop_Requested;
               exit when Stopped;
               delay 0.002;
            end loop;
         end if;

         if Next <= Ada.Real_Time.Time_Last - Timing.Poll_Span then
            Next := Next + Timing.Poll_Span;
            delay until Next;
         else
            delay 0.002;
         end if;
      end loop;

      Run_Context.Coordinator.Acknowledge_Stop (Run_Context.Span_Ctrl);
      loop
         delay 3600.0;
      end loop;
   end Span_Ctrl_Task;

   task body Road_HW_Task is
      Cfg      : Run_Context.Run_Config;
      Next     : Ada.Real_Time.Time;
      Msg      : Messages.Road_HW_Msg;
      Received : Boolean;
      Sent     : Boolean;
      Stopped  : Boolean;
   begin
      Run_Context.Coordinator.Wait_Start (Cfg);
      Next := Cfg.Start_Time;

      loop
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;

         Queues.Road_HW_Inbox.Try_Receive (Msg, Received);
         if Received and then Msg = Messages.Enter then
            loop
               Queues.Road_Inbox.Try_Send (Messages.Span_Occupied, Sent);
               exit when Sent;
               Stopped := Run_Context.Coordinator.Stop_Requested;
               exit when Stopped;
               delay 0.002;
            end loop;
            loop
               Queues.Road_Reply_Queue.Try_Send (Messages.Entered, Sent);
               exit when Sent;
               Stopped := Run_Context.Coordinator.Stop_Requested;
               exit when Stopped;
               delay 0.002;
            end loop;
         end if;

         if Next <= Ada.Real_Time.Time_Last - Timing.Poll_Span then
            Next := Next + Timing.Poll_Span;
            delay until Next;
         else
            delay 0.002;
         end if;
      end loop;

      Run_Context.Coordinator.Acknowledge_Stop (Run_Context.Road_HW);
      loop
         delay 3600.0;
      end loop;
   end Road_HW_Task;

   task body River_HW_Task is
      Cfg      : Run_Context.Run_Config;
      Next     : Ada.Real_Time.Time;
      Msg      : Messages.River_HW_Msg;
      Received : Boolean;
      Sent     : Boolean;
      Stopped  : Boolean;
   begin
      Run_Context.Coordinator.Wait_Start (Cfg);
      Next := Cfg.Start_Time;

      loop
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;

         Queues.River_HW_Inbox.Try_Receive (Msg, Received);
         if Received and then Msg = Messages.Arrive then
            loop
               Queues.River_Inbox.Try_Send (Messages.Approach_Occupied, Sent);
               exit when Sent;
               Stopped := Run_Context.Coordinator.Stop_Requested;
               exit when Stopped;
               delay 0.002;
            end loop;
            loop
               Queues.River_Reply_Queue.Try_Send (Messages.Green, Sent);
               exit when Sent;
               Stopped := Run_Context.Coordinator.Stop_Requested;
               exit when Stopped;
               delay 0.002;
            end loop;
         end if;

         if Next <= Ada.Real_Time.Time_Last - Timing.Poll_Span then
            Next := Next + Timing.Poll_Span;
            delay until Next;
         else
            delay 0.002;
         end if;
      end loop;

      Run_Context.Coordinator.Acknowledge_Stop (Run_Context.River_HW);
      loop
         delay 3600.0;
      end loop;
   end River_HW_Task;

   task body Span_HW_Task is
      Cfg      : Run_Context.Run_Config;
      Next     : Ada.Real_Time.Time;
      Msg      : Messages.Span_HW_Msg;
      Received : Boolean;
      Sent     : Boolean;
      Stopped  : Boolean;
   begin
      Run_Context.Coordinator.Wait_Start (Cfg);
      Next := Cfg.Start_Time;

      loop
         Stopped := Run_Context.Coordinator.Stop_Requested;
         exit when Stopped;

         Queues.Span_HW_Inbox.Try_Receive (Msg, Received);
         if Received and then Msg = Messages.Motor_Raise then
            loop
               Queues.Span_Inbox.Try_Send (Messages.Raised, Sent);
               exit when Sent;
               Stopped := Run_Context.Coordinator.Stop_Requested;
               exit when Stopped;
               delay 0.002;
            end loop;
         end if;

         if Next <= Ada.Real_Time.Time_Last - Timing.Poll_Span then
            Next := Next + Timing.Poll_Span;
            delay until Next;
         else
            delay 0.002;
         end if;
      end loop;

      Run_Context.Coordinator.Acknowledge_Stop (Run_Context.Span_HW);
      loop
         delay 3600.0;
      end loop;
   end Span_HW_Task;

end Bridge;
