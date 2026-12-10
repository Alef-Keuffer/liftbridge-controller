pragma Ada_2022;
with Ada.Real_Time;
with Messages;
with Queues;
with Run_Context;
with Timing;

--  System startup, stop-acknowledgement, and environment endpoints
--  (SPEC.md section 3.4). All six library-level Jorvik worker tasks live
--  solely in Bridge's body so AUnit tests never elaborate non-terminating
--  tasks (they never `with Bridge`).
--  Implements: C1, C2, D1, D4, D9
package Bridge with SPARK_Mode is

   procedure Start
     (Times    : Timing.Timing_Config;
      Hardware : Timing.Hardware_Config)
   with
     Global =>
       (Input  => Ada.Real_Time.Clock_Time,
        In_Out => (Run_Context.Coordinator, Run_Context.Event_Log));

   procedure Stop (Acked : out Run_Context.Ack_Range) with
     Global => (In_Out => Run_Context.Coordinator),
     Post   => Acked = Run_Context.Worker_Count;

   --  Environment endpoints (SPEC.md section 3.4, TEST.md section 3.1).
   --  Non-blocking so the test driver always drains hardware replies before
   --  retrying a full queue.
   procedure Try_Send_Car_Enter (Sent : out Boolean) with
     Global => (In_Out => Queues.Road_HW_Inbox);

   procedure Try_Send_Car_Leave (Sent : out Boolean) with
     Global => (In_Out => Queues.Road_HW_Inbox);

   procedure Try_Send_Boat_Arrive (Sent : out Boolean) with
     Global => (In_Out => Queues.River_HW_Inbox);

   procedure Try_Send_Boat_Pass (Sent : out Boolean) with
     Global => (In_Out => Queues.River_HW_Inbox);

   procedure Try_Send_Boat_Turn_Back (Sent : out Boolean) with
     Global => (In_Out => Queues.River_HW_Inbox);

   procedure Try_Send_Boat_Leave (Sent : out Boolean) with
     Global => (In_Out => Queues.River_HW_Inbox);

   procedure Try_Receive_Road_Reply
     (Reply    : out Messages.Road_Reply;
      Received : out Boolean)
   with
     Global => (In_Out => Queues.Road_Reply_Queue);

   procedure Try_Receive_River_Reply
     (Reply    : out Messages.River_Reply;
      Received : out Boolean)
   with
     Global => (In_Out => Queues.River_Reply_Queue);

end Bridge;
