pragma Ada_2022;
with Ada.Directories;
with AUnit.Assertions; use AUnit.Assertions;
with Process_Launcher_Boundary;
with Timing;

package body Scenario_Runner_Tests is

   Max_Name_Len : constant Positive := 40;

   type Scenario_Entry is record
      Name_Buf : String (1 .. Max_Name_Len) := [others => ' '];
      Name_Len : Positive range 1 .. Max_Name_Len := 1;
      Runs     : Positive := 1;
      Pending  : Boolean  := True;
   end record;

   function Make_Scenario
     (Name    : String;
      Runs    : Positive := 1;
      Pending : Boolean  := True) return Scenario_Entry
   is
      Result : Scenario_Entry;
   begin
      Result.Name_Buf (1 .. Name'Length) := Name;
      Result.Name_Len := Name'Length;
      Result.Runs := Runs;
      Result.Pending := Pending;
      return Result;
   end Make_Scenario;

   function Scenario_Name (Item : Scenario_Entry) return String is
     (Item.Name_Buf (1 .. Item.Name_Len));

   --  All 19 active scenarios (S1-S3, S5, S7-S21; S4 and S6 withdrawn).
   --  Temporary pending list: 17 scenarios enabled — S1 (#140), S2 (#141),
   --  S5 and S16 (#142), S7-S11, S17 and S21 (#143), S12-S15, S18 and S19
   --  (#144); the remaining 2 (S3, S20) stay Pending => True until #145.
   type Scenario_Table is array (Positive range <>) of Scenario_Entry;

   Active_Scenarios : constant Scenario_Table :=
     [Make_Scenario ("s1_main",                   Runs => 1,  Pending => False),
      Make_Scenario ("s2_give_up",                Runs => 1,  Pending => False),
      Make_Scenario ("s3_give_up_race",           Runs => 10, Pending => True),
      Make_Scenario ("s5_car_stays",              Runs => 1,  Pending => False),
      Make_Scenario ("s7_two_boats",              Runs => 1,  Pending => False),
      Make_Scenario ("s8_stays_after_give_up",    Runs => 1,  Pending => False),
      Make_Scenario ("s9_arrives_lowering",       Runs => 1,  Pending => False),
      Make_Scenario ("s10_arrives_min_open",      Runs => 1,  Pending => False),
      Make_Scenario ("s11_arrives_reopening",     Runs => 1,  Pending => False),
      Make_Scenario ("s12_barriers_stuck_down",   Runs => 1,  Pending => False),
      Make_Scenario ("s13_barriers_stuck_up",     Runs => 1,  Pending => False),
      Make_Scenario ("s14_span_stuck_raising",    Runs => 1,  Pending => False),
      Make_Scenario ("s15_span_stuck_lowering",   Runs => 1,  Pending => False),
      Make_Scenario ("s16_road_traffic",          Runs => 1,  Pending => False),
      Make_Scenario ("s17_two_boats_approach",    Runs => 1,  Pending => False),
      Make_Scenario ("s18_late_barriers_confirm", Runs => 1,  Pending => False),
      Make_Scenario ("s19_late_span_confirm",     Runs => 1,  Pending => False),
      Make_Scenario ("s20_combined_stress",       Runs => 1,  Pending => True),
      Make_Scenario ("s21_arrives_at_green",      Runs => 1,  Pending => False)];

   Actuals_Dir  : constant String := "target/scenarios";
   Expected_Dir : constant String := "target/expected";
   Sources_Dir  : constant String := "../scenarios";
   Bridge_Bin   : constant String := "bin/bridge_main";

   function Trim_Positive (N : Positive) return String is
      Img : constant String := Positive'Image (N);
   begin
      return Img (Img'First + 1 .. Img'Last);
   end Trim_Positive;

   --  Collect matching filenames first, then delete after End_Search (zero
   --  heap allocation, safe against directory-iterator mutation).
   procedure Clear_Directory_Pattern
     (Directory : String;
      Pattern   : String)
   is
      Max_Files : constant Positive := 128;
      Max_Path  : constant Positive := 256;

      type Path_Item is record
         Buf : String (1 .. Max_Path) := [others => ' '];
         Len : Natural := 0;
      end record;

      Paths  : array (1 .. Max_Files) of Path_Item;
      Count  : Natural := 0;
      Search : Ada.Directories.Search_Type;
      Entry_D : Ada.Directories.Directory_Entry_Type;
   begin
      Ada.Directories.Create_Path (Directory);
      Ada.Directories.Start_Search
        (Search    => Search,
         Directory => Directory,
         Pattern   => Pattern,
         Filter    => [Ada.Directories.Ordinary_File => True, others => False]);

      while Ada.Directories.More_Entries (Search) and then Count < Max_Files
      loop
         Ada.Directories.Get_Next_Entry (Search, Entry_D);
         declare
            Full : constant String := Ada.Directories.Full_Name (Entry_D);
         begin
            if Full'Length <= Max_Path then
               Count := Count + 1;
               Paths (Count).Buf (1 .. Full'Length) := Full;
               Paths (Count).Len := Full'Length;
            end if;
         end;
      end loop;

      Ada.Directories.End_Search (Search);

      for I in 1 .. Count loop
         Ada.Directories.Delete_File (Paths (I).Buf (1 .. Paths (I).Len));
      end loop;
   end Clear_Directory_Pattern;

   procedure Stage_Expected (Name : String) is
      Src : constant String := Sources_Dir & "/" & Name & ".expected.txt";
      Dst : constant String := Expected_Dir & "/" & Name & ".expected.txt";
   begin
      Ada.Directories.Copy_File (Source_Name => Src, Target_Name => Dst);
   end Stage_Expected;

   --  Verifies: TEST.md section 3.1, 3.3, 3.4
   procedure Test_Run_Active_Scenarios
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      Exit_Code : Integer;
      Spawned   : Boolean;
   begin
      Clear_Directory_Pattern (Actuals_Dir, "*.actual.txt");
      Clear_Directory_Pattern (Expected_Dir, "*.expected.txt");

      for Item of Active_Scenarios loop
         if not Item.Pending then
            declare
               Name          : constant String := Scenario_Name (Item);
               Scenario_Path : constant String :=
                 Sources_Dir & "/" & Name & ".txt";
            begin
               Stage_Expected (Name);

               if Item.Runs = 1 then
                  declare
                     Output_Path : constant String :=
                       Actuals_Dir & "/" & Name & ".actual.txt";
                  begin
                     Process_Launcher_Boundary.Run_Bridge_Process
                       (Bridge_Executable => Bridge_Bin,
                        Scenario_Path     => Scenario_Path,
                        Output_Path       => Output_Path,
                        Speed             => Timing.Reference_Speed,
                        Exit_Code         => Exit_Code,
                        Spawned           => Spawned);
                     Assert
                       (Spawned,
                        "Failed to spawn " & Bridge_Bin & " for " & Name);
                     Assert
                       (Exit_Code = 0,
                        Bridge_Bin & " exited" & Integer'Image (Exit_Code)
                        & " for " & Name);
                  end;
               else
                  for Run_Idx in 1 .. Item.Runs loop
                     declare
                        Output_Path : constant String :=
                          Actuals_Dir & "/" & Name & ".run"
                          & Trim_Positive (Run_Idx) & ".actual.txt";
                     begin
                        Process_Launcher_Boundary.Run_Bridge_Process
                          (Bridge_Executable => Bridge_Bin,
                           Scenario_Path     => Scenario_Path,
                           Output_Path       => Output_Path,
                           Speed             => Timing.Reference_Speed,
                           Exit_Code         => Exit_Code,
                           Spawned           => Spawned);
                        Assert
                          (Spawned,
                           "Failed to spawn " & Bridge_Bin & " for " & Name
                           & " run " & Trim_Positive (Run_Idx));
                        Assert
                          (Exit_Code = 0,
                           Bridge_Bin & " exited" & Integer'Image (Exit_Code)
                           & " for " & Name & " run "
                           & Trim_Positive (Run_Idx));
                     end;
                  end loop;
               end if;
            end;
         end if;
      end loop;
   end Test_Run_Active_Scenarios;

   overriding procedure Register_Tests (T : in out Test_Case) is
      use AUnit.Test_Cases.Registration;
   begin
      Register_Routine
        (T, Test_Run_Active_Scenarios'Access,
         "Run all non-pending scenarios via bin/bridge_main (TEST.md 3.1-3.4)");
   end Register_Tests;

   overriding function Name (T : Test_Case) return AUnit.Message_String is
      pragma Unreferenced (T);
   begin
      return AUnit.Format ("Scenario runner harness");
   end Name;

end Scenario_Runner_Tests;
