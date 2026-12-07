pragma Ada_2022;
with Ada.Real_Time;
with System;
with Messages;
with Timing;

package Run_Context with SPARK_Mode is

   --  Priority architecture (Question 2):
   --  All 6 worker tasks + main task run at Worker_Priority.
   --  All 8 bounded queues + Coordinator + Event_Log have Protected_Ceiling.
   --  No protected operation calls another protected object => zero inversions.
   Worker_Priority   : constant System.Priority := System.Default_Priority;
   Protected_Ceiling : constant System.Priority := System.Priority'Last;

   type Worker_Id is
     (Road_Ctrl,
      River_Ctrl,
      Span_Ctrl,
      Road_HW,
      River_HW,
      Span_HW);

   Worker_Count : constant Positive := 6;
   subtype Ack_Range is Natural range 0 .. Worker_Count;

   type Run_Config is record
      Start_Time : Ada.Real_Time.Time    := Ada.Real_Time.Time_First;
      Times      : Timing.Timing_Config;
      Hardware   : Timing.Hardware_Config;
   end record;

   type Ack_Flags is array (Worker_Id) of Boolean;

   protected Coordinator with Priority => Protected_Ceiling is
      entry Wait_Start (Cfg : out Run_Config);
      procedure Publish_Start (Cfg : Run_Config);
      function Stop_Requested return Boolean;
      procedure Request_Stop;
      procedure Acknowledge_Stop (Id : Worker_Id);
      entry Wait_All_Stopped (Acked : out Ack_Range) with
        Post => Acked = Worker_Count;
   private
      Started   : Boolean    := False;
      Stopping  : Boolean    := False;
      All_Acked : Boolean    := False;
      Acked_Map : Ack_Flags  := [others => False];
      Config    : Run_Config;
   end Coordinator;

   --  Bounded static event log (Question 3):
   --  Typical scenario logs 30-200 lines; 4096 gives >20x headroom in ~96 KB.
   Max_Log_Entries : constant Positive := 4_096;
   subtype Log_Index is Positive range 1 .. Max_Log_Entries;
   subtype Log_Count is Natural range 0 .. Max_Log_Entries;
   type Log_Array is array (Log_Index) of Messages.Log_Entry;

   protected Event_Log with Priority => Protected_Ceiling is
      procedure Set_Start_Time (T0 : Ada.Real_Time.Time);
      procedure Append
        (Dir      : Messages.Direction;
         Source   : Messages.Controller_Id;
         Kind     : Messages.Log_Msg_Kind;
         Timer_Ms : Natural := 0)
      with Global => (Input => Ada.Real_Time.Clock_Time);
      function Last_Log_Us return Timing.Elapsed_Us_Type;
      function Entry_Count return Log_Count;
      function Has_Overflowed return Boolean;
      procedure Read_Entry
        (Index : Log_Index;
         Item  : out Messages.Log_Entry;
         Found : out Boolean);
   private
      Start_Time : Ada.Real_Time.Time     := Ada.Real_Time.Time_First;
      Last_Us    : Timing.Elapsed_Us_Type := 0;
      Overflowed : Boolean                := False;
      Count      : Log_Count              := 0;
      Entries    : Log_Array              :=
        [others =>
           (Elapsed_Us => 0,
            Dir        => Messages.Dir_Out,
            Source     => Messages.Road,
            Kind       => Messages.Msg_Span_Occupied,
            Timer_Ms   => 0)];
   end Event_Log;

end Run_Context;
