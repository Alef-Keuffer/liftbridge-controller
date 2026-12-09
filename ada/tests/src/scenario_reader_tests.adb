pragma Ada_2022;
with AUnit.Assertions; use AUnit.Assertions;
with Scenario_Reader;
with Timing;

package body Scenario_Reader_Tests is

   procedure Assert_Eq
     (Actual   : Integer;
      Expected : Integer;
      Message  : String)
   is
   begin
      Assert (Actual = Expected, Message);
   end Assert_Eq;

   procedure Feed_OK
     (Line : String;
      Data : in out Scenario_Reader.Scenario)
   is
      OK : Boolean;
   begin
      Scenario_Reader.Parse_Line (Line, Data, OK);
      Assert (OK, "Expected valid line: " & Line);
   end Feed_OK;

   procedure Feed_Bad (Line : String) is
      Data : Scenario_Reader.Scenario := Scenario_Reader.Default_Scenario;
      OK   : Boolean;
   begin
      Scenario_Reader.Parse_Line (Line, Data, OK);
      Assert (not OK, "Expected malformed line rejection: " & Line);
   end Feed_Bad;

   --  Verifies: TEST.md section 3.1
   procedure Test_Defaults_And_Comments
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      Data : Scenario_Reader.Scenario := Scenario_Reader.Default_Scenario;
   begin
      Feed_OK ("", Data);
      Feed_OK ("   " & ASCII.HT & "  ", Data);
      Feed_OK ("# full line comment", Data);
      Feed_OK ("   # indented comment with car 1 at 0", Data);

      Assert_Eq (Data.Car_Cross_Ms, Timing.CAR_CROSS, "default car_cross");
      Assert_Eq (Data.Boat_Enter_Ms, Timing.BOAT_ENTER, "default boat_enter");
      Assert_Eq (Data.Boat_Pass_Ms, Timing.BOAT_PASS, "default boat_pass");
      Assert_Eq
        (Data.Barrier_Travel_Ms, Timing.BARRIER_TRAVEL,
         "default barrier_travel");
      Assert_Eq
        (Data.Span_Travel_Ms, Timing.SPAN_TRAVEL, "default span_travel");
      Assert_Eq (Data.Stuck_Barrier_Movement, 0, "default stuck barrier none");
      Assert_Eq (Data.Stuck_Span_Movement, 0, "default stuck span none");
      Assert_Eq (Data.Num_Cars, 0, "default no cars");
      Assert_Eq (Data.Num_Boats, 0, "default no boats");
      Assert_Eq (Data.Last_Timestamp_Ms, 0, "default last timestamp");
   end Test_Defaults_And_Comments;

   --  Verifies: TEST.md section 3.1, P11, D14, S18, S19
   procedure Test_Parameters_And_Late_Travel
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      Data : Scenario_Reader.Scenario := Scenario_Reader.Default_Scenario;
      HW   : Timing.Hardware_Config;
   begin
      Feed_OK ("car_cross = 10000 # inline comment", Data);
      Feed_OK ("boat_enter = 25000", Data);
      Feed_OK ("boat_pass = 12000", Data);
      --  Must allow > BARRIER_TIME (5000) for S18 and > SPAN_TIME (20000) for S19
      Feed_OK ("barrier_travel = 8000", Data);
      Feed_OK ("span_travel = 25000", Data);
      Feed_OK ("stuck = barriers 1", Data);
      Assert_Eq (Data.Stuck_Barrier_Movement, 1, "stuck barriers 1");
      Assert_Eq (Data.Stuck_Span_Movement, 0, "stuck span cleared");

      --  Parameters apply anywhere in the file, including after traffic
      Feed_OK ("car 1 at 0", Data);
      Feed_OK ("stuck = span 2 # overrides stuck", Data);

      Assert_Eq (Data.Car_Cross_Ms, 10_000, "parsed car_cross");
      Assert_Eq (Data.Boat_Enter_Ms, 25_000, "parsed boat_enter");
      Assert_Eq (Data.Boat_Pass_Ms, 12_000, "parsed boat_pass");
      Assert_Eq (Data.Barrier_Travel_Ms, 8_000, "barrier_travel > BARRIER_TIME");
      Assert_Eq (Data.Span_Travel_Ms, 25_000, "span_travel > SPAN_TIME");
      Assert_Eq (Data.Stuck_Barrier_Movement, 0, "stuck barrier cleared");
      Assert_Eq (Data.Stuck_Span_Movement, 2, "stuck span 2");

      HW := Scenario_Reader.Scaled_Hardware (Data, Timing.Reference_Speed);
      Assert_Eq (HW.Barrier_Travel_Ms, 800, "scaled barrier_travel");
      Assert_Eq (HW.Span_Travel_Ms, 2_500, "scaled span_travel");
      Assert_Eq (HW.Stuck_Barrier_Movement, 0, "scaled stuck barrier");
      Assert_Eq (HW.Stuck_Span_Movement, 2, "scaled stuck span");
   end Test_Parameters_And_Late_Travel;

   --  Verifies: TEST.md section 3.1
   procedure Test_Traffic_And_Turn_Back
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      Data : Scenario_Reader.Scenario := Scenario_Reader.Default_Scenario;
   begin
      Feed_OK ("car 1 at 0", Data);
      Feed_OK ("boat 1 at 10000 # arrives", Data);
      Feed_OK ("boat 2 at 30000 turns back at 42000 # gives up", Data);
      Feed_OK ("car 2 at 25000", Data);

      Assert_Eq (Data.Num_Cars, 2, "2 cars");
      Assert_Eq (Data.Num_Boats, 2, "2 boats");

      Assert_Eq (Data.Cars (1).Id, 1, "car 1 id");
      Assert_Eq (Data.Cars (1).Arrive_Ms, 0, "car 1 arrive");
      Assert_Eq (Data.Cars (1).File_Order, 1, "car 1 order");

      Assert_Eq (Data.Cars (2).Id, 2, "car 2 id");
      Assert_Eq (Data.Cars (2).Arrive_Ms, 25_000, "car 2 arrive");
      Assert_Eq (Data.Cars (2).File_Order, 4, "car 2 order");

      Assert_Eq (Data.Boats (1).Id, 1, "boat 1 id");
      Assert_Eq (Data.Boats (1).Arrive_Ms, 10_000, "boat 1 arrive");
      Assert (not Data.Boats (1).Has_Turn_Back, "boat 1 no turn back");
      Assert_Eq (Data.Boats (1).File_Order, 2, "boat 1 order");

      Assert_Eq (Data.Boats (2).Id, 2, "boat 2 id");
      Assert_Eq (Data.Boats (2).Arrive_Ms, 30_000, "boat 2 arrive");
      Assert (Data.Boats (2).Has_Turn_Back, "boat 2 has turn back");
      Assert_Eq (Data.Boats (2).Turn_Back_Ms, 42_000, "boat 2 turn back ms");
      Assert_Eq (Data.Boats (2).File_Order, 3, "boat 2 order");

      Assert_Eq (Data.Last_Timestamp_Ms, 42_000, "last timestamp includes turn back");
   end Test_Traffic_And_Turn_Back;

   --  Verifies: TEST.md section 3.1
   procedure Test_Malformed_Lines
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      Data : Scenario_Reader.Scenario;
      OK   : Boolean;
   begin
      Feed_Bad ("unknown_param = 100");
      Feed_Bad ("car_cross =");
      Feed_Bad ("= 5000");
      Feed_Bad ("car_cross = abc");
      Feed_Bad ("car_cross = -100");
      Feed_Bad ("barrier_travel = 0");
      Feed_Bad ("span_travel = 0");
      Feed_Bad ("stuck = barriers 0");
      Feed_Bad ("stuck = span 0");
      Feed_Bad ("stuck = motor 1");
      Feed_Bad ("stuck = span");
      Feed_Bad ("stuck = span 1 extra");
      Feed_Bad ("car 0 at 100");
      Feed_Bad ("car 1 in 100");
      Feed_Bad ("car 1 at");
      Feed_Bad ("car 1 at 100 extra");
      Feed_Bad ("boat 1 at 100 turns back at 50");
      Feed_Bad ("boat 1 at 100 turns around at 200");
      Feed_Bad ("boat 1 at 100 turns back at 200 extra");
      Feed_Bad ("truck 1 at 0");

      Scenario_Reader.Read_File ("../scenarios/does_not_exist.txt", Data, OK);
      Assert (not OK, "missing file must return OK = False");
   end Test_Malformed_Lines;

   --  Verifies: TEST.md section 3.1, S1, S18, S19, S20
   procedure Test_Read_Real_Scenario_Files
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      Data : Scenario_Reader.Scenario;
      OK   : Boolean;
   begin
      Scenario_Reader.Read_File ("../scenarios/s1_main.txt", Data, OK);
      Assert (OK, "s1_main.txt parses cleanly");
      Assert_Eq (Data.Car_Cross_Ms, 5_000, "s1 car_cross");
      Assert_Eq (Data.Boat_Enter_Ms, 5_000, "s1 boat_enter");
      Assert_Eq (Data.Boat_Pass_Ms, 10_000, "s1 boat_pass");
      Assert_Eq (Data.Num_Cars, 1, "s1 1 car");
      Assert_Eq (Data.Num_Boats, 1, "s1 1 boat");
      Assert_Eq (Data.Last_Timestamp_Ms, 10_000, "s1 last timestamp");

      Scenario_Reader.Read_File
        ("../scenarios/s18_late_barriers_confirm.txt", Data, OK);
      Assert (OK, "s18 parses cleanly");
      Assert_Eq (Data.Barrier_Travel_Ms, 8_000, "s18 barrier_travel");

      Scenario_Reader.Read_File
        ("../scenarios/s19_late_span_confirm.txt", Data, OK);
      Assert (OK, "s19 parses cleanly");
      Assert_Eq (Data.Span_Travel_Ms, 25_000, "s19 span_travel");

      Scenario_Reader.Read_File
        ("../scenarios/s20_combined_stress.txt", Data, OK);
      Assert (OK, "s20 parses cleanly");
      Assert_Eq (Data.Car_Cross_Ms, 10_000, "s20 car_cross");
      Assert_Eq (Data.Boat_Enter_Ms, 8_000, "s20 boat_enter");
      Assert_Eq (Data.Num_Cars, 4, "s20 4 cars");
      Assert_Eq (Data.Num_Boats, 5, "s20 5 boats");
      Assert_Eq (Data.Last_Timestamp_Ms, 217_000, "s20 last timestamp");
   end Test_Read_Real_Scenario_Files;

   --  Verifies: TEST.md section 3.1
   procedure Test_Classify_Directives
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      use Scenario_Reader;

      procedure Expect (Line : String; Kind : Directive_Kind) is
      begin
         Assert (Classify (Line).Kind = Kind,
                 "Classify (""" & Line & """) = " & Kind'Image);
      end Expect;

      P : Parsed_Line;
   begin
      Expect ("", Blank);
      Expect ("  # car 1 at 0", Blank);
      Expect ("car_cross=7000", Car_Cross_Line);
      Expect ("boat_enter = 1", Boat_Enter_Line);
      Expect ("boat_pass = 2", Boat_Pass_Line);
      Expect ("barrier_travel = 8000", Barrier_Travel_Line);
      Expect ("span_travel = 25000", Span_Travel_Line);
      Expect ("stuck = barriers 1", Stuck_Barriers_Line);
      Expect ("stuck = span 2 # first lowering", Stuck_Span_Line);
      Expect ("car 1 at 0", Car_Line);
      Expect ("boat 2 at 30000", Boat_Line);
      Expect ("boat 2 at 30000 turns back at 40000", Boat_Turn_Back_Line);
      Expect ("car 1 at 0 = 5", Malformed);
      Expect ("car 1 at 0 turns back at 5", Malformed);

      P := Classify ("  boat 7 at 012 turns back at 40000  # late");
      Assert_Eq (P.Id, 7, "boat id");
      Assert_Eq (P.At_Ms, 12, "leading zeros allowed");
      Assert_Eq (P.Turn_Back_Ms, 40_000, "turn back ms");
   end Test_Classify_Directives;

   --  Verifies: TEST.md section 3.1
   procedure Test_Full_Scenario_Rejects_Traffic
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      use type Scenario_Reader.Scenario;
      Data   : Scenario_Reader.Scenario := Scenario_Reader.Default_Scenario;
      Before : Scenario_Reader.Scenario;
      OK     : Boolean;
   begin
      for I in 1 .. Scenario_Reader.Max_Cars loop
         Feed_OK ("car 1 at 0", Data);
      end loop;
      Before := Data;
      Scenario_Reader.Parse_Line ("car 1 at 0", Data, OK);
      Assert (not OK, "a car beyond Max_Cars is rejected");
      Assert (Data = Before, "a rejected car leaves the scenario unchanged");
      Feed_OK ("boat 1 at 0", Data);
   end Test_Full_Scenario_Rejects_Traffic;

   overriding procedure Register_Tests (T : in out Test_Case) is
      use AUnit.Test_Cases.Registration;
   begin
      Register_Routine
        (T, Test_Defaults_And_Comments'Access,
         "Default values, blank lines, and # comments");
      Register_Routine
        (T, Test_Parameters_And_Late_Travel'Access,
         "Parameters, stuck, and barrier/span travel > timeout (S18, S19)");
      Register_Routine
        (T, Test_Traffic_And_Turn_Back'Access,
         "Car and boat directives, turn-back, and order");
      Register_Routine
        (T, Test_Malformed_Lines'Access,
         "Malformed scenario lines and missing files rejected cleanly");
      Register_Routine
        (T, Test_Read_Real_Scenario_Files'Access,
         "Real scenario files (S1, S18, S19, S20) parse cleanly");
      Register_Routine
        (T, Test_Classify_Directives'Access,
         "Classify recognizes each TEST.md section 3.1 directive");
      Register_Routine
        (T, Test_Full_Scenario_Rejects_Traffic'Access,
         "A car beyond Max_Cars is rejected, scenario unchanged");
   end Register_Tests;

   overriding function Name (T : Test_Case) return AUnit.Message_String is
      pragma Unreferenced (T);
   begin
      return AUnit.Format ("Scenario_Reader unit tests");
   end Name;

end Scenario_Reader_Tests;
