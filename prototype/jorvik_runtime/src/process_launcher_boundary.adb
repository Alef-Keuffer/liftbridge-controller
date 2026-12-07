pragma Ada_2022;
with GNAT.OS_Lib;

package body Process_Launcher_Boundary with SPARK_Mode => Off is

   procedure Run_Bridge_Process
     (Bridge_Executable : String;
      Scenario_Path     : String;
      Output_Path       : String;
      Exit_Code         : out Integer;
      Spawned           : out Boolean)
   is
      --  Option B: feed scenario_path and output_path to bridge via stdin
      --  (so bridge_main uses SPARK-annotated Ada.Text_IO.Standard_Input
      --  and never touches unannotated Ada.Command_Line).
      Cmd  : aliased String :=
        "printf '%s\n%s\n' '" & Scenario_Path & "' '" & Output_Path
        & "' | '" & Bridge_Executable & "'";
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

end Process_Launcher_Boundary;
