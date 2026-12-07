pragma Ada_2022;
with Ada.Text_IO;
with Bridge;
with File_IO_Boundary;
with Messages;
with OS_Exit_Boundary;
with Process_Launcher_Boundary;
with Queues;
with Run_Context;
with Timing;

procedure Bridge_Main with
  SPARK_Mode,
  No_Return,
  Program_Exit => True
is
   pragma Priority (Run_Context.Worker_Priority);

   Times        : constant Timing.Timing_Config   := (others => <>);
   Hardware     : constant Timing.Hardware_Config := (others => <>);
   Speed        : constant Timing.Speed_Type      := 10;
   Line_Buf     : String (1 .. 256);
   Line_Last    : Natural;
   Has_Line1    : Boolean;
   Out_Buf      : String (1 .. 256);
   Out_Last     : Natural;
   Has_Line2    : Boolean;
   Sent         : Boolean;
   Road_Rep     : Messages.Road_Reply;
   River_Rep    : Messages.River_Reply;
   Got_Road     : Boolean := False;
   Got_River    : Boolean := False;
   Acked        : Run_Context.Ack_Range;
   Total_Logged : Run_Context.Log_Count;
   Kept_Count   : Natural := 0;
   Entry_Item   : Messages.Log_Entry;
   Found        : Boolean;
   Out_File     : Ada.Text_IO.File_Type;
   File_OK      : Boolean;
   Dummy_RC     : Integer;
   Dummy_Spawn  : Boolean;
begin
   --  Option B: read (scenario_path, output_path) from stdin via File_IO_Boundary
   --  (handles unmodelled End_Error and avoids unannotated Ada.Command_Line).
   File_IO_Boundary.Read_Stdin_Line (Line_Buf, Line_Last, Has_Line1);
   File_IO_Boundary.Read_Stdin_Line (Out_Buf, Out_Last, Has_Line2);

   --  Demonstrate early failure BEFORE Bridge.Start (Question 1):
   --  All 6 tasks are parked on Coordinator.Wait_Start; OS_Exit exits cleanly.
   if not Has_Line1
     or else Line_Last = 0
     or else (Line_Last = 12 and then Line_Buf (1 .. 12) = "--fail-early")
   then
      Ada.Text_IO.Put_Line ("Early failure before Bridge.Start -> OS_Exit(1)");
      Ada.Text_IO.Flush;
      OS_Exit_Boundary.Halt (1);
   end if;

   --  Normal path: publish immutable config and wake all 6 tasks
   Bridge.Start (Times => Times, Hardware => Hardware);

   Queues.Road_HW_Inbox.Try_Send (Messages.Enter, Sent);
   if Sent then
      Queues.River_HW_Inbox.Try_Send (Messages.Arrive, Sent);
   end if;
   if not Sent then
      Ada.Text_IO.Put_Line ("Queue full during initial send");
   end if;

   --  Wait briefly for replies and cross-task message cascade
   for Step in 1 .. 50 loop
      if not Got_Road then
         Queues.Road_Reply_Queue.Try_Receive (Road_Rep, Got_Road);
         if Got_Road and then Messages."=" (Road_Rep, Messages.Entered) then
            Ada.Text_IO.Put_Line ("Road_Reply: Entered");
         end if;
      end if;
      if not Got_River then
         Queues.River_Reply_Queue.Try_Receive (River_Rep, Got_River);
         if Got_River and then Messages."=" (River_Rep, Messages.Green) then
            Ada.Text_IO.Put_Line ("River_Reply: Green");
         end if;
      end if;
      delay 0.002;
   end loop;

   --  Stop and wait for all 6 distinct workers to acknowledge
   Bridge.Stop (Acked);

   --  Read out Event_Log after stop() (zero post-stop writers) and filter
   --  received copies of controller-to-controller messages.
   Total_Logged := Run_Context.Event_Log.Entry_Count;

   if Has_Line2 and then Out_Last > 0 then
      File_IO_Boundary.Create_Write (Out_File, Out_Buf (1 .. Out_Last), File_OK);
   else
      File_IO_Boundary.Create_Write (Out_File, "prototype_actual.txt", File_OK);
   end if;

   if File_OK then
      for I in 1 .. Total_Logged loop
         pragma Loop_Invariant (Kept_Count < I);
         pragma Loop_Invariant (Ada.Text_IO.Is_Open (Out_File));
         pragma Loop_Invariant
           (Ada.Text_IO."=" (Ada.Text_IO.Mode (Out_File), Ada.Text_IO.Out_File));
         Run_Context.Event_Log.Read_Entry (I, Entry_Item, Found);
         if Found and then not Messages.Is_Received_Copy (Entry_Item) then
            Kept_Count := Kept_Count + 1;
            declare
               Br_Ms : constant Long_Long_Integer :=
                 Timing.To_Bridge_Ms (Entry_Item.Elapsed_Us, Speed);
            begin
               Ada.Text_IO.Put_Line
                 (Out_File,
                  Long_Long_Integer'Image (Br_Ms)
                  & " " & Messages.Direction'Image (Entry_Item.Dir)
                  & " " & Messages.Controller_Id'Image (Entry_Item.Source)
                  & " " & Messages.Log_Msg_Kind'Image (Entry_Item.Kind));
            end;
         end if;
      end loop;
      Ada.Text_IO.Close (Out_File);
      pragma Assert (not Ada.Text_IO.Is_Open (Out_File));
   end if;

   --  Exercise Process_Launcher_Boundary via stdin mode
   if Line_Last = 12 and then Line_Buf (1 .. 12) = "--spawn-self" then
      Process_Launcher_Boundary.Run_Bridge_Process
        (Bridge_Executable => "./bin/bridge_main",
         Scenario_Path     => "--fail-early",
         Output_Path       => "unused.txt",
         Exit_Code         => Dummy_RC,
         Spawned           => Dummy_Spawn);
      Ada.Text_IO.Put_Line
        ("Spawned=" & Boolean'Image (Dummy_Spawn)
         & " Exit_Code=" & Integer'Image (Dummy_RC));
   end if;

   Ada.Text_IO.Put_Line
     ("Prototype OK: acked=" & Run_Context.Ack_Range'Image (Acked)
      & " total_logged=" & Run_Context.Log_Count'Image (Total_Logged)
      & " kept_for_tracecheck=" & Natural'Image (Kept_Count));
   Ada.Text_IO.Flush;

   OS_Exit_Boundary.Halt (0);
end Bridge_Main;
