pragma Ada_2022;
with Ada.Real_Time;
with Queues;
with Run_Context;
with Scenario_Reader;
with Timing;

--  Single-task SPARK test-driver environment playing cars and boats against
--  the fake hardware queues (TEST.md section 3.1, SPEC.md section 3.4).
--  Implements: AS1, AS2, AS3, AS4, AS8, AS9, C8, D17, D21, E1
package Environment with SPARK_Mode is

   --  Execute the parsed scenario on Bridge_Main's single task until clean
   --  QUIET_TIME completion (OK = True) or RUN_LIMIT timeout (OK = False).
   procedure Run
     (Data       : Scenario_Reader.Scenario;
      Speed      : Timing.Speed_Factor;
      Start_Time : Ada.Real_Time.Time;
      OK         : out Boolean)
   with
     Global =>
       (Input  => (Ada.Real_Time.Clock_Time, Run_Context.Event_Log),
        In_Out => (Queues.Road_HW_Inbox,
                   Queues.River_HW_Inbox,
                   Queues.Road_Reply_Queue,
                   Queues.River_Reply_Queue));

end Environment;
