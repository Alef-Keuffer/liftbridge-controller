pragma Ada_2022;
with Ada.Text_IO;
with Timing;

--  SPARK scenario-file parser for TEST.md section 3.1 directives.
--  Zero heap allocation; all collections are bounded static arrays.
--  Implements: D4, D9, D14, P11, AS1, AS2, AS3, AS4, AS5
package Scenario_Reader with SPARK_Mode is

   Max_Scenario_Ms : constant Positive := 10_000_000;
   subtype Scenario_Ms is Natural range 0 .. Max_Scenario_Ms;
   subtype Positive_Scenario_Ms is Positive range 1 .. Max_Scenario_Ms;

   Max_Id : constant Positive := 1_000_000;
   subtype Traffic_Id is Positive range 1 .. Max_Id;

   Max_Cars  : constant Positive := 128;
   Max_Boats : constant Positive := 128;
   Max_Order : constant Positive := Max_Cars + Max_Boats;

   subtype Car_Index is Positive range 1 .. Max_Cars;
   subtype Car_Count is Natural range 0 .. Max_Cars;
   subtype Boat_Index is Positive range 1 .. Max_Boats;
   subtype Boat_Count is Natural range 0 .. Max_Boats;
   subtype Order_Number is Natural range 0 .. Max_Order;

   type Car_Spec is record
      Id         : Traffic_Id   := 1;
      Arrive_Ms  : Scenario_Ms  := 0;
      File_Order : Order_Number := 0;
   end record;

   type Boat_Spec is record
      Id            : Traffic_Id   := 1;
      Arrive_Ms     : Scenario_Ms  := 0;
      Has_Turn_Back : Boolean      := False;
      Turn_Back_Ms  : Scenario_Ms  := 0;
      File_Order    : Order_Number := 0;
   end record;

   type Car_Array is array (Car_Index) of Car_Spec;
   type Boat_Array is array (Boat_Index) of Boat_Spec;

   type Scenario is record
      Car_Cross_Ms           : Scenario_Ms          := Timing.CAR_CROSS;
      Boat_Enter_Ms          : Scenario_Ms          := Timing.BOAT_ENTER;
      Boat_Pass_Ms           : Scenario_Ms          := Timing.BOAT_PASS;
      Barrier_Travel_Ms      : Positive_Scenario_Ms := Timing.BARRIER_TRAVEL;
      Span_Travel_Ms         : Positive_Scenario_Ms := Timing.SPAN_TRAVEL;
      Stuck_Barrier_Movement : Natural              := 0;
      Stuck_Span_Movement    : Natural              := 0;
      Cars                   : Car_Array            := [others => <>];
      Num_Cars               : Car_Count            := 0;
      Boats                  : Boat_Array           := [others => <>];
      Num_Boats              : Boat_Count           := 0;
      Item_Count             : Order_Number         := 0;
      Last_Timestamp_Ms      : Scenario_Ms          := 0;
   end record;

   function Default_Scenario return Scenario is
     (Car_Cross_Ms           => Timing.CAR_CROSS,
      Boat_Enter_Ms          => Timing.BOAT_ENTER,
      Boat_Pass_Ms           => Timing.BOAT_PASS,
      Barrier_Travel_Ms      => Timing.BARRIER_TRAVEL,
      Span_Travel_Ms         => Timing.SPAN_TRAVEL,
      Stuck_Barrier_Movement => 0,
      Stuck_Span_Movement    => 0,
      Cars                   => [others => <>],
      Num_Cars               => 0,
      Boats                  => [others => <>],
      Num_Boats              => 0,
      Item_Count             => 0,
      Last_Timestamp_Ms      => 0)
   with Global => null;

   --  Parse one line of a scenario file, updating Data in place.
   --  Rejects malformed directives cleanly with OK = False.
   procedure Parse_Line
     (Line : String;
      Data : in out Scenario;
      OK   : out Boolean)
   with Global => null;

   --  Read and parse a complete scenario file using File_IO_Boundary.
   procedure Read_File
     (Path : String;
      Data : out Scenario;
      OK   : out Boolean)
   with
     Global => (In_Out => Ada.Text_IO.File_System),
     Pre    => Path'Length > 0;

   --  Scale scenario hardware settings (barrier_travel, span_travel, stuck)
   --  by Speed for Bridge.Start (TEST.md section 3.4).
   function Scaled_Hardware
     (Data  : Scenario;
      Speed : Timing.Speed_Factor) return Timing.Hardware_Config
   with Global => null;

end Scenario_Reader;
