pragma Ada_2022;
with Ada.Text_IO;
with SPARK.Big_Integers; use SPARK.Big_Integers;
with SPARK.Containers.Functional.Infinite_Sequences;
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

   ---------------------------------------------------------------------------
   --  Line syntax (TEST.md section 3.1). A scenario line is its code, up to
   --  the first '#', followed by an optional comment. These functions say
   --  what the parts of a well-formed line look like.
   ---------------------------------------------------------------------------

   function Is_Space (C : Character) return Boolean is
     (C = ' ' or else C = ASCII.HT or else C = ASCII.CR)
   with Global => null;

   function Is_Digit (C : Character) return Boolean is (C in '0' .. '9')
   with Global => null;

   --  The decimal value of S (S'First .. Last), saturated at Decimal_Cap so
   --  that it never overflows. Decimal_Cap is above every accepted number.
   Decimal_Cap : constant := 1_000_000_000_000;

   function Digits_Value (S : String; Last : Natural) return Long_Long_Integer
   is (if Last < S'First then 0
       else Long_Long_Integer'Min
              (Decimal_Cap,
               Digits_Value (S, Last - 1) * 10
               + Long_Long_Integer
                   (Character'Pos (S (Last)) - Character'Pos ('0'))))
   with
     Ghost,
     Global             => null,
     Pre                => Last <= S'Last
                           and then (for all I in S'First .. Last =>
                                       Is_Digit (S (I))),
     Post               => Digits_Value'Result in 0 .. Decimal_Cap,
     Subprogram_Variant => (Decreases => Last);

   --  S is a non-empty run of decimal digits whose value is V.
   function Is_Decimal (S : String; V : Natural) return Boolean is
     (S'Length > 0
      and then (for all I in S'Range => Is_Digit (S (I)))
      and then Digits_Value (S, S'Last) = Long_Long_Integer (V))
   with Ghost, Global => null;

   --  S (F .. L) is S without its leading and trailing spaces, and not empty.
   function Is_Trimmed (S : String; F, L : Natural) return Boolean is
     (F in S'Range
      and then L in F .. S'Last
      and then not Is_Space (S (F))
      and then not Is_Space (S (L))
      and then (for all I in S'Range =>
                  (if I < F or else I > L then Is_Space (S (I)))))
   with Ghost, Global => null;

   --  A word is a maximal run of non-space characters, at S (First .. Last).
   Max_Words : constant Positive := 9;

   type Word is record
      First : Positive := 1;
      Last  : Natural  := 0;
   end record;

   subtype Word_Index is Positive range 1 .. Max_Words;
   subtype Word_Count is Natural range 0 .. Max_Words;
   type Word_Array is array (Word_Index) of Word;

   --  W (1 .. N) are the words of S, in order: non-empty runs of non-space
   --  characters, separated by at least one space, with only spaces before
   --  the first, between two, and after the last.
   function Is_Words
     (S : String;
      W : Word_Array;
      N : Word_Count) return Boolean
   is ((for all K in 1 .. N =>
          W (K).First in S'Range
          and then W (K).Last in W (K).First .. S'Last
          and then (for all I in W (K).First .. W (K).Last =>
                      not Is_Space (S (I))))
       and then (for all K in 2 .. N => W (K).First - 1 > W (K - 1).Last)
       and then
         (if N = 0 then (for all I in S'Range => Is_Space (S (I)))
          else
            (for all I in S'First .. W (1).First - 1 => Is_Space (S (I)))
            and then (for all K in 2 .. N =>
                        (for all I in W (K - 1).Last + 1 .. W (K).First - 1 =>
                           Is_Space (S (I))))
            and then (for all I in S'Range =>
                        (if I > W (N).Last then Is_Space (S (I))))))
   with Ghost, Global => null;

   --  Word K of S is exactly Text.
   function Word_Is
     (S    : String;
      W    : Word_Array;
      K    : Word_Index;
      Text : String) return Boolean
   is (W (K).First in S'Range
       and then W (K).Last <= S'Last
       and then S (W (K).First .. W (K).Last) = Text)
   with Ghost, Global => null;

   --  Word K of S is the decimal number V.
   function Word_Value
     (S : String;
      W : Word_Array;
      K : Word_Index;
      V : Natural) return Boolean
   is (W (K).First in S'Range
       and then W (K).Last <= S'Last
       and then Is_Decimal (S (W (K).First .. W (K).Last), V))
   with Ghost, Global => null;

   --  Last is the last character of a non-empty Line's code: Line has no '#'
   --  up to Last, and a '#' just after it unless Last ends the line.
   function Is_Code_Last (Line : String; Last : Natural) return Boolean is
     (Last in Line'First - 1 .. Line'Last
      and then (for all I in Line'First .. Last => Line (I) /= '#')
      and then (if Last < Line'Last then Line (Last + 1) = '#'))
   with Ghost, Global => null, Pre => Line'Length > 0;

   ---------------------------------------------------------------------------
   --  Directives (TEST.md section 3.1)
   ---------------------------------------------------------------------------

   type Directive_Kind is
     (Blank,                --  empty, spaces only, or a comment only
      Car_Cross_Line,       --  car_cross = <ms>
      Boat_Enter_Line,      --  boat_enter = <ms>
      Boat_Pass_Line,       --  boat_pass = <ms>
      Barrier_Travel_Line,  --  barrier_travel = <ms>, ms >= 1
      Span_Travel_Line,     --  span_travel = <ms>, ms >= 1
      Stuck_Barriers_Line,  --  stuck = barriers <n>, n >= 1
      Stuck_Span_Line,      --  stuck = span <n>, n >= 1
      Car_Line,             --  car <id> at <ms>
      Boat_Line,            --  boat <id> at <ms>
      Boat_Turn_Back_Line,  --  boat <id> at <ms> turns back at <ms>
      Malformed);           --  anything else

   subtype Parameter_Kind is
     Directive_Kind range Car_Cross_Line .. Stuck_Span_Line;
   subtype Traffic_Kind is Directive_Kind range Car_Line .. Boat_Turn_Back_Line;

   --  The parameter name of each parameter directive.
   function Key_Text (Kind : Parameter_Kind) return String is
     (case Kind is
        when Car_Cross_Line      => "car_cross",
        when Boat_Enter_Line     => "boat_enter",
        when Boat_Pass_Line      => "boat_pass",
        when Barrier_Travel_Line => "barrier_travel",
        when Span_Travel_Line    => "span_travel",
        when Stuck_Barriers_Line
           | Stuck_Span_Line     => "stuck")
   with Global => null;

   --  One parsed line: its directive, its values, and where its parts are.
   type Parsed_Line is record
      Kind         : Directive_Kind       := Malformed;
      Value        : Scenario_Ms          := 0;  --  car_cross, boat_enter, boat_pass
      Travel_Ms    : Positive_Scenario_Ms := 1;  --  barrier_travel, span_travel
      Movement     : Positive_Scenario_Ms := 1;  --  stuck
      Id           : Traffic_Id           := 1;
      At_Ms        : Scenario_Ms          := 0;
      Turn_Back_Ms : Scenario_Ms          := 0;
      Code_Last    : Natural              := 0;  --  last character before '#'
      Eq_Pos       : Positive             := 1;  --  parameter: the first '='
      Key          : Word;                       --  parameter: trimmed name
      Val          : Word;                       --  parameter: trimmed value
      Words        : Word_Array;                 --  traffic and stuck: words
      Num_Words    : Word_Count           := 0;
   end record;

   --  What Classify's result says about the text of Line, for each kind.
   function Is_Parse_Of (Line : String; P : Parsed_Line) return Boolean is
     (if Line'Length = 0 then P.Kind = Blank
      else Is_Code_Last (Line, P.Code_Last)
      and then
        (case P.Kind is
           when Blank =>
             (for all I in Line'First .. P.Code_Last => Is_Space (Line (I))),

           when Parameter_Kind =>
             P.Eq_Pos in Line'First .. P.Code_Last
             and then P.Eq_Pos < P.Code_Last
             and then Line (P.Eq_Pos) = '='
             and then (for all I in Line'First .. P.Eq_Pos - 1 =>
                         Line (I) /= '=')
             and then Is_Trimmed
                        (Line (Line'First .. P.Eq_Pos - 1),
                         P.Key.First, P.Key.Last)
             and then Line (P.Key.First .. P.Key.Last) = Key_Text (P.Kind)
             and then Is_Trimmed
                        (Line (P.Eq_Pos + 1 .. P.Code_Last),
                         P.Val.First, P.Val.Last)
             and then
               (if P.Kind in Car_Cross_Line | Boat_Enter_Line | Boat_Pass_Line
                then
                  Is_Decimal (Line (P.Val.First .. P.Val.Last), P.Value)
                elsif P.Kind in Barrier_Travel_Line | Span_Travel_Line then
                  Is_Decimal (Line (P.Val.First .. P.Val.Last), P.Travel_Ms)
                else
                    P.Num_Words = 2
                    and then Is_Words
                               (Line (P.Val.First .. P.Val.Last),
                                P.Words, P.Num_Words)
                    and then Word_Is
                               (Line, P.Words, 1,
                                (if P.Kind = Stuck_Barriers_Line
                                 then "barriers" else "span"))
                    and then Word_Value (Line, P.Words, 2, P.Movement)),

           when Traffic_Kind =>
             (for all I in Line'First .. P.Code_Last => Line (I) /= '=')
             and then Is_Words
                        (Line (Line'First .. P.Code_Last),
                         P.Words, P.Num_Words)
             and then Word_Is
                        (Line, P.Words, 1,
                         (if P.Kind = Car_Line then "car" else "boat"))
             and then Word_Value (Line, P.Words, 2, P.Id)
             and then Word_Is (Line, P.Words, 3, "at")
             and then Word_Value (Line, P.Words, 4, P.At_Ms)
             and then
               (if P.Kind = Boat_Turn_Back_Line then
                  P.Num_Words = 8
                  and then Word_Is (Line, P.Words, 5, "turns")
                  and then Word_Is (Line, P.Words, 6, "back")
                  and then Word_Is (Line, P.Words, 7, "at")
                  and then Word_Value (Line, P.Words, 8, P.Turn_Back_Ms)
                  and then P.Turn_Back_Ms >= P.At_Ms
                else P.Num_Words = 4),

           when Malformed =>
             not (for all I in Line'First .. P.Code_Last =>
                    Is_Space (Line (I)))))
   with Ghost, Global => null;

   --  Recognize the directive on one line of a scenario file.
   --  Implements: TEST.md section 3.1 (scenario file syntax)
   function Classify (Line : String) return Parsed_Line
   with
     Global => null,
     Post   => Is_Parse_Of (Line, Classify'Result);

   ---------------------------------------------------------------------------
   --  Effect of each directive on the scenario (TEST.md section 3.1)
   ---------------------------------------------------------------------------

   --  A car or boat line needs a free slot; every other directive fits.
   function Has_Room (Data : Scenario; Kind : Directive_Kind) return Boolean
   is (case Kind is
         when Car_Line =>
           Data.Num_Cars < Max_Cars and then Data.Item_Count < Max_Order,
         when Boat_Line | Boat_Turn_Back_Line =>
           Data.Num_Boats < Max_Boats and then Data.Item_Count < Max_Order,
         when others => True)
   with Global => null;

   function Accepts (Data : Scenario; P : Parsed_Line) return Boolean is
     (P.Kind /= Malformed and then Has_Room (Data, P.Kind))
   with Global => null;

   --  `car <id> at <ms>`: the next car, in file order.
   --  Implements: TEST.md section 3.1 (car <id> at <ms>)
   function With_Car
     (Data  : Scenario;
      Id    : Traffic_Id;
      At_Ms : Scenario_Ms) return Scenario
   is ((Data with delta
          Cars              =>
            (Data.Cars with delta
               Data.Num_Cars + 1 =>
                 (Id         => Id,
                  Arrive_Ms  => At_Ms,
                  File_Order => Data.Item_Count + 1)),
          Num_Cars          => Data.Num_Cars + 1,
          Item_Count        => Data.Item_Count + 1,
          Last_Timestamp_Ms => Natural'Max (Data.Last_Timestamp_Ms, At_Ms)))
   with
     Global => null,
     Pre    => Has_Room (Data, Car_Line);

   --  `boat <id> at <ms>` and `boat <id> at <ms> turns back at <ms>`: the
   --  next boat, in file order.
   --  Implements: TEST.md section 3.1 (boat <id> at <ms> [turns back at <ms>])
   function With_Boat
     (Data          : Scenario;
      Id            : Traffic_Id;
      At_Ms         : Scenario_Ms;
      Has_Turn_Back : Boolean;
      Turn_Back_Ms  : Scenario_Ms) return Scenario
   is ((Data with delta
          Boats             =>
            (Data.Boats with delta
               Data.Num_Boats + 1 =>
                 (Id            => Id,
                  Arrive_Ms     => At_Ms,
                  Has_Turn_Back => Has_Turn_Back,
                  Turn_Back_Ms  => Turn_Back_Ms,
                  File_Order    => Data.Item_Count + 1)),
          Num_Boats         => Data.Num_Boats + 1,
          Item_Count        => Data.Item_Count + 1,
          Last_Timestamp_Ms =>
            Natural'Max
              (Data.Last_Timestamp_Ms,
               (if Has_Turn_Back then Turn_Back_Ms else At_Ms))))
   with
     Global => null,
     Pre    => Has_Room (Data, Boat_Line);

   --  The scenario after one parsed line; unchanged if the line is rejected.
   function Apply (Data : Scenario; P : Parsed_Line) return Scenario is
     (if not Accepts (Data, P) then Data
      else
        (case P.Kind is
           when Blank | Malformed   => Data,
           when Car_Cross_Line      =>
             (Data with delta Car_Cross_Ms => P.Value),
           when Boat_Enter_Line     =>
             (Data with delta Boat_Enter_Ms => P.Value),
           when Boat_Pass_Line      =>
             (Data with delta Boat_Pass_Ms => P.Value),
           when Barrier_Travel_Line =>
             (Data with delta Barrier_Travel_Ms => P.Travel_Ms),
           when Span_Travel_Line    =>
             (Data with delta Span_Travel_Ms => P.Travel_Ms),
           when Stuck_Barriers_Line =>
             (Data with delta
                Stuck_Barrier_Movement => P.Movement,
                Stuck_Span_Movement    => 0),
           when Stuck_Span_Line     =>
             (Data with delta
                Stuck_Barrier_Movement => 0,
                Stuck_Span_Movement    => P.Movement),
           when Car_Line            => With_Car (Data, P.Id, P.At_Ms),
           when Boat_Line           =>
             With_Boat (Data, P.Id, P.At_Ms, False, 0),
           when Boat_Turn_Back_Line =>
             With_Boat (Data, P.Id, P.At_Ms, True, P.Turn_Back_Ms)))
   with Global => null;

   --  Parse one line of a scenario file, updating Data in place.
   --  Rejects malformed directives cleanly with OK = False and Data unchanged.
   procedure Parse_Line
     (Line : String;
      Data : in out Scenario;
      OK   : out Boolean)
   with
     Global         => null,
     Post           => OK = Accepts (Data'Old, Classify (Line))
                       and then Data = Apply (Data'Old, Classify (Line)),
     Contract_Cases =>
       --  Implements: TEST.md section 3.1 (text after '#' is a comment)
       (Classify (Line).Kind = Blank =>
          OK and then Data = Data'Old,
        --  Implements: TEST.md section 3.1 (car_cross)
        Classify (Line).Kind = Car_Cross_Line =>
          OK
          and then Data =
                     (Data'Old with delta
                        Car_Cross_Ms => Classify (Line).Value),
        --  Implements: TEST.md section 3.1 (boat_enter)
        Classify (Line).Kind = Boat_Enter_Line =>
          OK
          and then Data =
                     (Data'Old with delta
                        Boat_Enter_Ms => Classify (Line).Value),
        --  Implements: TEST.md section 3.1 (boat_pass)
        Classify (Line).Kind = Boat_Pass_Line =>
          OK
          and then Data =
                     (Data'Old with delta
                        Boat_Pass_Ms => Classify (Line).Value),
        --  Implements: TEST.md section 3.1 (barrier_travel), P11, D14
        Classify (Line).Kind = Barrier_Travel_Line =>
          OK
          and then Data =
                     (Data'Old with delta
                        Barrier_Travel_Ms => Classify (Line).Travel_Ms),
        --  Implements: TEST.md section 3.1 (span_travel), P11, D14
        Classify (Line).Kind = Span_Travel_Line =>
          OK
          and then Data =
                     (Data'Old with delta
                        Span_Travel_Ms => Classify (Line).Travel_Ms),
        --  Implements: TEST.md section 3.1 (stuck = barriers <n>)
        Classify (Line).Kind = Stuck_Barriers_Line =>
          OK
          and then Data =
                     (Data'Old with delta
                        Stuck_Barrier_Movement => Classify (Line).Movement,
                        Stuck_Span_Movement    => 0),
        --  Implements: TEST.md section 3.1 (stuck = span <n>)
        Classify (Line).Kind = Stuck_Span_Line =>
          OK
          and then Data =
                     (Data'Old with delta
                        Stuck_Barrier_Movement => 0,
                        Stuck_Span_Movement    => Classify (Line).Movement),
        --  Implements: TEST.md section 3.1 (car <id> at <ms>)
        Classify (Line).Kind = Car_Line and then Has_Room (Data, Car_Line) =>
          OK
          and then Data =
                     With_Car
                       (Data'Old, Classify (Line).Id, Classify (Line).At_Ms),
        --  Implements: TEST.md section 3.1 (boat <id> at <ms>)
        Classify (Line).Kind = Boat_Line
        and then Has_Room (Data, Boat_Line) =>
          OK
          and then Data =
                     With_Boat
                       (Data'Old, Classify (Line).Id, Classify (Line).At_Ms,
                        False, 0),
        --  Implements: TEST.md section 3.1
        --  (boat <id> at <ms> turns back at <ms>)
        Classify (Line).Kind = Boat_Turn_Back_Line
        and then Has_Room (Data, Boat_Turn_Back_Line) =>
          OK
          and then Data =
                     With_Boat
                       (Data'Old, Classify (Line).Id, Classify (Line).At_Ms,
                        True, Classify (Line).Turn_Back_Ms),
        --  A car or boat beyond Max_Cars or Max_Boats is rejected.
        (Classify (Line).Kind in Traffic_Kind)
        and then not Has_Room (Data, Classify (Line).Kind) =>
          not OK and then Data = Data'Old,
        --  A malformed line is rejected.
        Classify (Line).Kind = Malformed =>
          not OK and then Data = Data'Old);

   ---------------------------------------------------------------------------
   --  Whole files
   ---------------------------------------------------------------------------

   package Line_Sequences is new SPARK.Containers.Functional.Infinite_Sequences
     (Element_Type => Parsed_Line);

   --  The lines Read_File parsed and accepted, in file order.
   Lines_Read : Line_Sequences.Sequence with Ghost => SPARKlib_Full;

   --  Default_Scenario with the first N lines of Lines applied in order.
   function Apply_All
     (Lines : Line_Sequences.Sequence;
      N     : Big_Natural) return Scenario
   is (if N = 0 then Default_Scenario
       else Apply (Apply_All (Lines, N - 1), Line_Sequences.Get (Lines, N)))
   with
     Ghost              => SPARKlib_Full,
     Global             => null,
     Pre                => N <= Line_Sequences.Length (Lines),
     Subprogram_Variant => (Decreases => N);

   --  Read and parse a complete scenario file using File_IO_Boundary.
   --  Implements: TEST.md section 3.1 (one item per line, in file order)
   procedure Read_File
     (Path : String;
      Data : out Scenario;
      OK   : out Boolean)
   with
     Global => (In_Out => Ada.Text_IO.File_System, Output => Lines_Read),
     Pre    => Path'Length > 0,
     Post   =>
       (SPARKlib_Full =>
          (if OK then
             Data =
               Apply_All (Lines_Read, Line_Sequences.Length (Lines_Read))));

   --  Scale scenario hardware settings (barrier_travel, span_travel, stuck)
   --  by Speed for Bridge.Start (TEST.md section 3.4): each travel time is
   --  the scenario time divided by Speed, as Timing.Scale_Ms does, and at
   --  least 1 ms; the stuck movement is unchanged.
   --  Implements: TEST.md section 3.1 (barrier_travel, span_travel, stuck), D9
   function Scaled_Hardware
     (Data  : Scenario;
      Speed : Timing.Speed_Factor) return Timing.Hardware_Config
   with
     Global => null,
     Post   =>
       Scaled_Hardware'Result.Barrier_Travel_Ms =
         Positive'Max (1, Timing.Scale_Ms (Data.Barrier_Travel_Ms, Speed))
       and then Scaled_Hardware'Result.Barrier_Travel_Ms =
                  Positive'Max (1, Data.Barrier_Travel_Ms / Speed)
       and then Scaled_Hardware'Result.Span_Travel_Ms =
                  Positive'Max (1, Timing.Scale_Ms (Data.Span_Travel_Ms, Speed))
       and then Scaled_Hardware'Result.Span_Travel_Ms =
                  Positive'Max (1, Data.Span_Travel_Ms / Speed)
       and then Scaled_Hardware'Result.Stuck_Barrier_Movement =
                  Data.Stuck_Barrier_Movement
       and then Scaled_Hardware'Result.Stuck_Span_Movement =
                  Data.Stuck_Span_Movement;

end Scenario_Reader;
