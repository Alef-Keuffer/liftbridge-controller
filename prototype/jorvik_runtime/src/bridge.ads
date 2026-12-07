pragma Ada_2022;
with Ada.Real_Time;
with Run_Context;
with Timing;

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

   --  Six library-level Jorvik tasks (activated before Bridge_Main under
   --  Partition_Elaboration_Policy (Sequential), immediately parked on
   --  Run_Context.Coordinator.Wait_Start).
   task Road_Ctrl_Task  with Priority => Run_Context.Worker_Priority;
   task River_Ctrl_Task with Priority => Run_Context.Worker_Priority;
   task Span_Ctrl_Task  with Priority => Run_Context.Worker_Priority;
   task Road_HW_Task    with Priority => Run_Context.Worker_Priority;
   task River_HW_Task   with Priority => Run_Context.Worker_Priority;
   task Span_HW_Task    with Priority => Run_Context.Worker_Priority;

end Bridge;
