pragma Ada_2022;
with Bridge;
with Messages;

package body Environment with SPARK_Mode is

   use type Ada.Real_Time.Time;
   use type Ada.Real_Time.Time_Span;
   use type Messages.Road_Reply;
   use type Messages.River_Reply;

   Max_Us : constant Long_Long_Integer := 1_000_000_000_000;
   subtype Us_Time is Long_Long_Integer range 0 .. Max_Us;

   --  A scaled scenario duration: at most Max_Scenario_Ms milliseconds.
   subtype Scenario_Us is Us_Time range
     0 .. Long_Long_Integer (Scenario_Reader.Max_Scenario_Ms) * 1_000;

   type Light_View is (Light_Green, Light_Red);
   type Signal_View is (Signal_Red, Signal_Green);

   type Car_State is
     (Car_Scheduled,
      Car_At_Light,
      Car_In_Flight,
      Car_Crossing,
      Car_Done);

   type Boat_State is
     (Boat_Scheduled,
      Boat_At_Approach,
      Boat_Pass_In_Flight,
      Boat_In_Channel,
      Boat_Done);

   subtype Approach_Seq_Type is Natural range 0 .. Scenario_Reader.Max_Boats;

   type Car_Runtime is record
      State        : Car_State                    := Car_Done;
      Arrive_Us    : Us_Time                      := 0;
      Leave_Due_Us : Us_Time                      := 0;
      File_Order   : Scenario_Reader.Order_Number := 0;
   end record;

   type Boat_Runtime is record
      State             : Boat_State                   := Boat_Done;
      Arrive_Us         : Us_Time                      := 0;
      Turn_Back_Pending : Boolean                      := False;
      Turn_Back_Us      : Us_Time                      := 0;
      Pass_Planned      : Boolean                      := False;
      Pass_Due_Us       : Us_Time                      := 0;
      Leave_Due_Us      : Us_Time                      := 0;
      Approach_Seq      : Approach_Seq_Type            := 0;
      File_Order        : Scenario_Reader.Order_Number := 0;
   end record;

   type Car_Runtime_Array is
     array (Scenario_Reader.Car_Index) of Car_Runtime;
   type Boat_Runtime_Array is
     array (Scenario_Reader.Boat_Index) of Boat_Runtime;

   --  A bounded FIFO in-flight queue mapping anonymous hardware replies back
   --  to the oldest in-flight car or boat (TEST.md section 3.1): Items (1)
   --  is the oldest of Count indices.
   --  Implements: TEST.md section 3.1 (in-flight queues)
   generic
      Capacity : Positive;
   package Index_FIFOs is

      subtype Index is Positive range 1 .. Capacity;
      subtype Count_Type is Natural range 0 .. Capacity;
      type Index_Array is array (Index) of Index;

      type FIFO is record
         Items : Index_Array := [others => 1];
         Count : Count_Type  := 0;
      end record;

      function Element (Q : FIFO; P : Index) return Index is (Q.Items (P))
      with Pre => P <= Q.Count;

      function Distinct (Q : FIFO) return Boolean is
        (for all P in 1 .. Q.Count =>
           (for all R in P + 1 .. Q.Count => Q.Items (P) /= Q.Items (R)))
      with Ghost;

      --  Q with X appended after its newest element.
      function Pushed (Q : FIFO; X : Index) return FIFO is
        ((Items => (Q.Items with delta Q.Count + 1 => X),
          Count => Q.Count + 1))
      with Pre => Q.Count < Capacity;

      --  Q without its oldest element.
      function Popped (Q : FIFO) return FIFO is
        ((Items => [for P in Index =>
                      (if P < Capacity then Q.Items (P + 1) else 1)],
          Count => Q.Count - 1))
      with Pre => Q.Count > 0;

   end Index_FIFOs;

   package Car_FIFOs is new Index_FIFOs (Scenario_Reader.Max_Cars);
   package Boat_FIFOs is new Index_FIFOs (Scenario_Reader.Max_Boats);
   use type Car_FIFOs.FIFO;
   use type Boat_FIFOs.FIFO;

   function Scaled_Us
     (Ms    : Scenario_Reader.Scenario_Ms;
      Speed : Timing.Speed_Factor) return Scenario_Us
   is
      Real_Ms : constant Natural := Timing.Scale_Ms (Ms, Speed);
   begin
      return Long_Long_Integer (Real_Ms) * 1_000;
   end Scaled_Us;

   type Action_Kind is
     (Act_None,
      Act_Car_Arrive_Red,
      Act_Car_Enter,
      Act_Car_Leave,
      Act_Boat_Arrive,
      Act_Boat_Turn_Back,
      Act_Boat_Pass,
      Act_Boat_Leave);

   type Candidate_Action is record
      Kind       : Action_Kind                  := Act_None;
      Car_Idx    : Scenario_Reader.Car_Index    := 1;
      Boat_Idx   : Scenario_Reader.Boat_Index   := 1;
      Due_Us     : Us_Time                      := 0;
      File_Order : Scenario_Reader.Order_Number := 0;
      Priority   : Natural range 0 .. 2         := 2;
   end record;

   No_Action : constant Candidate_Action :=
     (Kind       => Act_None,
      Car_Idx    => 1,
      Boat_Idx   => 1,
      Due_Us     => 0,
      File_Order => 0,
      Priority   => 2);

   --  The earliest due action wins, tie-broken by scenario-file order, then
   --  by priority (TEST.md section 3.1).
   function Is_Better
     (Cand : Candidate_Action;
      Best : Candidate_Action) return Boolean
   is
     (Best.Kind = Act_None
      or else Cand.Due_Us < Best.Due_Us
      or else (Cand.Due_Us = Best.Due_Us
               and then Cand.File_Order < Best.File_Order)
      or else (Cand.Due_Us = Best.Due_Us
               and then Cand.File_Order = Best.File_Order
               and then Cand.Priority < Best.Priority))
   with Global => null;

   --  The environment's whole state: the run's scaled settings, its view of
   --  the road light and boat signal, every car and boat, and the two
   --  in-flight queues (TEST.md section 3.1).
   type Env_State is record
      Num_Cars             : Scenario_Reader.Car_Count  := 0;
      Num_Boats            : Scenario_Reader.Boat_Count := 0;
      Car_Cross_Us         : Scenario_Us                := 0;
      Boat_Enter_Us        : Scenario_Us                := 0;
      Boat_Pass_Us         : Scenario_Us                := 0;
      Quiet_Time_Us        : Us_Time                    := 0;
      Run_Limit_Deadline   : Us_Time                    := 0;
      Road_Light           : Light_View                 := Light_Green;
      Road_Light_Green_Us  : Timing.Elapsed_Us_Type     := 0;
      Boat_Signal          : Signal_View                := Signal_Red;
      Boat_Signal_Green_Us : Timing.Elapsed_Us_Type     := 0;
      Cars                 : Car_Runtime_Array          := [others => <>];
      Boats                : Boat_Runtime_Array         := [others => <>];
      Road_Inflight        : Car_FIFOs.FIFO;
      River_Inflight       : Boat_FIFOs.FIFO;
      Current_First_Boat   : Scenario_Reader.Boat_Count := 0;
      Became_First_Us      : Timing.Elapsed_Us_Type     := 0;
      Approach_Seq_Counter : Approach_Seq_Type          := 0;
      Last_Action_Us       : Timing.Elapsed_Us_Type     := 0;
   end record;

   --  What the step function decides on: a hardware reply, a tick (plan
   --  and pick the due action), a picked action that was sent, or an idle
   --  check for completion.
   type Input_Kind is
     (In_Road_Reply, In_River_Reply, In_Tick, In_Action_Done, In_Idle);

   type Env_Input (Kind : Input_Kind := In_Tick) is record
      case Kind is
         when In_Road_Reply =>
            Road        : Messages.Road_Reply;
         when In_River_Reply =>
            River       : Messages.River_Reply;
         when In_Tick =>
            null;
         when In_Action_Done =>
            Done        : Candidate_Action;
         when In_Idle =>
            Last_Log_Us : Timing.Elapsed_Us_Type;
      end case;
   end record;

   type Run_Outcome is (Running, Completed, Failed);

   type Decision is record
      Next    : Env_State;
      Action  : Candidate_Action := No_Action;
      Outcome : Run_Outcome      := Running;
   end record;

   --  A boat at the approach, waiting or with its Pass in flight.
   function In_Line (B : Boat_Runtime) return Boolean is
     (B.State in Boat_At_Approach | Boat_Pass_In_Flight);

   --  F is the first boat waiting: the oldest arrival still at the approach,
   --  the lowest index breaking a tie; 0 when no boat is at the approach.
   --  Implements: TEST.md section 3.1 (first boat waiting)
   function Is_First_Waiting
     (S : Env_State;
      F : Scenario_Reader.Boat_Count) return Boolean
   is
     (if F = 0 then
        (for all J in 1 .. S.Num_Boats => not In_Line (S.Boats (J)))
      else
        F <= S.Num_Boats
        and then In_Line (S.Boats (F))
        and then (for all J in 1 .. S.Num_Boats =>
                    (if In_Line (S.Boats (J)) then
                       S.Boats (F).Approach_Seq < S.Boats (J).Approach_Seq
                       or else (S.Boats (F).Approach_Seq =
                                  S.Boats (J).Approach_Seq
                                and then F <= J))));

   --  Ghost invariant: the road in-flight queue holds distinct cars, each
   --  with its Enter in flight, oldest first (TEST.md section 3.1).
   --  Implements: TEST.md section 3.1 (in-flight queues)
   function Inv_Road_Inflight (S : Env_State) return Boolean is
     ((for all P in 1 .. S.Road_Inflight.Count =>
         Car_FIFOs.Element (S.Road_Inflight, P) <= S.Num_Cars
         and then S.Cars (Car_FIFOs.Element (S.Road_Inflight, P)).State
                    = Car_In_Flight)
      and then Car_FIFOs.Distinct (S.Road_Inflight))
   with Ghost;

   --  Ghost invariant: the river in-flight queue holds distinct boats, each
   --  with its Pass in flight, oldest first (TEST.md section 3.1).
   --  Implements: TEST.md section 3.1 (in-flight queues)
   function Inv_River_Inflight (S : Env_State) return Boolean is
     ((for all P in 1 .. S.River_Inflight.Count =>
         Boat_FIFOs.Element (S.River_Inflight, P) <= S.Num_Boats
         and then S.Boats (Boat_FIFOs.Element (S.River_Inflight, P)).State
                    = Boat_Pass_In_Flight)
      and then Boat_FIFOs.Distinct (S.River_Inflight))
   with Ghost;

   --  Ghost invariant: at most one planned Pass, and only for the first
   --  boat waiting (TEST.md section 3.1).
   --  Implements: TEST.md section 3.1 (first boat waiting)
   function Inv_Pass_Plan (S : Env_State) return Boolean is
     (Is_First_Waiting (S, S.Current_First_Boat)
      and then (for all J in Scenario_Reader.Boat_Index =>
                  (if S.Boats (J).Pass_Planned then
                     J = S.Current_First_Boat
                     and then S.Boats (J).State = Boat_At_Approach)))
   with Ghost;

   function Env_Invariant (S : Env_State) return Boolean is
     (Inv_Road_Inflight (S)
      and then Inv_River_Inflight (S)
      and then Inv_Pass_Plan (S))
   with Ghost;

   --  A has the shape of an action picked on S: its car or boat is in the
   --  state the action leaves from.
   function Fits
     (S : Env_State;
      A : Candidate_Action) return Boolean
   is
     (case A.Kind is
        when Act_None => True,
        when Act_Car_Arrive_Red =>
          A.Car_Idx <= S.Num_Cars
          and then S.Cars (A.Car_Idx).State = Car_Scheduled,
        when Act_Car_Enter =>
          A.Car_Idx <= S.Num_Cars
          and then S.Cars (A.Car_Idx).State in Car_Scheduled | Car_At_Light,
        when Act_Car_Leave =>
          A.Car_Idx <= S.Num_Cars
          and then S.Cars (A.Car_Idx).State = Car_Crossing,
        when Act_Boat_Arrive =>
          A.Boat_Idx <= S.Num_Boats
          and then S.Boats (A.Boat_Idx).State = Boat_Scheduled,
        when Act_Boat_Turn_Back =>
          A.Boat_Idx <= S.Num_Boats
          and then S.Boats (A.Boat_Idx).State = Boat_At_Approach
          and then S.Boats (A.Boat_Idx).Turn_Back_Pending,
        when Act_Boat_Pass =>
          A.Boat_Idx <= S.Num_Boats
          and then S.Boats (A.Boat_Idx).State = Boat_At_Approach
          and then S.Boats (A.Boat_Idx).Pass_Planned,
        when Act_Boat_Leave =>
          A.Boat_Idx <= S.Num_Boats
          and then S.Boats (A.Boat_Idx).State = Boat_In_Channel);

   --  A fits S and its in-flight queue, if any, has room.
   function Is_Valid_Action
     (S : Env_State;
      A : Candidate_Action) return Boolean
   is
     (Fits (S, A)
      and then (case A.Kind is
                  when Act_Car_Enter =>
                    S.Road_Inflight.Count < Scenario_Reader.Max_Cars,
                  when Act_Boat_Pass =>
                    S.River_Inflight.Count < Scenario_Reader.Max_Boats,
                  when others => True));

   --  What car I does next, once due: Enter while the road light is Green,
   --  wait at the light while it is Red, Leave car_cross after Entered.
   --  Implements: AS1, C8, D21
   function Car_Candidate
     (S      : Env_State;
      I      : Scenario_Reader.Car_Index;
      Now_Us : Timing.Elapsed_Us_Type) return Candidate_Action
   is
     (case S.Cars (I).State is
        when Car_Scheduled =>
          (if S.Cars (I).Arrive_Us > Now_Us then No_Action
           elsif S.Road_Light = Light_Green then
             (Kind       => Act_Car_Enter,
              Car_Idx    => I,
              Boat_Idx   => 1,
              Due_Us     => S.Cars (I).Arrive_Us,
              File_Order => S.Cars (I).File_Order,
              Priority   => 1)
           else
             (Kind       => Act_Car_Arrive_Red,
              Car_Idx    => I,
              Boat_Idx   => 1,
              Due_Us     => S.Cars (I).Arrive_Us,
              File_Order => S.Cars (I).File_Order,
              Priority   => 0)),
        when Car_At_Light =>
          (if S.Road_Light = Light_Green then
             (Kind       => Act_Car_Enter,
              Car_Idx    => I,
              Boat_Idx   => 1,
              Due_Us     => S.Road_Light_Green_Us,
              File_Order => S.Cars (I).File_Order,
              Priority   => 1)
           else No_Action),
        when Car_Crossing =>
          (if S.Cars (I).Leave_Due_Us <= Now_Us then
             (Kind       => Act_Car_Leave,
              Car_Idx    => I,
              Boat_Idx   => 1,
              Due_Us     => S.Cars (I).Leave_Due_Us,
              File_Order => S.Cars (I).File_Order,
              Priority   => 1)
           else No_Action),
        when Car_In_Flight | Car_Done => No_Action);

   --  Boat J's TurnBack, once due while it is at the approach with no Pass
   --  in flight; it goes before a Pass due at the same time.
   --  Implements: AS9, TEST.md section 3.1 (turn-back)
   function Boat_Turn_Back_Candidate
     (S      : Env_State;
      J      : Scenario_Reader.Boat_Index;
      Now_Us : Timing.Elapsed_Us_Type) return Candidate_Action
   is
     (if S.Boats (J).State = Boat_At_Approach
        and then S.Boats (J).Turn_Back_Pending
        and then S.Boats (J).Turn_Back_Us <= Now_Us
      then
        (Kind       => Act_Boat_Turn_Back,
         Car_Idx    => 1,
         Boat_Idx   => J,
         Due_Us     => S.Boats (J).Turn_Back_Us,
         File_Order => S.Boats (J).File_Order,
         Priority   => 0)
      else No_Action);

   --  Boat J's other action, once due: Arrive, its planned Pass, or Leave
   --  boat_pass after Passed.
   --  Implements: AS2, AS8, TEST.md section 3.1 (first boat waiting)
   function Boat_Candidate
     (S      : Env_State;
      J      : Scenario_Reader.Boat_Index;
      Now_Us : Timing.Elapsed_Us_Type) return Candidate_Action
   is
     (case S.Boats (J).State is
        when Boat_Scheduled =>
          (if S.Boats (J).Arrive_Us <= Now_Us then
             (Kind       => Act_Boat_Arrive,
              Car_Idx    => 1,
              Boat_Idx   => J,
              Due_Us     => S.Boats (J).Arrive_Us,
              File_Order => S.Boats (J).File_Order,
              Priority   => 1)
           else No_Action),
        when Boat_At_Approach =>
          (if S.Boats (J).Pass_Planned
             and then S.Boats (J).Pass_Due_Us <= Now_Us
           then
             (Kind       => Act_Boat_Pass,
              Car_Idx    => 1,
              Boat_Idx   => J,
              Due_Us     => S.Boats (J).Pass_Due_Us,
              File_Order => S.Boats (J).File_Order,
              Priority   => 1)
           else No_Action),
        when Boat_In_Channel =>
          (if S.Boats (J).Leave_Due_Us <= Now_Us then
             (Kind       => Act_Boat_Leave,
              Car_Idx    => 1,
              Boat_Idx   => J,
              Due_Us     => S.Boats (J).Leave_Due_Us,
              File_Order => S.Boats (J).File_Order,
              Priority   => 1)
           else No_Action),
        when Boat_Pass_In_Flight | Boat_Done => No_Action);

   --  C is a due action that A must not lose to.
   function Beats (C, A : Candidate_Action) return Boolean is
     (C.Kind /= Act_None and then Is_Better (C, A));

   --  A is no action, or no due action beats it: the earliest due action,
   --  tie-broken by scenario-file order (TEST.md section 3.1).
   function Is_Earliest
     (S      : Env_State;
      Now_Us : Timing.Elapsed_Us_Type;
      A      : Candidate_Action) return Boolean
   is
     (A.Kind = Act_None
      or else
        ((for all I in 1 .. S.Num_Cars =>
            not Beats (Car_Candidate (S, I, Now_Us), A))
         and then (for all J in 1 .. S.Num_Boats =>
                     not Beats (Boat_Turn_Back_Candidate (S, J, Now_Us), A)
                     and then not Beats (Boat_Candidate (S, J, Now_Us), A))))
   with Ghost;

   --  The first boat waiting plans its Pass while it sees the boat signal
   --  Green and has none planned (D17).
   function Should_Plan_Pass (S : Env_State) return Boolean is
     (S.Boat_Signal = Signal_Green
      and then S.Current_First_Boat /= 0
      and then S.Current_First_Boat <= S.Num_Boats
      and then S.Boats (S.Current_First_Boat).State = Boat_At_Approach
      and then not S.Boats (S.Current_First_Boat).Pass_Planned);

   --  A car is planned while it is scheduled, in flight or crossing, or at
   --  a Green light; a boat while it is scheduled, in flight or in the
   --  channel, or at the approach with a Pass or TurnBack planned.
   function Car_Planned (S : Env_State; C : Car_Runtime) return Boolean is
     (C.State in Car_Scheduled | Car_In_Flight | Car_Crossing
      or else (C.State = Car_At_Light and then S.Road_Light = Light_Green));

   function Boat_Planned (B : Boat_Runtime) return Boolean is
     (B.State in Boat_Scheduled | Boat_Pass_In_Flight | Boat_In_Channel
      or else (B.State = Boat_At_Approach
               and then (B.Pass_Planned or else B.Turn_Back_Pending)));

   --  Clean completion: nothing planned, and QUIET_TIME since the later of
   --  the last log line and the last action (TEST.md section 3.1).
   --  Implements: TEST.md section 3.1 (ending and RUN_LIMIT)
   function Is_Quiet
     (S           : Env_State;
      Last_Log_Us : Timing.Elapsed_Us_Type;
      Now_Us      : Timing.Elapsed_Us_Type) return Boolean
   is
     ((for all I in 1 .. S.Num_Cars => not Car_Planned (S, S.Cars (I)))
      and then (for all J in 1 .. S.Num_Boats =>
                  not Boat_Planned (S.Boats (J)))
      and then Now_Us >=
                 Timing.Elapsed_Us_Type'Max (Last_Log_Us, S.Last_Action_Us)
      and then Now_Us
                 - Timing.Elapsed_Us_Type'Max (Last_Log_Us, S.Last_Action_Us)
               >= S.Quiet_Time_Us);

   function Initial
     (Data  : Scenario_Reader.Scenario;
      Speed : Timing.Speed_Factor) return Env_State
   with
     Global => null,
     Post   => Env_Invariant (Initial'Result)
   is
      S : Env_State;
   begin
      S.Num_Cars := Data.Num_Cars;
      S.Num_Boats := Data.Num_Boats;
      --  Scaled environment durations in real microseconds (TEST.md 3.4)
      S.Car_Cross_Us := Scaled_Us (Data.Car_Cross_Ms, Speed);
      S.Boat_Enter_Us := Scaled_Us (Data.Boat_Enter_Ms, Speed);
      S.Boat_Pass_Us := Scaled_Us (Data.Boat_Pass_Ms, Speed);
      S.Quiet_Time_Us :=
        Long_Long_Integer (Timing.Scale_Ms (Timing.QUIET_TIME, Speed)) * 1_000;
      S.Run_Limit_Deadline :=
        Scaled_Us (Data.Last_Timestamp_Ms, Speed)
        + Long_Long_Integer (Timing.Scale_Ms (Timing.RUN_LIMIT, Speed))
          * 1_000;

      --  Initial rest view (AS3): road light Green, boat signal Red.
      S.Road_Light := Light_Green;
      S.Boat_Signal := Signal_Red;

      for I in 1 .. Data.Num_Cars loop
         S.Cars (I) :=
           (State        => Car_Scheduled,
            Arrive_Us    => Scaled_Us (Data.Cars (I).Arrive_Ms, Speed),
            Leave_Due_Us => 0,
            File_Order   => Data.Cars (I).File_Order);
         pragma Loop_Invariant
           (S.Road_Inflight.Count = 0
            and then S.River_Inflight.Count = 0
            and then S.Current_First_Boat = 0
            and then S.Num_Boats = Data.Num_Boats
            and then (for all J in Scenario_Reader.Boat_Index =>
                        S.Boats (J).State = Boat_Done
                        and then not S.Boats (J).Pass_Planned));
      end loop;

      for J in 1 .. Data.Num_Boats loop
         S.Boats (J) :=
           (State             => Boat_Scheduled,
            Arrive_Us         => Scaled_Us (Data.Boats (J).Arrive_Ms, Speed),
            Turn_Back_Pending => Data.Boats (J).Has_Turn_Back,
            Turn_Back_Us      =>
              (if Data.Boats (J).Has_Turn_Back then
                  Scaled_Us (Data.Boats (J).Turn_Back_Ms, Speed)
               else
                  0),
            Pass_Planned      => False,
            Pass_Due_Us       => 0,
            Leave_Due_Us      => 0,
            Approach_Seq      => 0,
            File_Order        => Data.Boats (J).File_Order);
         pragma Loop_Invariant
           (S.Road_Inflight.Count = 0
            and then S.River_Inflight.Count = 0
            and then S.Current_First_Boat = 0
            and then S.Num_Boats = Data.Num_Boats
            and then (for all K in Scenario_Reader.Boat_Index =>
                        S.Boats (K).State in Boat_Scheduled | Boat_Done
                        and then not S.Boats (K).Pass_Planned));
      end loop;
      return S;
   end Initial;

   --  Recompute the first boat waiting after a boat joined or left the
   --  approach. Became_First_Us records when a boat becomes first; a Pass
   --  planned for a boat no longer first is cancelled (TEST.md section 3.1:
   --  D17, S17, S20, S21).
   procedure Update_First_Waiting
     (S      : in out Env_State;
      Now_Us : Timing.Elapsed_Us_Type)
   with
     Global => null,
     Pre    =>
       (for all J in Scenario_Reader.Boat_Index =>
          (if S.Boats (J).Pass_Planned then J = S.Current_First_Boat)),
     Post   =>
       Is_First_Waiting (S, S.Current_First_Boat)
       and then S = (S'Old with delta
                       Boats              => S.Boats,
                       Current_First_Boat => S.Current_First_Boat,
                       Became_First_Us    => S.Became_First_Us)
       and then (for all J in Scenario_Reader.Boat_Index =>
                   S.Boats (J) =
                     (S'Old.Boats (J) with delta
                        Pass_Planned => S.Boats (J).Pass_Planned)
                   and then (if S.Boats (J).Pass_Planned then
                               S'Old.Boats (J).Pass_Planned
                               and then J = S.Current_First_Boat))
       and then S.Became_First_Us =
                  (if S.Current_First_Boat /= S'Old.Current_First_Boat
                     and then S.Current_First_Boat /= 0
                   then Now_Us
                   else S'Old.Became_First_Us)
   is
      Best_Idx : Scenario_Reader.Boat_Count := 0;
      Best_Seq : Approach_Seq_Type := 0;
   begin
      for J in 1 .. S.Num_Boats loop
         if In_Line (S.Boats (J))
           and then (Best_Idx = 0 or else S.Boats (J).Approach_Seq < Best_Seq)
         then
            Best_Idx := J;
            Best_Seq := S.Boats (J).Approach_Seq;
         end if;
         pragma Loop_Invariant (Best_Idx <= J);
         pragma Loop_Invariant
           (if Best_Idx = 0 then
              (for all K in 1 .. J => not In_Line (S.Boats (K)))
            else
              In_Line (S.Boats (Best_Idx))
              and then Best_Seq = S.Boats (Best_Idx).Approach_Seq
              and then (for all K in 1 .. J =>
                          (if In_Line (S.Boats (K)) then
                             Best_Seq < S.Boats (K).Approach_Seq
                             or else (Best_Seq = S.Boats (K).Approach_Seq
                                      and then Best_Idx <= K))));
      end loop;

      if Best_Idx /= S.Current_First_Boat then
         if S.Current_First_Boat /= 0 then
            S.Boats (S.Current_First_Boat).Pass_Planned := False;
         end if;
         S.Current_First_Boat := Best_Idx;
         if Best_Idx /= 0 then
            S.Became_First_Us := Now_Us;
         end if;
      end if;
   end Update_First_Waiting;

   --  The earliest due action, tie-broken by scenario-file order; TurnBack
   --  before Pass at the exact same timestamp for one boat. An action whose
   --  in-flight queue is full is not picked.
   --  Implements: AS1, AS2, AS9, TEST.md section 3.1 (tie-break in scenario-file order)
   function Select_Action
     (S      : Env_State;
      Now_Us : Timing.Elapsed_Us_Type) return Candidate_Action
   with
     Global => null,
     Post   =>
       Is_Valid_Action (S, Select_Action'Result)
       and then Is_Earliest (S, Now_Us, Select_Action'Result)
   is
      Best : Candidate_Action := No_Action;

      procedure Consider (Cand : Candidate_Action)
      with
        Global => (In_Out => Best),
        Post   =>
          (if Beats (Cand, Best'Old) then Best = Cand else Best = Best'Old)
      is
      begin
         if Cand.Kind /= Act_None and then Is_Better (Cand, Best) then
            Best := Cand;
         end if;
      end Consider;

   begin
      for I in 1 .. S.Num_Cars loop
         Consider (Car_Candidate (S, I, Now_Us));
         pragma Loop_Invariant
           (Fits (S, Best)
            and then Best.Kind in Act_None
                                | Act_Car_Arrive_Red
                                | Act_Car_Enter
                                | Act_Car_Leave);
         pragma Loop_Invariant
           (for all I2 in 1 .. I =>
              not Beats (Car_Candidate (S, I2, Now_Us), Best));
      end loop;

      for J in 1 .. S.Num_Boats loop
         Consider (Boat_Turn_Back_Candidate (S, J, Now_Us));
         Consider (Boat_Candidate (S, J, Now_Us));
         pragma Loop_Invariant (Fits (S, Best));
         pragma Loop_Invariant
           (for all I2 in 1 .. S.Num_Cars =>
              not Beats (Car_Candidate (S, I2, Now_Us), Best));
         pragma Loop_Invariant
           (for all J2 in 1 .. J =>
              not Beats (Boat_Turn_Back_Candidate (S, J2, Now_Us), Best)
              and then not Beats (Boat_Candidate (S, J2, Now_Us), Best));
      end loop;

      --  A picked action whose in-flight queue is full does nothing this
      --  round.
      if (Best.Kind = Act_Car_Enter
          and then S.Road_Inflight.Count = Scenario_Reader.Max_Cars)
        or else (Best.Kind = Act_Boat_Pass
                 and then S.River_Inflight.Count = Scenario_Reader.Max_Boats)
      then
         Best := No_Action;
      end if;
      return Best;
   end Select_Action;

   --  The environment's decision function (TEST.md section 3.1): no I/O,
   --  queues or clock. Run does what it decides: it sends the picked action
   --  and, once sent, steps again with In_Action_Done.
   function Step
     (S      : Env_State;
      Input  : Env_Input;
      Now_Us : Timing.Elapsed_Us_Type) return Decision
   with
     Global         => null,
     Pre            =>
       Env_Invariant (S)
       and then (if Input.Kind = In_Action_Done then
                   Is_Valid_Action (S, Input.Done)),
     Post           =>
       Env_Invariant (Step'Result.Next)
       and then Is_Valid_Action (Step'Result.Next, Step'Result.Action),
     Contract_Cases =>
       --  Road light Green: a car at the light sends Enter (again, after
       --  Stopped) on this Green.
       --  Implements: AS1
       (Input.Kind = In_Road_Reply and then Input.Road = Messages.Green =>
          Step'Result.Next =
            (S with delta
               Road_Light          => Light_Green,
               Road_Light_Green_Us => Now_Us)
          and then Step'Result.Action = No_Action
          and then Step'Result.Outcome = Running,

        --  Road light Red: an arriving car waits at the light.
        --  Implements: AS1
        Input.Kind = In_Road_Reply and then Input.Road = Messages.Red =>
          Step'Result.Next = (S with delta Road_Light => Light_Red)
          and then Step'Result.Action = No_Action
          and then Step'Result.Outcome = Running,

        --  Entered: the oldest in-flight car is on the span; its Leave is
        --  due car_cross later.
        --  Implements: C8, D21
        Input.Kind = In_Road_Reply
        and then Input.Road = Messages.Entered
        and then S.Road_Inflight.Count > 0 =>
          (declare
             K : constant Scenario_Reader.Car_Index :=
               Car_FIFOs.Element (S.Road_Inflight, 1);
           begin
             Step'Result.Next =
               (S with delta
                  Road_Inflight => Car_FIFOs.Popped (S.Road_Inflight),
                  Cars          =>
                    (S.Cars with delta
                       K => (S.Cars (K) with delta
                               State        => Car_Crossing,
                               Leave_Due_Us => Now_Us + S.Car_Cross_Us)))
             and then Step'Result.Action = No_Action
             and then Step'Result.Outcome = Running),

        --  Stopped: the oldest in-flight car waits at the light and sends
        --  Enter again on the next Green.
        --  Implements: AS1
        Input.Kind = In_Road_Reply
        and then Input.Road = Messages.Stopped
        and then S.Road_Inflight.Count > 0 =>
          (declare
             K : constant Scenario_Reader.Car_Index :=
               Car_FIFOs.Element (S.Road_Inflight, 1);
           begin
             Step'Result.Next =
               (S with delta
                  Road_Inflight => Car_FIFOs.Popped (S.Road_Inflight),
                  Cars          =>
                    (S.Cars with delta
                       K => (S.Cars (K) with delta State => Car_At_Light)))
             and then Step'Result.Action = No_Action
             and then Step'Result.Outcome = Running),

        --  Boat signal Green: the first boat waiting may plan its Pass.
        --  Implements: TEST.md section 3.1 (first boat waiting)
        Input.Kind = In_River_Reply and then Input.River = Messages.Green =>
          Step'Result.Next =
            (S with delta
               Boat_Signal          => Signal_Green,
               Boat_Signal_Green_Us => Now_Us)
          and then Step'Result.Action = No_Action
          and then Step'Result.Outcome = Running,

        --  Boat signal Red: every planned Pass is cancelled; a Pass in
        --  flight is not recalled.
        --  Implements: AS2, TEST.md section 3.1 (planned Pass cancelled by Red)
        Input.Kind = In_River_Reply and then Input.River = Messages.Red =>
          Step'Result.Next =
            (S with delta
               Boat_Signal => Signal_Red,
               Boats       => Step'Result.Next.Boats)
          and then (for all J in Scenario_Reader.Boat_Index =>
                      Step'Result.Next.Boats (J) =
                        (S.Boats (J) with delta
                           Pass_Planned =>
                             S.Boats (J).Pass_Planned
                             and then J > S.Num_Boats))
          and then Step'Result.Action = No_Action
          and then Step'Result.Outcome = Running,

        --  Passed: the oldest in-flight boat is in the channel; its TurnBack
        --  is cancelled, its Leave is due boat_pass later, and the next boat
        --  at the approach is promoted to first waiting.
        --  Implements: AS2, AS8, D17, TEST.md section 3.1 (Passed)
        Input.Kind = In_River_Reply
        and then Input.River = Messages.Passed
        and then S.River_Inflight.Count > 0 =>
          (declare
             K : constant Scenario_Reader.Boat_Index :=
               Boat_FIFOs.Element (S.River_Inflight, 1);
           begin
             Step'Result.Next.Boats (K).State = Boat_In_Channel
             and then not Step'Result.Next.Boats (K).Pass_Planned
             and then not Step'Result.Next.Boats (K).Turn_Back_Pending
             and then Step'Result.Next.Boats (K).Leave_Due_Us =
                        Now_Us + S.Boat_Pass_Us
             and then Step'Result.Next.River_Inflight =
                        Boat_FIFOs.Popped (S.River_Inflight)
             and then Is_First_Waiting
                        (Step'Result.Next,
                         Step'Result.Next.Current_First_Boat)
             and then Step'Result.Next.Became_First_Us =
                        (if Step'Result.Next.Current_First_Boat
                              /= S.Current_First_Boat
                           and then Step'Result.Next.Current_First_Boat /= 0
                         then Now_Us
                         else S.Became_First_Us)
             and then Step'Result.Next.Cars = S.Cars
             and then Step'Result.Next.Road_Inflight = S.Road_Inflight
             and then Step'Result.Action = No_Action
             and then Step'Result.Outcome = Running),

        --  Stopped: the oldest in-flight boat stays at the approach and its
        --  TurnBack stays planned.
        --  Implements: E1, TEST.md section 3.1 (Stopped)
        Input.Kind = In_River_Reply
        and then Input.River = Messages.Stopped
        and then S.River_Inflight.Count > 0 =>
          (declare
             K : constant Scenario_Reader.Boat_Index :=
               Boat_FIFOs.Element (S.River_Inflight, 1);
           begin
             Step'Result.Next =
               (S with delta
                  River_Inflight => Boat_FIFOs.Popped (S.River_Inflight),
                  Boats          =>
                    (S.Boats with delta
                       K => (S.Boats (K) with delta
                               State        => Boat_At_Approach,
                               Pass_Planned => False)))
             and then Step'Result.Action = No_Action
             and then Step'Result.Outcome = Running),

        --  RUN_LIMIT after the last scenario timestamp: the run fails.
        --  Implements: TEST.md section 3.1 (ending and RUN_LIMIT)
        Input.Kind = In_Tick and then Now_Us >= S.Run_Limit_Deadline =>
          Step'Result.Action = No_Action
          and then Step'Result.Outcome = Failed,

        --  The first boat waiting plans its Pass boat_enter after the later
        --  of the signal turning Green and its becoming first; then the
        --  earliest due action is picked, tie-broken in scenario-file order.
        --  Implements: TEST.md section 3.1 (first boat waiting)
        Input.Kind = In_Tick
        and then Now_Us < S.Run_Limit_Deadline
        and then Should_Plan_Pass (S) =>
          (declare
             F : constant Scenario_Reader.Boat_Index := S.Current_First_Boat;
           begin
             Step'Result.Next =
               (S with delta
                  Boats =>
                    (S.Boats with delta
                       F => (S.Boats (F) with delta
                               Pass_Planned => True,
                               Pass_Due_Us  =>
                                 Timing.Elapsed_Us_Type'Max
                                   (S.Boat_Signal_Green_Us,
                                    S.Became_First_Us)
                                 + S.Boat_Enter_Us)))
             and then Is_Earliest
                        (Step'Result.Next, Now_Us, Step'Result.Action)
             and then Step'Result.Outcome = Running),

        --  The earliest due action is picked, tie-broken in scenario-file
        --  order.
        --  Implements: AS1, AS2, AS9, TEST.md section 3.1 (tie-break in scenario-file order)
        Input.Kind = In_Tick
        and then Now_Us < S.Run_Limit_Deadline
        and then not Should_Plan_Pass (S) =>
          Step'Result.Next = S
          and then Is_Earliest (S, Now_Us, Step'Result.Action)
          and then Step'Result.Outcome = Running,

        --  A car arriving at a Red light waits there; it sends nothing.
        --  Implements: AS1
        Input.Kind = In_Action_Done
        and then Input.Done.Kind = Act_Car_Arrive_Red =>
          Step'Result.Next =
            (S with delta
               Cars =>
                 (S.Cars with delta
                    Input.Done.Car_Idx =>
                      (S.Cars (Input.Done.Car_Idx) with delta
                         State => Car_At_Light)))
          and then Step'Result.Action = No_Action
          and then Step'Result.Outcome = Running,

        --  Enter sent at Green: the car joins the road in-flight queue.
        --  Implements: AS1
        Input.Kind = In_Action_Done
        and then Input.Done.Kind = Act_Car_Enter =>
          Step'Result.Next =
            (S with delta
               Road_Inflight  =>
                 Car_FIFOs.Pushed (S.Road_Inflight, Input.Done.Car_Idx),
               Cars           =>
                 (S.Cars with delta
                    Input.Done.Car_Idx =>
                      (S.Cars (Input.Done.Car_Idx) with delta
                         State => Car_In_Flight)),
               Last_Action_Us => Now_Us)
          and then Step'Result.Action = No_Action
          and then Step'Result.Outcome = Running,

        --  Leave sent: the car is done.
        --  Implements: C8, D21
        Input.Kind = In_Action_Done
        and then Input.Done.Kind = Act_Car_Leave =>
          Step'Result.Next =
            (S with delta
               Cars           =>
                 (S.Cars with delta
                    Input.Done.Car_Idx =>
                      (S.Cars (Input.Done.Car_Idx) with delta
                         State => Car_Done)),
               Last_Action_Us => Now_Us)
          and then Step'Result.Action = No_Action
          and then Step'Result.Outcome = Running,

        --  Arrive sent: the boat is at the approach, behind every boat
        --  already there.
        --  Implements: AS2, D17, TEST.md section 3.1 (first boat waiting)
        Input.Kind = In_Action_Done
        and then Input.Done.Kind = Act_Boat_Arrive =>
          Step'Result.Next.Boats (Input.Done.Boat_Idx).State =
            Boat_At_Approach
          and then Step'Result.Next.Approach_Seq_Counter =
                     Natural'Min (S.Approach_Seq_Counter + 1,
                                  Scenario_Reader.Max_Boats)
          and then Step'Result.Next.Boats (Input.Done.Boat_Idx).Approach_Seq
                     = Step'Result.Next.Approach_Seq_Counter
          and then Is_First_Waiting
                     (Step'Result.Next, Step'Result.Next.Current_First_Boat)
          and then Step'Result.Next.Became_First_Us =
                     (if Step'Result.Next.Current_First_Boat
                           /= S.Current_First_Boat
                        and then Step'Result.Next.Current_First_Boat /= 0
                      then Now_Us
                      else S.Became_First_Us)
          and then Step'Result.Next.Last_Action_Us = Now_Us
          and then Step'Result.Next.Cars = S.Cars
          and then Step'Result.Next.Road_Inflight = S.Road_Inflight
          and then Step'Result.Next.River_Inflight = S.River_Inflight
          and then Step'Result.Action = No_Action
          and then Step'Result.Outcome = Running,

        --  TurnBack sent: the boat is done and its planned Pass cancelled.
        --  Implements: AS9, TEST.md section 3.1 (turn-back cancels a planned Pass)
        Input.Kind = In_Action_Done
        and then Input.Done.Kind = Act_Boat_Turn_Back =>
          Step'Result.Next.Boats (Input.Done.Boat_Idx).State = Boat_Done
          and then not Step'Result.Next.Boats (Input.Done.Boat_Idx)
                         .Pass_Planned
          and then not Step'Result.Next.Boats (Input.Done.Boat_Idx)
                         .Turn_Back_Pending
          and then Is_First_Waiting
                     (Step'Result.Next, Step'Result.Next.Current_First_Boat)
          and then Step'Result.Next.Became_First_Us =
                     (if Step'Result.Next.Current_First_Boat
                           /= S.Current_First_Boat
                        and then Step'Result.Next.Current_First_Boat /= 0
                      then Now_Us
                      else S.Became_First_Us)
          and then Step'Result.Next.Last_Action_Us = Now_Us
          and then Step'Result.Next.Cars = S.Cars
          and then Step'Result.Next.Road_Inflight = S.Road_Inflight
          and then Step'Result.Next.River_Inflight = S.River_Inflight
          and then Step'Result.Action = No_Action
          and then Step'Result.Outcome = Running,

        --  Pass sent: the planned Pass is in flight, in the river in-flight
        --  queue.
        --  Implements: AS2, TEST.md section 3.1 (planned Pass)
        Input.Kind = In_Action_Done
        and then Input.Done.Kind = Act_Boat_Pass =>
          Step'Result.Next =
            (S with delta
               River_Inflight =>
                 Boat_FIFOs.Pushed (S.River_Inflight, Input.Done.Boat_Idx),
               Boats          =>
                 (S.Boats with delta
                    Input.Done.Boat_Idx =>
                      (S.Boats (Input.Done.Boat_Idx) with delta
                         State        => Boat_Pass_In_Flight,
                         Pass_Planned => False)),
               Last_Action_Us => Now_Us)
          and then Step'Result.Action = No_Action
          and then Step'Result.Outcome = Running,

        --  Leave sent: the boat is done.
        --  Implements: AS2, AS8
        Input.Kind = In_Action_Done
        and then Input.Done.Kind = Act_Boat_Leave =>
          Step'Result.Next =
            (S with delta
               Boats          =>
                 (S.Boats with delta
                    Input.Done.Boat_Idx =>
                      (S.Boats (Input.Done.Boat_Idx) with delta
                         State => Boat_Done)),
               Last_Action_Us => Now_Us)
          and then Step'Result.Action = No_Action
          and then Step'Result.Outcome = Running,

        --  Nothing planned and QUIET_TIME without a log line or an action:
        --  the run completes.
        --  Implements: TEST.md section 3.1 (ending and RUN_LIMIT)
        Input.Kind = In_Idle
        and then Is_Quiet (S, Input.Last_Log_Us, Now_Us) =>
          Step'Result.Next = S
          and then Step'Result.Action = No_Action
          and then Step'Result.Outcome = Completed,

        --  Every other input: state unchanged, nothing sent.
        others =>
          Step'Result.Next = S
          and then Step'Result.Action = No_Action
          and then Step'Result.Outcome = Running)
   is
      D : Decision := (Next => S, Action => No_Action, Outcome => Running);
      C : Scenario_Reader.Car_Index;
      B : Scenario_Reader.Boat_Index;
   begin
      case Input.Kind is
         when In_Road_Reply =>
            case Input.Road is
               when Messages.Green =>
                  D.Next.Road_Light := Light_Green;
                  D.Next.Road_Light_Green_Us := Now_Us;
               when Messages.Red =>
                  D.Next.Road_Light := Light_Red;
               when Messages.Entered =>
                  if S.Road_Inflight.Count > 0 then
                     C := Car_FIFOs.Element (S.Road_Inflight, 1);
                     D.Next.Road_Inflight := Car_FIFOs.Popped (S.Road_Inflight);
                     pragma Assert
                       (for all P in 1 .. D.Next.Road_Inflight.Count =>
                          Car_FIFOs.Element (D.Next.Road_Inflight, P) /= C);
                     D.Next.Cars (C).State := Car_Crossing;
                     D.Next.Cars (C).Leave_Due_Us := Now_Us + S.Car_Cross_Us;
                  end if;
               when Messages.Stopped =>
                  if S.Road_Inflight.Count > 0 then
                     C := Car_FIFOs.Element (S.Road_Inflight, 1);
                     D.Next.Road_Inflight := Car_FIFOs.Popped (S.Road_Inflight);
                     pragma Assert
                       (for all P in 1 .. D.Next.Road_Inflight.Count =>
                          Car_FIFOs.Element (D.Next.Road_Inflight, P) /= C);
                     D.Next.Cars (C).State := Car_At_Light;
                  end if;
            end case;

         when In_River_Reply =>
            case Input.River is
               when Messages.Green =>
                  D.Next.Boat_Signal := Signal_Green;
                  D.Next.Boat_Signal_Green_Us := Now_Us;
               when Messages.Red =>
                  D.Next.Boat_Signal := Signal_Red;
                  for J in 1 .. S.Num_Boats loop
                     D.Next.Boats (J).Pass_Planned := False;
                     pragma Loop_Invariant
                       (D.Next = (S with delta
                                    Boat_Signal => Signal_Red,
                                    Boats       => D.Next.Boats)
                        and then (for all K in Scenario_Reader.Boat_Index =>
                                    D.Next.Boats (K) =
                                      (S.Boats (K) with delta
                                         Pass_Planned =>
                                           S.Boats (K).Pass_Planned
                                           and then K > J)));
                  end loop;
               when Messages.Passed =>
                  if S.River_Inflight.Count > 0 then
                     B := Boat_FIFOs.Element (S.River_Inflight, 1);
                     D.Next.River_Inflight :=
                       Boat_FIFOs.Popped (S.River_Inflight);
                     D.Next.Boats (B).State := Boat_In_Channel;
                     D.Next.Boats (B).Pass_Planned := False;
                     D.Next.Boats (B).Turn_Back_Pending := False;
                     D.Next.Boats (B).Leave_Due_Us := Now_Us + S.Boat_Pass_Us;
                     Update_First_Waiting (D.Next, Now_Us);
                  end if;
               when Messages.Stopped =>
                  if S.River_Inflight.Count > 0 then
                     B := Boat_FIFOs.Element (S.River_Inflight, 1);
                     D.Next.River_Inflight :=
                       Boat_FIFOs.Popped (S.River_Inflight);
                     D.Next.Boats (B).State := Boat_At_Approach;
                     D.Next.Boats (B).Pass_Planned := False;
                  end if;
            end case;

         when In_Tick =>
            if Should_Plan_Pass (S) then
               B := S.Current_First_Boat;
               D.Next.Boats (B).Pass_Planned := True;
               D.Next.Boats (B).Pass_Due_Us :=
                 Timing.Elapsed_Us_Type'Max
                   (S.Boat_Signal_Green_Us, S.Became_First_Us)
                 + S.Boat_Enter_Us;
            end if;
            --  RUN_LIMIT hard cap after the last scenario timestamp.
            if Now_Us >= S.Run_Limit_Deadline then
               D.Outcome := Failed;
            else
               D.Action := Select_Action (D.Next, Now_Us);
            end if;

         when In_Action_Done =>
            case Input.Done.Kind is
               when Act_None =>
                  null;
               when Act_Car_Arrive_Red =>
                  D.Next.Cars (Input.Done.Car_Idx).State := Car_At_Light;
               when Act_Car_Enter =>
                  pragma Assert
                    (for all P in 1 .. S.Road_Inflight.Count =>
                       Car_FIFOs.Element (S.Road_Inflight, P)
                       /= Input.Done.Car_Idx);
                  D.Next.Road_Inflight :=
                    Car_FIFOs.Pushed (S.Road_Inflight, Input.Done.Car_Idx);
                  D.Next.Cars (Input.Done.Car_Idx).State := Car_In_Flight;
                  D.Next.Last_Action_Us := Now_Us;
               when Act_Car_Leave =>
                  D.Next.Cars (Input.Done.Car_Idx).State := Car_Done;
                  D.Next.Last_Action_Us := Now_Us;
               when Act_Boat_Arrive =>
                  if D.Next.Approach_Seq_Counter < Scenario_Reader.Max_Boats
                  then
                     D.Next.Approach_Seq_Counter :=
                       D.Next.Approach_Seq_Counter + 1;
                  end if;
                  D.Next.Boats (Input.Done.Boat_Idx).State := Boat_At_Approach;
                  D.Next.Boats (Input.Done.Boat_Idx).Approach_Seq :=
                    D.Next.Approach_Seq_Counter;
                  D.Next.Last_Action_Us := Now_Us;
                  Update_First_Waiting (D.Next, Now_Us);
               when Act_Boat_Turn_Back =>
                  D.Next.Boats (Input.Done.Boat_Idx).State := Boat_Done;
                  D.Next.Boats (Input.Done.Boat_Idx).Pass_Planned := False;
                  D.Next.Boats (Input.Done.Boat_Idx).Turn_Back_Pending :=
                    False;
                  D.Next.Last_Action_Us := Now_Us;
                  Update_First_Waiting (D.Next, Now_Us);
               when Act_Boat_Pass =>
                  pragma Assert
                    (for all P in 1 .. S.River_Inflight.Count =>
                       Boat_FIFOs.Element (S.River_Inflight, P)
                       /= Input.Done.Boat_Idx);
                  D.Next.River_Inflight :=
                    Boat_FIFOs.Pushed (S.River_Inflight, Input.Done.Boat_Idx);
                  D.Next.Boats (Input.Done.Boat_Idx).State :=
                    Boat_Pass_In_Flight;
                  D.Next.Boats (Input.Done.Boat_Idx).Pass_Planned := False;
                  D.Next.Last_Action_Us := Now_Us;
               when Act_Boat_Leave =>
                  D.Next.Boats (Input.Done.Boat_Idx).State := Boat_Done;
                  D.Next.Last_Action_Us := Now_Us;
            end case;

         when In_Idle =>
            if Is_Quiet (S, Input.Last_Log_Us, Now_Us) then
               D.Outcome := Completed;
            end if;
      end case;
      return D;
   end Step;

   procedure Run
     (Data       : Scenario_Reader.Scenario;
      Speed      : Timing.Speed_Factor;
      Start_Time : Ada.Real_Time.Time;
      OK         : out Boolean)
   is
      S           : Env_State := Initial (Data, Speed);
      D           : Decision;
      Now         : Ada.Real_Time.Time;
      Next_Poll   : Ada.Real_Time.Time := Start_Time;
      Now_Us      : Timing.Elapsed_Us_Type;
      Road_Rep    : Messages.Road_Reply;
      River_Rep   : Messages.River_Reply;
      Got_Reply   : Boolean;
      Sent        : Boolean;
      Did_Work    : Boolean;
      Last_Log_Us : Timing.Elapsed_Us_Type;
   begin
      loop
         pragma Loop_Invariant (Env_Invariant (S));
         Did_Work := False;

         --  1. Drain all already-queued road hardware replies before any send.
         loop
            pragma Loop_Invariant (Env_Invariant (S));
            Bridge.Try_Receive_Road_Reply (Road_Rep, Got_Reply);
            exit when not Got_Reply;
            Did_Work := True;
            Now := Ada.Real_Time.Clock;
            Now_Us := Timing.Elapsed_Microseconds (Start_Time, Now);
            S := Step (S, (Kind => In_Road_Reply, Road => Road_Rep), Now_Us)
                   .Next;
         end loop;

         --  2. Drain all already-queued river hardware replies before any send.
         loop
            pragma Loop_Invariant (Env_Invariant (S));
            Bridge.Try_Receive_River_Reply (River_Rep, Got_Reply);
            exit when not Got_Reply;
            Did_Work := True;
            Now := Ada.Real_Time.Clock;
            Now_Us := Timing.Elapsed_Microseconds (Start_Time, Now);
            S := Step
                   (S, (Kind => In_River_Reply, River => River_Rep), Now_Us)
                   .Next;
         end loop;

         --  3. Plan, check RUN_LIMIT, and pick the earliest due action.
         Now := Ada.Real_Time.Clock;
         Now_Us := Timing.Elapsed_Microseconds (Start_Time, Now);
         D := Step (S, (Kind => In_Tick), Now_Us);
         S := D.Next;
         if D.Outcome = Failed then
            OK := False;
            return;
         end if;

         --  4. Send the picked action (non-blocking); apply it once sent.
         case D.Action.Kind is
            when Act_None =>
               Sent := False;
            when Act_Car_Arrive_Red =>
               Sent := True;
            when Act_Car_Enter =>
               Bridge.Try_Send_Car_Enter (Sent);
            when Act_Car_Leave =>
               Bridge.Try_Send_Car_Leave (Sent);
            when Act_Boat_Arrive =>
               Bridge.Try_Send_Boat_Arrive (Sent);
            when Act_Boat_Turn_Back =>
               Bridge.Try_Send_Boat_Turn_Back (Sent);
            when Act_Boat_Pass =>
               Bridge.Try_Send_Boat_Pass (Sent);
            when Act_Boat_Leave =>
               Bridge.Try_Send_Boat_Leave (Sent);
         end case;
         if Sent then
            S := Step (S, (Kind => In_Action_Done, Done => D.Action), Now_Us)
                   .Next;
            Did_Work := True;
         end if;

         --  5. When idle, check clean QUIET_TIME completion, else sleep POLL.
         if not Did_Work then
            Last_Log_Us := Run_Context.Event_Log.Last_Log_Us;
            D :=
              Step (S, (Kind => In_Idle, Last_Log_Us => Last_Log_Us), Now_Us);
            if D.Outcome = Completed then
               OK := True;
               return;
            end if;

            Now := Ada.Real_Time.Clock;
            if Next_Poll < Now then
               Next_Poll := Now;
            end if;
            if Next_Poll <= Ada.Real_Time.Time_Last - Timing.Poll_Span then
               Next_Poll := Next_Poll + Timing.Poll_Span;
               delay until Next_Poll;
            else
               delay 0.002;
            end if;
         end if;
      end loop;
   end Run;

end Environment;
