pragma Ada_2022;
with GNAT.OS_Lib;

--  Boundary 3 of 3 (ADR-0014): sole SPARK_Mode => Off body for process launch.
package body Process_Launcher_Boundary with SPARK_Mode => Off is

   use type GNAT.OS_Lib.Process_Id;

   function Build_Command
     (Bridge_Executable : String;
      Scenario_Path     : String;
      Output_Path       : String;
      Speed             : Positive) return String
   is
      Raw_Speed : constant String := Positive'Image (Speed);
      Speed_Str : constant String :=
        Raw_Speed (Raw_Speed'First + 1 .. Raw_Speed'Last);
   begin
      return
        "printf '%s\n%s\n%s\n' '" & Scenario_Path & "' '" & Output_Path
        & "' '" & Speed_Str & "' | '" & Bridge_Executable & "'";
   end Build_Command;

   procedure Run_Bridge_Process
     (Bridge_Executable : String;
      Scenario_Path     : String;
      Output_Path       : String;
      Speed             : Positive := 10;
      Exit_Code         : out Integer;
      Spawned           : out Boolean)
   is
      Cmd  : aliased String :=
        Build_Command (Bridge_Executable, Scenario_Path, Output_Path, Speed);
      Flag : aliased String := "-c";
      Args : constant GNAT.OS_Lib.Argument_List :=
        [1 => Flag'Unchecked_Access,
         2 => Cmd'Unchecked_Access];
      RC   : Integer;
   begin
      RC := GNAT.OS_Lib.Spawn (Program_Name => "/bin/sh", Args => Args);
      if RC = -1 then
         Exit_Code := -1;
         Spawned := False;
      else
         Exit_Code := RC;
         Spawned := True;
      end if;
   end Run_Bridge_Process;

   procedure Start_Bridge_Process
     (Bridge_Executable : String;
      Scenario_Path     : String;
      Output_Path       : String;
      Speed             : Positive := 10;
      Handle            : out Process_Handle;
      Spawned           : out Boolean)
   is
      Cmd  : aliased String :=
        Build_Command (Bridge_Executable, Scenario_Path, Output_Path, Speed);
      Flag : aliased String := "-c";
      Args : constant GNAT.OS_Lib.Argument_List :=
        [1 => Flag'Unchecked_Access,
         2 => Cmd'Unchecked_Access];
      Pid  : GNAT.OS_Lib.Process_Id;
   begin
      Pid := GNAT.OS_Lib.Non_Blocking_Spawn
        (Program_Name => "/bin/sh",
         Args         => Args);
      if Pid = GNAT.OS_Lib.Invalid_Pid then
         Handle := Invalid_Handle;
         Spawned := False;
      else
         Handle := GNAT.OS_Lib.Pid_To_Integer (Pid);
         Spawned := True;
      end if;
   end Start_Bridge_Process;

   procedure Wait_Any_Bridge_Process
     (Handle  : out Process_Handle;
      Success : out Boolean;
      Found   : out Boolean)
   is
      Pid : GNAT.OS_Lib.Process_Id;
      OK  : Boolean;
   begin
      GNAT.OS_Lib.Wait_Process (Pid => Pid, Success => OK);
      if Pid = GNAT.OS_Lib.Invalid_Pid then
         Handle := Invalid_Handle;
         Success := False;
         Found := False;
      else
         Handle := GNAT.OS_Lib.Pid_To_Integer (Pid);
         Success := OK;
         Found := True;
      end if;
   end Wait_Any_Bridge_Process;

end Process_Launcher_Boundary;
