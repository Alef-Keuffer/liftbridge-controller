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
   Max_Workers      : constant Positive := 4;

   Max_Scenarios : constant Positive := 64;
   Max_Jobs      : constant Positive := 256;
   Max_Name_Len  : constant Positive := 128;
   Max_Path_Len  : constant Positive := 256;
   Max_Label_Len : constant Positive := 160;
   Max_Error_Len : constant Positive := 256;

   type Name_Item is record
      Buf : String (1 .. Max_Name_Len) := [others => ' '];
      Len : Natural range 0 .. Max_Name_Len := 0;
   end record;

   type Name_List is array (1 .. Max_Scenarios) of Name_Item;

   type Path_Item is record
      Buf : String (1 .. Max_Path_Len) := [others => ' '];
      Len : Natural range 0 .. Max_Path_Len := 0;
   end record;

   type Label_Item is record
      Buf : String (1 .. Max_Label_Len) := [others => ' '];
      Len : Natural range 0 .. Max_Label_Len := 0;
   end record;

   type Job_Item is record
      Scenario_Path : Path_Item;
      Output_Path   : Path_Item;
      Label         : Label_Item;
   end record;

   type Job_List is array (1 .. Max_Jobs) of Job_Item;

   type Active_Slot is record
      In_Use    : Boolean := False;
      Handle    : Process_Launcher_Boundary.Process_Handle :=
        Process_Launcher_Boundary.Invalid_Handle;
      Job_Index : Natural := 0;
   end record;

   type Slot_Array is array (1 .. Max_Workers) of Active_Slot;

   function To_String (Item : Name_Item) return String is
     (Item.Buf (1 .. Item.Len));

   function To_Path (Item : Path_Item) return String is
     (Item.Buf (1 .. Item.Len));

   function To_Label (Item : Label_Item) return String is
     (Item.Buf (1 .. Item.Len));

   function Make_Path (S : String) return Path_Item is
      Result : Path_Item;
   begin
      Assert (S'Length <= Max_Path_Len, "Path exceeds Max_Path_Len: " & S);
      Result.Buf (1 .. S'Length) := S;
      Result.Len := S'Length;
      return Result;
   end Make_Path;

   function Make_Label (S : String) return Label_Item is
      Result : Label_Item;
   begin
      Assert (S'Length <= Max_Label_Len, "Label exceeds Max_Label_Len: " & S);
      Result.Buf (1 .. S'Length) := S;
      Result.Len := S'Length;
      return Result;
   end Make_Label;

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
      Names        : Name_List;
      Count        : Natural;
      Jobs         : Job_List;
      Job_Count    : Natural := 0;
      Active_Slots : Slot_Array;
      Active_Count : Natural := 0;
      Next_Job     : Positive := 1;
      Failed       : Boolean := False;
      Fail_Buf     : String (1 .. Max_Error_Len) := [others => ' '];
      Fail_Len     : Natural range 0 .. Max_Error_Len := 0;

      procedure Record_Failure (Msg : String) is
         Copy_Len : constant Natural := Natural'Min (Msg'Length, Max_Error_Len);
      begin
         if not Failed then
            Failed := True;
            Fail_Buf (1 .. Copy_Len) :=
              Msg (Msg'First .. Msg'First + Copy_Len - 1);
            Fail_Len := Copy_Len;
         end if;
      end Record_Failure;

      procedure Append_Job
        (Scenario_Path : String;
         Output_Path   : String;
         Label         : String)
      is
      begin
         Assert (Job_Count < Max_Jobs, "Scenario run count exceeds Max_Jobs");
         Job_Count := Job_Count + 1;
         Jobs (Job_Count) :=
           (Scenario_Path => Make_Path (Scenario_Path),
            Output_Path   => Make_Path (Output_Path),
            Label         => Make_Label (Label));
      end Append_Job;

   begin
      Clear_Directory_Pattern (Actuals_Dir, "*.actual.txt");
      Discover_Scenarios (Names, Count);
      Assert (Count > 0, "No scenario files discovered in " & Sources_Dir);

      --  Expand all scenario runs up front (1 per single-order scenario,
      --  Alternative_Runs for scenarios with `or` alternatives).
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
               Append_Job
                 (Scenario_Path => Scenario_Path,
                  Output_Path   => Actuals_Dir & "/" & Name & ".actual.txt",
                  Label         => Name);
            else
               for Run_Idx in 1 .. Runs loop
                  Append_Job
                    (Scenario_Path => Scenario_Path,
                     Output_Path   =>
                       Actuals_Dir & "/" & Name & ".run"
                       & Trim_Positive (Run_Idx) & ".actual.txt",
                     Label         => Name & " run " & Trim_Positive (Run_Idx));
               end loop;
            end if;
         end;
      end loop;

      Assert (Job_Count > 0, "No scenario runs expanded");

      --  Execute independent bridge_main child processes concurrently across
      --  at most Max_Workers slots at Timing.CI_Speed (TEST.md section 3.4).
      while (Next_Job <= Job_Count and then not Failed)
        or else Active_Count > 0
      loop
         while Next_Job <= Job_Count
           and then Active_Count < Max_Workers
           and then not Failed
         loop
            declare
               Slot_Idx : Natural := 0;
               Handle   : Process_Launcher_Boundary.Process_Handle;
               Spawned  : Boolean;
            begin
               for S in Active_Slots'Range loop
                  if not Active_Slots (S).In_Use then
                     Slot_Idx := S;
                     exit;
                  end if;
               end loop;

               Assert (Slot_Idx /= 0, "Internal error: no free worker slot");

               Process_Launcher_Boundary.Start_Bridge_Process
                 (Bridge_Executable => Bridge_Bin,
                  Scenario_Path     => To_Path (Jobs (Next_Job).Scenario_Path),
                  Output_Path       => To_Path (Jobs (Next_Job).Output_Path),
                  Speed             => Timing.CI_Speed,
                  Handle            => Handle,
                  Spawned           => Spawned);

               if not Spawned then
                  Record_Failure
                    ("Failed to spawn " & Bridge_Bin & " for "
                     & To_Label (Jobs (Next_Job).Label));
               else
                  Active_Slots (Slot_Idx) :=
                    (In_Use    => True,
                     Handle    => Handle,
                     Job_Index => Next_Job);
                  Active_Count := Active_Count + 1;
                  Next_Job := Next_Job + 1;
               end if;
            end;
         end loop;

         if Active_Count > 0 then
            declare
               Done_Handle : Process_Launcher_Boundary.Process_Handle;
               OK          : Boolean;
               Found       : Boolean;
               Matched     : Natural := 0;
            begin
               Process_Launcher_Boundary.Wait_Any_Bridge_Process
                 (Handle  => Done_Handle,
                  Success => OK,
                  Found   => Found);

               if not Found then
                  Record_Failure
                    ("Wait_Any_Bridge_Process returned no child while"
                     & Natural'Image (Active_Count) & " active");
                  exit;
               end if;

               for S in Active_Slots'Range loop
                  if Active_Slots (S).In_Use
                    and then Active_Slots (S).Handle = Done_Handle
                  then
                     Matched := S;
                     exit;
                  end if;
               end loop;

               if Matched = 0 then
                  Record_Failure
                    ("Unexpected child handle"
                     & Process_Launcher_Boundary.Process_Handle'Image
                         (Done_Handle));
               else
                  declare
                     Job_Idx : constant Positive :=
                       Active_Slots (Matched).Job_Index;
                  begin
                     Active_Slots (Matched).In_Use := False;
                     Active_Slots (Matched).Handle :=
                       Process_Launcher_Boundary.Invalid_Handle;
                     Active_Slots (Matched).Job_Index := 0;
                     Active_Count := Active_Count - 1;

                     if not OK then
                        Record_Failure
                          (Bridge_Bin & " exited non-zero for "
                           & To_Label (Jobs (Job_Idx).Label));
                     end if;
                  end;
               end if;
            end;
         end if;
      end loop;

      Assert (not Failed, Fail_Buf (1 .. Fail_Len));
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
