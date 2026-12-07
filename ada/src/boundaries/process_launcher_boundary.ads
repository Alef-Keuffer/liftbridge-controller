pragma Ada_2022;
with Ada.Text_IO;

--  Boundary 3 of 3 (ADR-0014): spawning one bridge child process per scenario
--  run with stdin redirected and returning its exit code.
--  Implements: C3
package Process_Launcher_Boundary with SPARK_Mode is

   procedure Run_Bridge_Process
     (Bridge_Executable : String;
      Scenario_Path     : String;
      Output_Path       : String;
      Speed             : Positive := 10;
      Exit_Code         : out Integer;
      Spawned           : out Boolean)
   with
     Global => (In_Out => Ada.Text_IO.File_System),
     Pre    => Bridge_Executable'Length > 0
               and then Scenario_Path'Length > 0
               and then Output_Path'Length > 0,
     Post   => (if not Spawned then Exit_Code = -1);

end Process_Launcher_Boundary;
