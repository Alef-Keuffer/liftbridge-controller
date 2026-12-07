pragma Ada_2022;
with Ada.Text_IO;

--  Boundary 3 of 3 (ADR-0014): spawning bridge child processes for scenario
--  runs with stdin redirected and waiting for their exit status.
--  Implements: C3
package Process_Launcher_Boundary with SPARK_Mode is

   subtype Process_Handle is Integer;
   Invalid_Handle : constant Process_Handle := -1;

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

   procedure Start_Bridge_Process
     (Bridge_Executable : String;
      Scenario_Path     : String;
      Output_Path       : String;
      Speed             : Positive := 10;
      Handle            : out Process_Handle;
      Spawned           : out Boolean)
   with
     Global => (In_Out => Ada.Text_IO.File_System),
     Pre    => Bridge_Executable'Length > 0
               and then Scenario_Path'Length > 0
               and then Output_Path'Length > 0,
     Post   => (if Spawned then Handle /= Invalid_Handle
                else Handle = Invalid_Handle);

   procedure Wait_Any_Bridge_Process
     (Handle  : out Process_Handle;
      Success : out Boolean;
      Found   : out Boolean)
   with
     Global => (In_Out => Ada.Text_IO.File_System),
     Post   => (if Found then Handle /= Invalid_Handle
                else Handle = Invalid_Handle and then not Success);

end Process_Launcher_Boundary;
