pragma Ada_2022;
with Bridge;
with Messages;

package body Environment with SPARK_Mode is

   use type Ada.Real_Time.Time;
   use type Ada.Real_Time.Time_Span;

   Max_Us : constant Long_Long_Integer := 1_000_000_000_000;
   subtype Us_Time is Long_Long_Integer range 0 .. Max_Us;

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
      Speed : Timing.Speed_Factor) return Us_Time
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

   procedure Run
     (Data       : Scenario_Reader.Scenario;
      Speed      : Timing.Speed_Factor;
      Start_Time : Ada.Real_Time.Time;
      OK         : out Boolean)
   is
      --  Scaled environment durations in real microseconds (TEST.md 3.4)
      Scaled_Car_Cross_Us  : constant Us_Time :=
        Scaled_Us (Data.Car_Cross_Ms, Speed);
      Scaled_Boat_Enter_Us : constant Us_Time :=
        Scaled_Us (Data.Boat_Enter_Ms, Speed);
      Scaled_Boat_Pass_Us  : constant Us_Time :=
        Scaled_Us (Data.Boat_Pass_Ms, Speed);
      Quiet_Time_Us        : constant Us_Time :=
        Long_Long_Integer (Timing.Scale_Ms (Timing.QUIET_TIME, Speed)) * 1_000;
      Run_Limit_Deadline   : constant Us_Time :=
        Scaled_Us (Data.Last_Timestamp_Ms, Speed)
        + Long_Long_Integer (Timing.Scale_Ms (Timing.RUN_LIMIT, Speed))
          * 1_000;

      --  Initial rest view (AS3): road light Green, boat signal Red.
      Road_Light           : Light_View := Light_Green;
      Road_Light_Green_Us  : Timing.Elapsed_Us_Type := 0;
      Boat_Signal          : Signal_View := Signal_Red;
      Boat_Signal_Green_Us : Timing.Elapsed_Us_Type := 0;

      Cars                 : Car_Runtime_Array := [others => <>];
      Boats                : Boat_Runtime_Array := [others => <>];
      Road_Inflight        : Car_FIFO;
      River_Inflight       : Boat_FIFO;
      Current_First_Boat   : Scenario_Reader.Boat_Count := 0;
      Became_First_Us      : Timing.Elapsed_Us_Type := 0;
      Approach_Seq_Counter : Approach_Seq_Type := 0;
      Last_Action_Us       : Timing.Elapsed_Us_Type := 0;

      Now                  : Ada.Real_Time.Time;
      Next_Poll            : Ada.Real_Time.Time := Start_Time;
      Now_Us               : Timing.Elapsed_Us_Type;
      Road_Rep             : Messages.Road_Reply;
      River_Rep            : Messages.River_Reply;
      Got_Reply            : Boolean;
      C_Idx                : Scenario_Reader.Car_Index;
      B_Idx                : Scenario_Reader.Boat_Index;
      Base_Us              : Timing.Elapsed_Us_Type;
      Best                 : Candidate_Action;
      Cand                 : Candidate_Action;
      Sent                 : Boolean;
      Did_Work             : Boolean;
      Has_Planned          : Boolean;
      Last_Log_Us          : Timing.Elapsed_Us_Type;
      Last_Activity_Us     : Timing.Elapsed_Us_Type;
   begin
      for I in 1 .. Data.Num_Cars loop
         Cars (I) :=
           (State        => Car_Scheduled,
            Arrive_Us    => Scaled_Us (Data.Cars (I).Arrive_Ms, Speed),
            Leave_Due_Us => 0,
            File_Order   => Data.Cars (I).File_Order);
      end loop;

      for J in 1 .. Data.Num_Boats loop
         Boats (J) :=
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

      loop
         Did_Work := False;

         --  1. Drain all already-queued road hardware replies before any send.
         loop
            Bridge.Try_Receive_Road_Reply (Road_Rep, Got_Reply);
            exit when not Got_Reply;
            Did_Work := True;
            Now := Ada.Real_Time.Clock;
            Now_Us := Timing.Elapsed_Microseconds (Start_Time, Now);
            case Road_Rep is
               when Messages.Green =>
                  Road_Light := Light_Green;
                  Road_Light_Green_Us := Now_Us;
               when Messages.Red =>
                  Road_Light := Light_Red;
               when Messages.Entered =>
                  if Road_Inflight.Count > 0 then
                     Pop_Car (Road_Inflight, C_Idx);
                     if C_Idx <= Data.Num_Cars then
                        Cars (C_Idx).State := Car_Crossing;
                        Cars (C_Idx).Leave_Due_Us :=
                          Now_Us + Scaled_Car_Cross_Us;
                     end if;
                  end if;
               when Messages.Stopped =>
                  if Road_Inflight.Count > 0 then
                     Pop_Car (Road_Inflight, C_Idx);
                     if C_Idx <= Data.Num_Cars then
                        Cars (C_Idx).State := Car_At_Light;
                     end if;
                  end if;
            end case;
         end loop;

         --  2. Drain all already-queued river hardware replies before any send.
         loop
            Bridge.Try_Receive_River_Reply (River_Rep, Got_Reply);
            exit when not Got_Reply;
            Did_Work := True;
            Now := Ada.Real_Time.Clock;
            Now_Us := Timing.Elapsed_Microseconds (Start_Time, Now);
            case River_Rep is
               when Messages.Green =>
                  Boat_Signal := Signal_Green;
                  Boat_Signal_Green_Us := Now_Us;
               when Messages.Red =>
                  Boat_Signal := Signal_Red;
                  for J in 1 .. Data.Num_Boats loop
                     Boats (J).Pass_Planned := False;
                  end loop;
               when Messages.Passed =>
                  if River_Inflight.Count > 0 then
                     Pop_Boat (River_Inflight, B_Idx);
                     if B_Idx <= Data.Num_Boats then
                        Boats (B_Idx).State := Boat_In_Channel;
                        Boats (B_Idx).Pass_Planned := False;
                        Boats (B_Idx).Turn_Back_Pending := False;
                        Boats (B_Idx).Leave_Due_Us :=
                          Now_Us + Scaled_Boat_Pass_Us;
                        Update_First_Waiting
                          (Boats, Data.Num_Boats, Now_Us,
                           Current_First_Boat, Became_First_Us);
                     end if;
                  end if;
               when Messages.Stopped =>
                  if River_Inflight.Count > 0 then
                     Pop_Boat (River_Inflight, B_Idx);
                     if B_Idx <= Data.Num_Boats then
                        Boats (B_Idx).State := Boat_At_Approach;
                        Boats (B_Idx).Pass_Planned := False;
                     end if;
                  end if;
            end case;
         end loop;

         --  3. Plan Pass for the first boat waiting if signal is Green.
         if Boat_Signal = Signal_Green
           and then Current_First_Boat /= 0
           and then Current_First_Boat <= Data.Num_Boats
           and then Boats (Current_First_Boat).State = Boat_At_Approach
           and then not Boats (Current_First_Boat).Pass_Planned
         then
            Base_Us :=
              Timing.Elapsed_Us_Type'Max
                (Boat_Signal_Green_Us, Became_First_Us);
            Boats (Current_First_Boat).Pass_Planned := True;
            Boats (Current_First_Boat).Pass_Due_Us :=
              Base_Us + Scaled_Boat_Enter_Us;
         end if;

         Now := Ada.Real_Time.Clock;
         Now_Us := Timing.Elapsed_Microseconds (Start_Time, Now);

         --  4. Enforce RUN_LIMIT hard cap after last scenario timestamp.
         if Now_Us >= Run_Limit_Deadline then
            OK := False;
            return;
         end if;

         --  5. Select the earliest due action (tie-broken by scenario order;
         --     TurnBack before Pass at the exact same timestamp for one boat).
         Best :=
           (Kind       => Act_None,
            Car_Idx    => 1,
            Boat_Idx   => 1,
            Due_Us     => 0,
            File_Order => 0,
            Priority   => 2);

         for I in 1 .. Data.Num_Cars loop
            case Cars (I).State is
               when Car_Scheduled =>
                  if Cars (I).Arrive_Us <= Now_Us then
                     if Road_Light = Light_Green then
                        Cand :=
                          (Kind       => Act_Car_Enter,
                           Car_Idx    => I,
                           Boat_Idx   => 1,
                           Due_Us     => Cars (I).Arrive_Us,
                           File_Order => Cars (I).File_Order,
                           Priority   => 1);
                     else
                        Cand :=
                          (Kind       => Act_Car_Arrive_Red,
                           Car_Idx    => I,
                           Boat_Idx   => 1,
                           Due_Us     => Cars (I).Arrive_Us,
                           File_Order => Cars (I).File_Order,
                           Priority   => 0);
                     end if;
                     if Is_Better (Cand, Best) then
                        Best := Cand;
                     end if;
                  end if;
               when Car_At_Light =>
                  if Road_Light = Light_Green then
                     Cand :=
                       (Kind       => Act_Car_Enter,
                        Car_Idx    => I,
                        Boat_Idx   => 1,
                        Due_Us     => Road_Light_Green_Us,
                        File_Order => Cars (I).File_Order,
                        Priority   => 1);
                     if Is_Better (Cand, Best) then
                        Best := Cand;
                     end if;
                  end if;
               when Car_Crossing =>
                  if Cars (I).Leave_Due_Us <= Now_Us then
                     Cand :=
                       (Kind       => Act_Car_Leave,
                        Car_Idx    => I,
                        Boat_Idx   => 1,
                        Due_Us     => Cars (I).Leave_Due_Us,
                        File_Order => Cars (I).File_Order,
                        Priority   => 1);
                     if Is_Better (Cand, Best) then
                        Best := Cand;
                     end if;
                  end if;
               when Car_In_Flight | Car_Done =>
                  null;
            end case;
         end loop;

         for J in 1 .. Data.Num_Boats loop
            case Boats (J).State is
               when Boat_Scheduled =>
                  if Boats (J).Arrive_Us <= Now_Us then
                     Cand :=
                       (Kind       => Act_Boat_Arrive,
                        Car_Idx    => 1,
                        Boat_Idx   => J,
                        Due_Us     => Boats (J).Arrive_Us,
                        File_Order => Boats (J).File_Order,
                        Priority   => 1);
                     if Is_Better (Cand, Best) then
                        Best := Cand;
                     end if;
                  end if;
               when Boat_At_Approach =>
                  if Boats (J).Turn_Back_Pending
                    and then Boats (J).Turn_Back_Us <= Now_Us
                  then
                     Cand :=
                       (Kind       => Act_Boat_Turn_Back,
                        Car_Idx    => 1,
                        Boat_Idx   => J,
                        Due_Us     => Boats (J).Turn_Back_Us,
                        File_Order => Boats (J).File_Order,
                        Priority   => 0);
                     if Is_Better (Cand, Best) then
                        Best := Cand;
                     end if;
                  end if;
                  if Boats (J).Pass_Planned
                    and then Boats (J).Pass_Due_Us <= Now_Us
                  then
                     Cand :=
                       (Kind       => Act_Boat_Pass,
                        Car_Idx    => 1,
                        Boat_Idx   => J,
                        Due_Us     => Boats (J).Pass_Due_Us,
                        File_Order => Boats (J).File_Order,
                        Priority   => 1);
                     if Is_Better (Cand, Best) then
                        Best := Cand;
                     end if;
                  end if;
               when Boat_In_Channel =>
                  if Boats (J).Leave_Due_Us <= Now_Us then
                     Cand :=
                       (Kind       => Act_Boat_Leave,
                        Car_Idx    => 1,
                        Boat_Idx   => J,
                        Due_Us     => Boats (J).Leave_Due_Us,
                        File_Order => Boats (J).File_Order,
                        Priority   => 1);
                     if Is_Better (Cand, Best) then
                        Best := Cand;
                     end if;
                  end if;
               when Boat_Pass_In_Flight | Boat_Done =>
                  null;
            end case;
         end loop;

         --  6. Dispatch the single selected action (non-blocking).
         case Best.Kind is
            when Act_None =>
               null;
            when Act_Car_Arrive_Red =>
               if Best.Car_Idx <= Data.Num_Cars then
                  Cars (Best.Car_Idx).State := Car_At_Light;
                  Did_Work := True;
               end if;
            when Act_Car_Enter =>
               if Best.Car_Idx <= Data.Num_Cars
                 and then Road_Inflight.Count < Scenario_Reader.Max_Cars
               then
                  Bridge.Try_Send_Car_Enter (Sent);
                  if Sent then
                     Push_Car (Road_Inflight, Best.Car_Idx);
                     Cars (Best.Car_Idx).State := Car_In_Flight;
                     Last_Action_Us := Now_Us;
                     Did_Work := True;
                  end if;
               end if;
            when Act_Car_Leave =>
               if Best.Car_Idx <= Data.Num_Cars then
                  Bridge.Try_Send_Car_Leave (Sent);
                  if Sent then
                     Cars (Best.Car_Idx).State := Car_Done;
                     Last_Action_Us := Now_Us;
                     Did_Work := True;
                  end if;
               end if;
            when Act_Boat_Arrive =>
               if Best.Boat_Idx <= Data.Num_Boats then
                  Bridge.Try_Send_Boat_Arrive (Sent);
                  if Sent then
                     if Approach_Seq_Counter < Scenario_Reader.Max_Boats then
                        Approach_Seq_Counter := Approach_Seq_Counter + 1;
                     end if;
                     Boats (Best.Boat_Idx).State := Boat_At_Approach;
                     Boats (Best.Boat_Idx).Approach_Seq :=
                       Approach_Seq_Counter;
                     Last_Action_Us := Now_Us;
                     Update_First_Waiting
                       (Boats, Data.Num_Boats, Now_Us,
                        Current_First_Boat, Became_First_Us);
                     Did_Work := True;
                  end if;
               end if;
            when Act_Boat_Turn_Back =>
               if Best.Boat_Idx <= Data.Num_Boats then
                  Bridge.Try_Send_Boat_Turn_Back (Sent);
                  if Sent then
                     Boats (Best.Boat_Idx).State := Boat_Done;
                     Boats (Best.Boat_Idx).Pass_Planned := False;
                     Boats (Best.Boat_Idx).Turn_Back_Pending := False;
                     Last_Action_Us := Now_Us;
                     Update_First_Waiting
                       (Boats, Data.Num_Boats, Now_Us,
                        Current_First_Boat, Became_First_Us);
                     Did_Work := True;
                  end if;
               end if;
            when Act_Boat_Pass =>
               if Best.Boat_Idx <= Data.Num_Boats
                 and then River_Inflight.Count < Scenario_Reader.Max_Boats
               then
                  Bridge.Try_Send_Boat_Pass (Sent);
                  if Sent then
                     Push_Boat (River_Inflight, Best.Boat_Idx);
                     Boats (Best.Boat_Idx).State := Boat_Pass_In_Flight;
                     Boats (Best.Boat_Idx).Pass_Planned := False;
                     Last_Action_Us := Now_Us;
                     Did_Work := True;
                  end if;
               end if;
            when Act_Boat_Leave =>
               if Best.Boat_Idx <= Data.Num_Boats then
                  Bridge.Try_Send_Boat_Leave (Sent);
                  if Sent then
                     Boats (Best.Boat_Idx).State := Boat_Done;
                     Last_Action_Us := Now_Us;
                     Did_Work := True;
                  end if;
               end if;
         end case;

         --  7. When idle, check clean QUIET_TIME completion, else sleep POLL.
         if not Did_Work then
            Has_Planned := False;
            for I in 1 .. Data.Num_Cars loop
               if Cars (I).State in Car_Scheduled
                                  | Car_In_Flight
                                  | Car_Crossing
                 or else (Cars (I).State = Car_At_Light
                          and then Road_Light = Light_Green)
               then
                  Has_Planned := True;
               end if;
            end loop;

            for J in 1 .. Data.Num_Boats loop
               if Boats (J).State in Boat_Scheduled
                                   | Boat_Pass_In_Flight
                                   | Boat_In_Channel
                 or else (Boats (J).State = Boat_At_Approach
                          and then (Boats (J).Pass_Planned
                                    or else Boats (J).Turn_Back_Pending))
               then
                  Has_Planned := True;
               end if;
            end loop;

            if not Has_Planned then
               Last_Log_Us := Run_Context.Event_Log.Last_Log_Us;
               Last_Activity_Us :=
                 Timing.Elapsed_Us_Type'Max (Last_Log_Us, Last_Action_Us);
               if Now_Us >= Last_Activity_Us
                 and then Now_Us - Last_Activity_Us >= Quiet_Time_Us
               then
                  OK := True;
                  return;
               end if;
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
