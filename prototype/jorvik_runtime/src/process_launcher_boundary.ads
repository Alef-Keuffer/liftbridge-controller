pragma Ada_2022;
with Ada.Text_IO;

--  Boundary 3 of 3 (ADR-0014): spawning one child process (a bridge scenario
--  run or scenariocheck) and returning its exit status.
package Process_Launcher_Boundary with SPARK_Mode is

   procedure Run_Bridge_Process
     (Bridge_Executable : String;
      Scenario_Path     : String;
      Output_Path       : String;
      Exit_Code         : out Integer;
      Spawned           : out Boolean)
   with
     Global => (In_Out => Ada.Text_IO.File_System),
     Pre    => Bridge_Executable'Length > 0
               and then Scenario_Path'Length > 0
               and then Output_Path'Length > 0,
     Post   => (if not Spawned then Exit_Code = -1);

end Process_Launcher_Boundary;
