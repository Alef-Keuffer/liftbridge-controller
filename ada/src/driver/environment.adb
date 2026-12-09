pragma Ada_2022;
with Bridge;
with Messages;

package body Environment with SPARK_Mode is

   use type Ada.Real_Time.Time;
   use type Ada.Real_Time.Time_Span;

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

   --  Two bounded FIFO in-flight queues mapping anonymous hardware replies
   --  back to the oldest in-flight car or boat (TEST.md section 3.1).
   type Car_Index_Array is
     array (Scenario_Reader.Car_Index) of Scenario_Reader.Car_Index;

   type Car_FIFO is record
      Items : Car_Index_Array           := [others => 1];
      Head  : Scenario_Reader.Car_Index := 1;
      Count : Scenario_Reader.Car_Count := 0;
   end record;

   type Boat_Index_Array is
     array (Scenario_Reader.Boat_Index) of Scenario_Reader.Boat_Index;

   type Boat_FIFO is record
      Items : Boat_Index_Array           := [others => 1];
      Head  : Scenario_Reader.Boat_Index := 1;
      Count : Scenario_Reader.Boat_Count := 0;
   end record;

   procedure Push_Car
     (Q   : in out Car_FIFO;
      Idx : Scenario_Reader.Car_Index)
   with
     Global => null,
     Pre    => Q.Count < Scenario_Reader.Max_Cars
   is
      Offset : constant Natural := Q.Head - 1 + Q.Count;
      Pos    : constant Scenario_Reader.Car_Index :=
        (if Offset < Scenario_Reader.Max_Cars then
            Offset + 1
         else
            Offset - Scenario_Reader.Max_Cars + 1);
   begin
      Q.Items (Pos) := Idx;
      Q.Count := Q.Count + 1;
   end Push_Car;

   procedure Pop_Car
     (Q   : in out Car_FIFO;
      Idx : out Scenario_Reader.Car_Index)
   with
     Global => null,
     Pre    => Q.Count > 0
   is
   begin
      Idx := Q.Items (Q.Head);
      if Q.Head = Scenario_Reader.Max_Cars then
         Q.Head := 1;
      else
         Q.Head := Q.Head + 1;
      end if;
      Q.Count := Q.Count - 1;
   end Pop_Car;

   procedure Push_Boat
     (Q   : in out Boat_FIFO;
      Idx : Scenario_Reader.Boat_Index)
   with
     Global => null,
     Pre    => Q.Count < Scenario_Reader.Max_Boats
   is
      Offset : constant Natural := Q.Head - 1 + Q.Count;
      Pos    : constant Scenario_Reader.Boat_Index :=
        (if Offset < Scenario_Reader.Max_Boats then
            Offset + 1
         else
            Offset - Scenario_Reader.Max_Boats + 1);
   begin
      Q.Items (Pos) := Idx;
      Q.Count := Q.Count + 1;
   end Push_Boat;

   procedure Pop_Boat
     (Q   : in out Boat_FIFO;
      Idx : out Scenario_Reader.Boat_Index)
   with
     Global => null,
     Pre    => Q.Count > 0
   is
   begin
      Idx := Q.Items (Q.Head);
      if Q.Head = Scenario_Reader.Max_Boats then
         Q.Head := 1;
      else
         Q.Head := Q.Head + 1;
      end if;
      Q.Count := Q.Count - 1;
   end Pop_Boat;

   function Scaled_Us
     (Ms    : Scenario_Reader.Scenario_Ms;
      Speed : Timing.Speed_Factor) return Scenario_Us
   is
      Real_Ms : constant Natural := Timing.Scale_Ms (Ms, Speed);
   begin
      return Long_Long_Integer (Real_Ms) * 1_000;
   end Scaled_Us;

   --  Recompute the oldest arrival still at the approach (either waiting or
   --  with Pass in flight). Updates Became_First_Us when the front boat
   --  changes (TEST.md section 3.1: D17, S17, S20, S21).
   procedure Update_First_Waiting
     (Boats              : Boat_Runtime_Array;
      Num_Boats          : Scenario_Reader.Boat_Count;
      Now_Us             : Timing.Elapsed_Us_Type;
      Current_First_Boat : in out Scenario_Reader.Boat_Count;
      Became_First_Us    : in out Timing.Elapsed_Us_Type)
   with Global => null
   is
      Best_Idx : Scenario_Reader.Boat_Count := 0;
      Best_Seq : Approach_Seq_Type := 0;
   begin
      for J in 1 .. Num_Boats loop
         if Boats (J).State in Boat_At_Approach | Boat_Pass_In_Flight then
            if Best_Idx = 0 or else Boats (J).Approach_Seq < Best_Seq then
               Best_Idx := J;
               Best_Seq := Boats (J).Approach_Seq;
            end if;
         end if;
      end loop;

      if Best_Idx /= Current_First_Boat then
         Current_First_Boat := Best_Idx;
         if Best_Idx /= 0 then
            Became_First_Us := Now_Us;
         end if;
      end if;
   end Update_First_Waiting;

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
      Road_Inflight        : Car_FIFO;
      River_Inflight       : Boat_FIFO;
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

   function Initial
     (Data  : Scenario_Reader.Scenario;
      Speed : Timing.Speed_Factor) return Env_State
   with Global => null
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
      end loop;
      return S;
   end Initial;

   --  A road hardware reply: the road light, or the oldest in-flight car's
   --  Entered (schedule Leave after car_cross) or Stopped (wait at the light).
   procedure Apply_Road_Reply
     (S      : in out Env_State;
      Reply  : Messages.Road_Reply;
      Now_Us : Timing.Elapsed_Us_Type)
   with Global => null
   is
      C_Idx : Scenario_Reader.Car_Index;
   begin
      case Reply is
         when Messages.Green =>
            S.Road_Light := Light_Green;
            S.Road_Light_Green_Us := Now_Us;
         when Messages.Red =>
            S.Road_Light := Light_Red;
         when Messages.Entered =>
            if S.Road_Inflight.Count > 0 then
               Pop_Car (S.Road_Inflight, C_Idx);
               if C_Idx <= S.Num_Cars then
                  S.Cars (C_Idx).State := Car_Crossing;
                  S.Cars (C_Idx).Leave_Due_Us := Now_Us + S.Car_Cross_Us;
               end if;
            end if;
         when Messages.Stopped =>
            if S.Road_Inflight.Count > 0 then
               Pop_Car (S.Road_Inflight, C_Idx);
               if C_Idx <= S.Num_Cars then
                  S.Cars (C_Idx).State := Car_At_Light;
               end if;
            end if;
      end case;
   end Apply_Road_Reply;

   --  A river hardware reply: the boat signal (Red cancels every planned
   --  Pass), or the oldest in-flight boat's Passed (schedule Leave after
   --  boat_pass, promote the next boat) or Stopped (back to the approach).
   procedure Apply_River_Reply
     (S      : in out Env_State;
      Reply  : Messages.River_Reply;
      Now_Us : Timing.Elapsed_Us_Type)
   with Global => null
   is
      B_Idx : Scenario_Reader.Boat_Index;
   begin
      case Reply is
         when Messages.Green =>
            S.Boat_Signal := Signal_Green;
            S.Boat_Signal_Green_Us := Now_Us;
         when Messages.Red =>
            S.Boat_Signal := Signal_Red;
            for J in 1 .. S.Num_Boats loop
               S.Boats (J).Pass_Planned := False;
            end loop;
         when Messages.Passed =>
            if S.River_Inflight.Count > 0 then
               Pop_Boat (S.River_Inflight, B_Idx);
               if B_Idx <= S.Num_Boats then
                  S.Boats (B_Idx).State := Boat_In_Channel;
                  S.Boats (B_Idx).Pass_Planned := False;
                  S.Boats (B_Idx).Turn_Back_Pending := False;
                  S.Boats (B_Idx).Leave_Due_Us := Now_Us + S.Boat_Pass_Us;
                  Update_First_Waiting
                    (S.Boats, S.Num_Boats, Now_Us,
                     S.Current_First_Boat, S.Became_First_Us);
               end if;
            end if;
         when Messages.Stopped =>
            if S.River_Inflight.Count > 0 then
               Pop_Boat (S.River_Inflight, B_Idx);
               if B_Idx <= S.Num_Boats then
                  S.Boats (B_Idx).State := Boat_At_Approach;
                  S.Boats (B_Idx).Pass_Planned := False;
               end if;
            end if;
      end case;
   end Apply_River_Reply;

   --  Plan Pass for the first boat waiting if the boat signal is Green, at
   --  boat_enter after the later of Green and becoming first (D17).
   procedure Plan_Pass (S : in out Env_State)
   with Global => null
   is
      Base_Us : Timing.Elapsed_Us_Type;
   begin
      if S.Boat_Signal = Signal_Green
        and then S.Current_First_Boat /= 0
        and then S.Current_First_Boat <= S.Num_Boats
        and then S.Boats (S.Current_First_Boat).State = Boat_At_Approach
        and then not S.Boats (S.Current_First_Boat).Pass_Planned
      then
         Base_Us :=
           Timing.Elapsed_Us_Type'Max
             (S.Boat_Signal_Green_Us, S.Became_First_Us);
         S.Boats (S.Current_First_Boat).Pass_Planned := True;
         S.Boats (S.Current_First_Boat).Pass_Due_Us :=
           Base_Us + S.Boat_Enter_Us;
      end if;
   end Plan_Pass;

   --  The earliest due action, tie-broken by scenario order; TurnBack before
   --  Pass at the exact same timestamp for one boat. An action whose
   --  in-flight queue is full is not picked.
   function Select_Action
     (S      : Env_State;
      Now_Us : Timing.Elapsed_Us_Type) return Candidate_Action
   with Global => null
   is
      Best : Candidate_Action := No_Action;
      Cand : Candidate_Action;
   begin
      for I in 1 .. S.Num_Cars loop
         case S.Cars (I).State is
            when Car_Scheduled =>
               if S.Cars (I).Arrive_Us <= Now_Us then
                  if S.Road_Light = Light_Green then
                     Cand :=
                       (Kind       => Act_Car_Enter,
                        Car_Idx    => I,
                        Boat_Idx   => 1,
                        Due_Us     => S.Cars (I).Arrive_Us,
                        File_Order => S.Cars (I).File_Order,
                        Priority   => 1);
                  else
                     Cand :=
                       (Kind       => Act_Car_Arrive_Red,
                        Car_Idx    => I,
                        Boat_Idx   => 1,
                        Due_Us     => S.Cars (I).Arrive_Us,
                        File_Order => S.Cars (I).File_Order,
                        Priority   => 0);
                  end if;
                  if Is_Better (Cand, Best) then
                     Best := Cand;
                  end if;
               end if;
            when Car_At_Light =>
               if S.Road_Light = Light_Green then
                  Cand :=
                    (Kind       => Act_Car_Enter,
                     Car_Idx    => I,
                     Boat_Idx   => 1,
                     Due_Us     => S.Road_Light_Green_Us,
                     File_Order => S.Cars (I).File_Order,
                     Priority   => 1);
                  if Is_Better (Cand, Best) then
                     Best := Cand;
                  end if;
               end if;
            when Car_Crossing =>
               if S.Cars (I).Leave_Due_Us <= Now_Us then
                  Cand :=
                    (Kind       => Act_Car_Leave,
                     Car_Idx    => I,
                     Boat_Idx   => 1,
                     Due_Us     => S.Cars (I).Leave_Due_Us,
                     File_Order => S.Cars (I).File_Order,
                     Priority   => 1);
                  if Is_Better (Cand, Best) then
                     Best := Cand;
                  end if;
               end if;
            when Car_In_Flight | Car_Done =>
               null;
         end case;
      end loop;

      for J in 1 .. S.Num_Boats loop
         case S.Boats (J).State is
            when Boat_Scheduled =>
               if S.Boats (J).Arrive_Us <= Now_Us then
                  Cand :=
                    (Kind       => Act_Boat_Arrive,
                     Car_Idx    => 1,
                     Boat_Idx   => J,
                     Due_Us     => S.Boats (J).Arrive_Us,
                     File_Order => S.Boats (J).File_Order,
                     Priority   => 1);
                  if Is_Better (Cand, Best) then
                     Best := Cand;
                  end if;
               end if;
            when Boat_At_Approach =>
               if S.Boats (J).Turn_Back_Pending
                 and then S.Boats (J).Turn_Back_Us <= Now_Us
               then
                  Cand :=
                    (Kind       => Act_Boat_Turn_Back,
                     Car_Idx    => 1,
                     Boat_Idx   => J,
                     Due_Us     => S.Boats (J).Turn_Back_Us,
                     File_Order => S.Boats (J).File_Order,
                     Priority   => 0);
                  if Is_Better (Cand, Best) then
                     Best := Cand;
                  end if;
               end if;
               if S.Boats (J).Pass_Planned
                 and then S.Boats (J).Pass_Due_Us <= Now_Us
               then
                  Cand :=
                    (Kind       => Act_Boat_Pass,
                     Car_Idx    => 1,
                     Boat_Idx   => J,
                     Due_Us     => S.Boats (J).Pass_Due_Us,
                     File_Order => S.Boats (J).File_Order,
                     Priority   => 1);
                  if Is_Better (Cand, Best) then
                     Best := Cand;
                  end if;
               end if;
            when Boat_In_Channel =>
               if S.Boats (J).Leave_Due_Us <= Now_Us then
                  Cand :=
                    (Kind       => Act_Boat_Leave,
                     Car_Idx    => 1,
                     Boat_Idx   => J,
                     Due_Us     => S.Boats (J).Leave_Due_Us,
                     File_Order => S.Boats (J).File_Order,
                     Priority   => 1);
                  if Is_Better (Cand, Best) then
                     Best := Cand;
                  end if;
               end if;
            when Boat_Pass_In_Flight | Boat_Done =>
               null;
         end case;
      end loop;

      --  A picked action that cannot be done does nothing this round.
      case Best.Kind is
         when Act_None =>
            null;
         when Act_Car_Arrive_Red | Act_Car_Leave =>
            if Best.Car_Idx > S.Num_Cars then
               Best := No_Action;
            end if;
         when Act_Car_Enter =>
            if Best.Car_Idx > S.Num_Cars
              or else S.Road_Inflight.Count = Scenario_Reader.Max_Cars
            then
               Best := No_Action;
            end if;
         when Act_Boat_Arrive | Act_Boat_Turn_Back | Act_Boat_Leave =>
            if Best.Boat_Idx > S.Num_Boats then
               Best := No_Action;
            end if;
         when Act_Boat_Pass =>
            if Best.Boat_Idx > S.Num_Boats
              or else S.River_Inflight.Count = Scenario_Reader.Max_Boats
            then
               Best := No_Action;
            end if;
      end case;
      return Best;
   end Select_Action;

   --  The effect of an action once it was sent (or, for a car arriving at a
   --  Red light, once it was picked: it sends nothing).
   procedure Apply_Action
     (S      : in out Env_State;
      A      : Candidate_Action;
      Now_Us : Timing.Elapsed_Us_Type)
   with Global => null
   is
   begin
      case A.Kind is
         when Act_None =>
            null;
         when Act_Car_Arrive_Red =>
            if A.Car_Idx <= S.Num_Cars then
               S.Cars (A.Car_Idx).State := Car_At_Light;
            end if;
         when Act_Car_Enter =>
            if A.Car_Idx <= S.Num_Cars
              and then S.Road_Inflight.Count < Scenario_Reader.Max_Cars
            then
               Push_Car (S.Road_Inflight, A.Car_Idx);
               S.Cars (A.Car_Idx).State := Car_In_Flight;
               S.Last_Action_Us := Now_Us;
            end if;
         when Act_Car_Leave =>
            if A.Car_Idx <= S.Num_Cars then
               S.Cars (A.Car_Idx).State := Car_Done;
               S.Last_Action_Us := Now_Us;
            end if;
         when Act_Boat_Arrive =>
            if A.Boat_Idx <= S.Num_Boats then
               if S.Approach_Seq_Counter < Scenario_Reader.Max_Boats then
                  S.Approach_Seq_Counter := S.Approach_Seq_Counter + 1;
               end if;
               S.Boats (A.Boat_Idx).State := Boat_At_Approach;
               S.Boats (A.Boat_Idx).Approach_Seq := S.Approach_Seq_Counter;
               S.Last_Action_Us := Now_Us;
               Update_First_Waiting
                 (S.Boats, S.Num_Boats, Now_Us,
                  S.Current_First_Boat, S.Became_First_Us);
            end if;
         when Act_Boat_Turn_Back =>
            if A.Boat_Idx <= S.Num_Boats then
               S.Boats (A.Boat_Idx).State := Boat_Done;
               S.Boats (A.Boat_Idx).Pass_Planned := False;
               S.Boats (A.Boat_Idx).Turn_Back_Pending := False;
               S.Last_Action_Us := Now_Us;
               Update_First_Waiting
                 (S.Boats, S.Num_Boats, Now_Us,
                  S.Current_First_Boat, S.Became_First_Us);
            end if;
         when Act_Boat_Pass =>
            if A.Boat_Idx <= S.Num_Boats
              and then S.River_Inflight.Count < Scenario_Reader.Max_Boats
            then
               Push_Boat (S.River_Inflight, A.Boat_Idx);
               S.Boats (A.Boat_Idx).State := Boat_Pass_In_Flight;
               S.Boats (A.Boat_Idx).Pass_Planned := False;
               S.Last_Action_Us := Now_Us;
            end if;
         when Act_Boat_Leave =>
            if A.Boat_Idx <= S.Num_Boats then
               S.Boats (A.Boat_Idx).State := Boat_Done;
               S.Last_Action_Us := Now_Us;
            end if;
      end case;
   end Apply_Action;

   --  Clean completion: nothing planned, and QUIET_TIME since the last log
   --  line or the last action.
   function Is_Quiet
     (S           : Env_State;
      Last_Log_Us : Timing.Elapsed_Us_Type;
      Now_Us      : Timing.Elapsed_Us_Type) return Boolean
   with Global => null
   is
      Has_Planned      : Boolean := False;
      Last_Activity_Us : Timing.Elapsed_Us_Type;
   begin
      for I in 1 .. S.Num_Cars loop
         if S.Cars (I).State in Car_Scheduled | Car_In_Flight | Car_Crossing
           or else (S.Cars (I).State = Car_At_Light
                    and then S.Road_Light = Light_Green)
         then
            Has_Planned := True;
         end if;
      end loop;

      for J in 1 .. S.Num_Boats loop
         if S.Boats (J).State in Boat_Scheduled
                               | Boat_Pass_In_Flight
                               | Boat_In_Channel
           or else (S.Boats (J).State = Boat_At_Approach
                    and then (S.Boats (J).Pass_Planned
                              or else S.Boats (J).Turn_Back_Pending))
         then
            Has_Planned := True;
         end if;
      end loop;

      if Has_Planned then
         return False;
      end if;

      Last_Activity_Us :=
        Timing.Elapsed_Us_Type'Max (Last_Log_Us, S.Last_Action_Us);
      return Now_Us >= Last_Activity_Us
        and then Now_Us - Last_Activity_Us >= S.Quiet_Time_Us;
   end Is_Quiet;

   --  The environment's decision function (TEST.md section 3.1): no I/O,
   --  queues or clock. Run does what it decides.
   function Step
     (S      : Env_State;
      Input  : Env_Input;
      Now_Us : Timing.Elapsed_Us_Type) return Decision
   with Global => null
   is
      D : Decision := (Next => S, Action => No_Action, Outcome => Running);
   begin
      case Input.Kind is
         when In_Road_Reply =>
            Apply_Road_Reply (D.Next, Input.Road, Now_Us);
         when In_River_Reply =>
            Apply_River_Reply (D.Next, Input.River, Now_Us);
         when In_Tick =>
            Plan_Pass (D.Next);
            --  RUN_LIMIT hard cap after the last scenario timestamp.
            if Now_Us >= D.Next.Run_Limit_Deadline then
               D.Outcome := Failed;
            else
               D.Action := Select_Action (D.Next, Now_Us);
            end if;
         when In_Action_Done =>
            Apply_Action (D.Next, Input.Done, Now_Us);
         when In_Idle =>
            if Is_Quiet (D.Next, Input.Last_Log_Us, Now_Us) then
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
         Did_Work := False;

         --  1. Drain all already-queued road hardware replies before any send.
         loop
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
