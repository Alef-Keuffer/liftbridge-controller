pragma Ada_2022;
with Ada.Directories;
with Ada.Text_IO;
with AUnit.Assertions; use AUnit.Assertions;
with Process_Launcher_Boundary;
with Timing;

package body Scenario_Runner_Tests is

   Actuals_Dir      : constant String   := "target/scenarios";
   Sources_Dir      : constant String   := "../scenarios";
   Bridge_Bin       : constant String   := "bin/bridge_main";
   Alternative_Runs : constant Positive := 10;

   Max_Scenarios : constant Positive := 64;
   Max_Name_Len  : constant Positive := 128;

   type Name_Item is record
      Buf : String (1 .. Max_Name_Len) := [others => ' '];
      Len : Natural range 0 .. Max_Name_Len := 0;
   end record;

   type Name_List is array (1 .. Max_Scenarios) of Name_Item;

   function To_String (Item : Name_Item) return String is
     (Item.Buf (1 .. Item.Len));

   function Ends_With (Text : String; Suffix : String) return Boolean is
     (Text'Length >= Suffix'Length
      and then Text (Text'Last - Suffix'Length + 1 .. Text'Last) = Suffix);

   function Is_Space (C : Character) return Boolean is
     (C = ' ' or else C = ASCII.HT or else C = ASCII.CR);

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
      Max_Files : constant Positive := 256;
      Max_Path  : constant Positive := 256;

      type Path_Item is record
         Buf : String (1 .. Max_Path) := [others => ' '];
         Len : Natural := 0;
      end record;

      Paths   : array (1 .. Max_Files) of Path_Item;
      Count   : Natural := 0;
      Search  : Ada.Directories.Search_Type;
      Entry_D : Ada.Directories.Directory_Entry_Type;
   begin
      Ada.Directories.Create_Path (Directory);
      Ada.Directories.Start_Search
        (Search    => Search,
         Directory => Directory,
         Pattern   => Pattern,
         Filter    => [Ada.Directories.Ordinary_File => True, others => False]);

      while Ada.Directories.More_Entries (Search) loop
         Ada.Directories.Get_Next_Entry (Search, Entry_D);
         declare
            Full : constant String := Ada.Directories.Full_Name (Entry_D);
         begin
            Assert
              (Count < Max_Files,
               "Too many stale files in " & Directory);
            Assert
              (Full'Length <= Max_Path,
               "Stale actual log path exceeds Max_Path: " & Full);
            Count := Count + 1;
            Paths (Count).Buf (1 .. Full'Length) := Full;
            Paths (Count).Len := Full'Length;
         end;
      end loop;

      Ada.Directories.End_Search (Search);

      for I in 1 .. Count loop
         Ada.Directories.Delete_File (Paths (I).Buf (1 .. Paths (I).Len));
      end loop;
   end Clear_Directory_Pattern;

   --  Discover every scenario file (<name>.txt, skipping *.expected.txt) in
   --  Sources_Dir and sort lexicographically for deterministic execution.
   procedure Discover_Scenarios
     (Names : out Name_List;
      Count : out Natural)
   is
      Txt_Suffix      : constant String := ".txt";
      Expected_Suffix : constant String := ".expected.txt";
      Search          : Ada.Directories.Search_Type;
      Entry_D         : Ada.Directories.Directory_Entry_Type;
   begin
      Names := [others => (Buf => [others => ' '], Len => 0)];
      Count := 0;

      Ada.Directories.Start_Search
        (Search    => Search,
         Directory => Sources_Dir,
         Pattern   => "*.txt",
         Filter    => [Ada.Directories.Ordinary_File => True, others => False]);

      while Ada.Directories.More_Entries (Search) loop
         Ada.Directories.Get_Next_Entry (Search, Entry_D);
         declare
            Simple : constant String := Ada.Directories.Simple_Name (Entry_D);
         begin
            if not Ends_With (Simple, Expected_Suffix)
              and then Ends_With (Simple, Txt_Suffix)
            then
               declare
                  Stem : constant String :=
                    Simple (Simple'First .. Simple'Last - Txt_Suffix'Length);
               begin
                  Assert
                    (Stem'Length > 0 and then Stem'Length <= Max_Name_Len,
                     "Invalid scenario filename length: " & Simple);
                  Assert
                    (Count < Max_Scenarios,
                     "Scenario count exceeds Max_Scenarios");
                  Count := Count + 1;
                  Names (Count).Buf (1 .. Stem'Length) := Stem;
                  Names (Count).Len := Stem'Length;
               end;
            end if;
         end;
      end loop;

      Ada.Directories.End_Search (Search);

      --  Insertion sort for deterministic scenario execution order.
      for I in 2 .. Count loop
         declare
            Key : constant Name_Item := Names (I);
            J   : Natural := I - 1;
         begin
            while J >= 1 and then To_String (Names (J)) > To_String (Key) loop
               Names (J + 1) := Names (J);
               J := J - 1;
            end loop;
            Names (J + 1) := Key;
         end;
      end loop;
   end Discover_Scenarios;

   --  Matches tracecheck.read_expected: an expected log has alternatives iff
   --  any line equals "or" after stripping `#...` comments and trimming spaces.
   function Has_Alternatives (Expected_Path : String) return Boolean is
      File  : Ada.Text_IO.File_Type;
      Buf   : String (1 .. 512);
      Last  : Natural;
      Found : Boolean := False;
   begin
      Assert
        (Ada.Directories.Exists (Expected_Path),
         "Missing expected log: " & Expected_Path);

      Ada.Text_IO.Open (File, Ada.Text_IO.In_File, Expected_Path);
      while not Ada.Text_IO.End_Of_File (File) and then not Found loop
         Ada.Text_IO.Get_Line (File, Buf, Last);
         if Last = Buf'Last and then not Ada.Text_IO.End_Of_Line (File) then
            Ada.Text_IO.Skip_Line (File);
         end if;

         declare
            Code_Last : Natural := Last;
            First     : Positive := 1;
            Trim_Last : Natural;
         begin
            for I in 1 .. Last loop
               if Buf (I) = '#' then
                  Code_Last := I - 1;
                  exit;
               end if;
            end loop;

            while First <= Code_Last and then Is_Space (Buf (First)) loop
               First := First + 1;
            end loop;

            Trim_Last := Code_Last;
            while Trim_Last >= First and then Is_Space (Buf (Trim_Last)) loop
               Trim_Last := Trim_Last - 1;
            end loop;

            if First <= Trim_Last and then Buf (First .. Trim_Last) = "or" then
               Found := True;
            end if;
         end;
      end loop;
      Ada.Text_IO.Close (File);
      return Found;
   end Has_Alternatives;

   --  Verifies: TEST.md section 3.1, 3.3, 3.4
   procedure Test_Run_All_Scenarios
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      Names     : Name_List;
      Count     : Natural;
      Exit_Code : Integer;
      Spawned   : Boolean;
   begin
      Clear_Directory_Pattern (Actuals_Dir, "*.actual.txt");
      Discover_Scenarios (Names, Count);
      Assert (Count > 0, "No scenario files discovered in " & Sources_Dir);

      for Idx in 1 .. Count loop
         declare
            Name          : constant String := To_String (Names (Idx));
            Scenario_Path : constant String :=
              Sources_Dir & "/" & Name & ".txt";
            Expected_Path : constant String :=
              Sources_Dir & "/" & Name & ".expected.txt";
            Runs          : constant Positive :=
              (if Has_Alternatives (Expected_Path) then
                  Alternative_Runs
               else
                  1);
         begin
            if Runs = 1 then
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
               for Run_Idx in 1 .. Runs loop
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
      end loop;
   end Test_Run_All_Scenarios;

   overriding procedure Register_Tests (T : in out Test_Case) is
      use AUnit.Test_Cases.Registration;
   begin
      Register_Routine
        (T, Test_Run_All_Scenarios'Access,
         "Run all scenarios in ../scenarios via bin/bridge_main (TEST.md 3.1-3.4)");
   end Register_Tests;

   overriding function Name (T : Test_Case) return AUnit.Message_String is
      pragma Unreferenced (T);
   begin
      return AUnit.Format ("Scenario runner harness");
   end Name;

end Scenario_Runner_Tests;
