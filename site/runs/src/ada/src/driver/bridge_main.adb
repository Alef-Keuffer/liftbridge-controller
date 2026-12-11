pragma Ada_2022;
with Ada.Real_Time;
with Ada.Text_IO;
with Bridge;
with Environment;
with File_IO_Boundary;
with Log_Writer;
with OS_Exit_Boundary;
with Run_Context;
with Scenario_Reader;
with Timing;

--  Full stdin-driven single-run bridge process (ADR-0014):
--    stdin line 1: scenario_path
--    stdin line 2: output_path
--    stdin line 3: speed (must divide 1000)
--  Starts all six Jorvik worker tasks via Bridge.Start, runs Environment on
--  the main task, stops workers via Bridge.Stop, writes the actual log via
--  Log_Writer, flushes stdout, and halts via OS_Exit_Boundary.Halt.
--  Implements: C1, C2, D9
procedure Bridge_Main with
  SPARK_Mode,
  No_Return,
  Program_Exit => True
is
   pragma Priority (Run_Context.Worker_Priority);

   Max_Path_Len  : constant Positive := 512;
   Max_Speed_Len : constant Positive := 64;

   function Is_Space (C : Character) return Boolean is
     (C = ' ' or else C = ASCII.HT or else C = ASCII.CR)
   with Global => null;

   procedure Trim_Line
     (S         : String;
      First     : out Positive;
      Last      : out Natural;
      Non_Empty : out Boolean)
   with
     Global => null,
     Post   => (if Non_Empty then
                   First in S'Range
                   and then Last in First .. S'Last
                else
                   First = 1 and then Last = 0)
   is
      F : Positive;
      L : Positive;
   begin
      First := 1;
      Last := 0;
      Non_Empty := False;
      if S'Length = 0 then
         return;
      end if;

      F := S'First;
      loop
         pragma Loop_Invariant (F in S'Range);
         exit when not Is_Space (S (F));
         if F = S'Last then
            return;
         end if;
         F := F + 1;
      end loop;

      L := S'Last;
      loop
         pragma Loop_Invariant (L in F .. S'Last);
         exit when not Is_Space (S (L));
         exit when L = F;
         L := L - 1;
      end loop;

      First := F;
      Last := L;
      Non_Empty := True;
   end Trim_Line;

   procedure Parse_Speed
     (S     : String;
      Speed : out Timing.Speed_Factor;
      OK    : out Boolean)
   with Global => null
   is
      Acc : Natural := 0;
      D   : Natural;
   begin
      Speed := Timing.Reference_Speed;
      OK := False;
      if S'Length = 0 then
         return;
      end if;

      for I in S'Range loop
         pragma Loop_Invariant (Acc <= 1_000);
         if S (I) not in '0' .. '9' then
            return;
         end if;
         D := Character'Pos (S (I)) - Character'Pos ('0');
         if Acc > (1_000 - D) / 10 then
            return;
         end if;
         Acc := Acc * 10 + D;
      end loop;

      if Acc >= 1 and then 1_000 mod Acc = 0 then
         Speed := Acc;
         OK := True;
      end if;
   end Parse_Speed;

   Scen_Buf   : String (1 .. Max_Path_Len);
   Scen_Last  : Natural;
   Scen_Read  : Boolean;
   Scen_First : Positive;
   Scen_End   : Natural;
   Scen_OK    : Boolean;

   Out_Buf    : String (1 .. Max_Path_Len);
   Out_Last   : Natural;
   Out_Read   : Boolean;
   Out_First  : Positive;
   Out_End    : Natural;
   Out_OK     : Boolean;

   Spd_Buf    : String (1 .. Max_Speed_Len);
   Spd_Last   : Natural;
   Spd_Read   : Boolean;
   Spd_First  : Positive;
   Spd_End    : Natural;
   Spd_Trim   : Boolean;

   Speed      : Timing.Speed_Factor;
   Speed_OK   : Boolean;

   Data       : Scenario_Reader.Scenario;
   Parse_OK   : Boolean;
   Times      : Timing.Timing_Config;
   Hardware   : Timing.Hardware_Config;
   Start_Time : Ada.Real_Time.Time;
   Run_OK     : Boolean;
   Write_OK   : Boolean;
   Overflowed : Boolean;
   Acked      : Run_Context.Ack_Range;
begin
   File_IO_Boundary.Read_Stdin_Line (Scen_Buf, Scen_Last, Scen_Read);
   File_IO_Boundary.Read_Stdin_Line (Out_Buf, Out_Last, Out_Read);
   File_IO_Boundary.Read_Stdin_Line (Spd_Buf, Spd_Last, Spd_Read);

   if not Scen_Read or else not Out_Read or else not Spd_Read then
      Ada.Text_IO.Flush;
      OS_Exit_Boundary.Halt (1);
   end if;

   Trim_Line (Scen_Buf (1 .. Scen_Last), Scen_First, Scen_End, Scen_OK);
   Trim_Line (Out_Buf (1 .. Out_Last), Out_First, Out_End, Out_OK);
   Trim_Line (Spd_Buf (1 .. Spd_Last), Spd_First, Spd_End, Spd_Trim);

   if not Scen_OK or else not Out_OK or else not Spd_Trim then
      Ada.Text_IO.Flush;
      OS_Exit_Boundary.Halt (1);
   end if;

   Parse_Speed (Spd_Buf (Spd_First .. Spd_End), Speed, Speed_OK);
   if not Speed_OK then
      Ada.Text_IO.Flush;
      OS_Exit_Boundary.Halt (1);
   end if;

   Scenario_Reader.Read_File (Scen_Buf (Scen_First .. Scen_End), Data, Parse_OK);
   if not Parse_OK then
      Ada.Text_IO.Flush;
      OS_Exit_Boundary.Halt (1);
   end if;

   Times := Timing.Scale (Timing.Spec_Timing, Speed);
   Hardware := Scenario_Reader.Scaled_Hardware (Data, Speed);

   Bridge.Start (Times => Times, Hardware => Hardware);
   Start_Time := Ada.Real_Time.Clock;

   Environment.Run
     (Data       => Data,
      Speed      => Speed,
      Start_Time => Start_Time,
      OK         => Run_OK);

   Bridge.Stop (Acked);
   pragma Assert (Acked = Run_Context.Worker_Count);

   Overflowed := Run_Context.Event_Log.Has_Overflowed;
   Log_Writer.Write_Actual_Log
     (Output_Path    => Out_Buf (Out_First .. Out_End),
      Speed          => Speed,
      Log_Overflowed => Overflowed,
      OK             => Write_OK);

   Ada.Text_IO.Flush;
   if Run_OK and then Write_OK then
      OS_Exit_Boundary.Halt (0);
   else
      OS_Exit_Boundary.Halt (1);
   end if;
end Bridge_Main;
