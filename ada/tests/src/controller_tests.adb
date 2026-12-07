pragma Ada_2022;
with AUnit.Assertions; use AUnit.Assertions;
with River_Controller;
with Road_Controller;
with Span_Controller;

package body Controller_Tests is

   use type River_Controller.Action;
   use type River_Controller.Phase_Type;
   use type River_Controller.State;
   use type Road_Controller.Action;
   use type Road_Controller.Input;
   use type Road_Controller.Phase_Type;
   use type Road_Controller.State;
   use type Span_Controller.Action;
   use type Span_Controller.Phase_Type;
   use type Span_Controller.State;

   --  Mandatory TEST.md criterion 1 deterministic unit test for T35 and its
   --  Confirmed = True contrast case (T12_T25).
   --  Verifies: T35, P13, T12, T25
   procedure Test_River_T35_Unconfirmed_Channel_Clear
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S_Unconfirmed : constant River_Controller.State :=
        (Phase         => River_Controller.Passing,
         Waiting       => False,
         Confirmed     => False,
         Timer_Running => False);
      S_Confirmed   : constant River_Controller.State :=
        (Phase         => River_Controller.Passing,
         Waiting       => False,
         Confirmed     => True,
         Timer_Running => False);
      D             : River_Controller.Decision;
   begin
      --  T35: Passing -> Confirming on ChannelClear [not Confirmed], 0 actions
      D := River_Controller.Step (S_Unconfirmed, River_Controller.Channel_Clear);
      Assert
        (D.Next.Phase = River_Controller.Confirming,
         "T35 must transition Passing -> Confirming when Confirmed = False");
      Assert
        (not D.Next.Confirmed,
         "T35 must keep Confirmed = False");
      Assert
        (not D.Next.Waiting,
         "T35 must keep Waiting = False");
      Assert
        (not D.Next.Timer_Running,
         "T35 must keep Timer_Running = False");
      Assert
        (D.Actions.Count = 0,
         "T35 must emit zero actions (no Release before SignalRed, P13)");

      --  Contrast case (T12_T25): Passing -> Idle on ChannelClear [Confirmed and not Waiting]
      D := River_Controller.Step (S_Confirmed, River_Controller.Channel_Clear);
      Assert
        (D.Next.Phase = River_Controller.Idle,
         "T12_T25 must transition Passing -> Idle when Confirmed = True and Waiting = False");
      Assert
        (D.Next.Confirmed,
         "T12_T25 must preserve Confirmed = True");
      Assert
        (not D.Next.Waiting,
         "T12_T25 must preserve Waiting = False");
      Assert
        (not D.Next.Timer_Running,
         "T12_T25 must preserve Timer_Running = False");
      Assert
        (D.Actions.Count = 1
         and then D.Actions.Items (1) = River_Controller.Act_Release,
         "T12_T25 must emit Release once SignalRed has confirmed red (P13)");
   end Test_River_T35_Unconfirmed_Channel_Clear;

   --  M1 (Road_Controller) S1 main journey, T1/T2 in all 5 phases, explicit
   --  S.Clear guard on T4, and sneak paths (D14).
   --  Verifies: T1, T2, T3, T4, T7, T8, T33, P9, P14, D11, D13, D14, D15
   procedure Test_Road_S1_And_Guards
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S : Road_Controller.State := Road_Controller.Initial_State;
      D : Road_Controller.Decision;
   begin
      --  T1 and T2 in all five non-Waiting_Clear phases (Open, Closing, Closed, Reopening, Min_Open)
      for P in Road_Controller.Phase_Type loop
         if P /= Road_Controller.Waiting_Clear then
            declare
               Timer_On : constant Boolean :=
                 P in Road_Controller.Closing
                    | Road_Controller.Reopening
                    | Road_Controller.Min_Open;
               Base     : constant Road_Controller.State :=
                 (Phase => P, Clear => True, Timer_Running => Timer_On);
            begin
               D := Road_Controller.Step (Base, Road_Controller.Span_Occupied);
               Assert
                 (D.Next = (Base with delta Clear => False)
                  and then D.Actions.Count = 0,
                  "T1 must set Clear = False with 0 actions in Open/Closing/Closed/Reopening/Min_Open");

               D := Road_Controller.Step (D.Next, Road_Controller.Span_Clear);
               Assert
                 (D.Next = Base and then D.Actions.Count = 0,
                  "T2 must set Clear = True with 0 actions in Open/Closing/Closed/Reopening/Min_Open");
            end;
         end if;
      end loop;

      --  T3: Open -> Closing
      D := Road_Controller.Step (S, Road_Controller.Revoke);
      Assert
        (D.Next.Phase = Road_Controller.Closing
         and then D.Next.Timer_Running
         and then D.Actions.Count = 3
         and then D.Actions.Items (1) = Road_Controller.Act_Light_Red
         and then D.Actions.Items (2) = Road_Controller.Act_Barriers_Down
         and then D.Actions.Items (3) = Road_Controller.Act_Start_Barrier_Timer,
         "T3 must emit Light(Red), Barriers(Down), StartTimer(Barrier_Timer)");
      S := D.Next;

      --  T4: Closing -> Closed [Clear]
      D := Road_Controller.Step (S, Road_Controller.Barriers_Down);
      Assert
        (D.Next.Phase = Road_Controller.Closed
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 2
         and then D.Actions.Items (1) = Road_Controller.Act_Stop_Timer
         and then D.Actions.Items (2) = Road_Controller.Act_Release,
         "T4 must emit StopTimer, Release");
      S := D.Next;

      --  Sneak path in Closed: BarriersUp ignored (D14)
      D := Road_Controller.Step (S, Road_Controller.Barriers_Up);
      Assert
        (D.Next = S and then D.Actions.Count = 0,
         "Unexpected BarriersUp in Closed must be ignored (D14)");

      --  T7: Closed -> Reopening
      D := Road_Controller.Step (S, Road_Controller.Granted);
      Assert
        (D.Next.Phase = Road_Controller.Reopening
         and then D.Next.Timer_Running
         and then D.Actions.Count = 2
         and then D.Actions.Items (1) = Road_Controller.Act_Barriers_Up
         and then D.Actions.Items (2) = Road_Controller.Act_Start_Barrier_Timer,
         "T7 must emit Barriers(Up), StartTimer(Barrier_Timer)");
      S := D.Next;

      --  T8: Reopening -> Min_Open
      D := Road_Controller.Step (S, Road_Controller.Barriers_Up);
      Assert
        (D.Next.Phase = Road_Controller.Min_Open
         and then D.Next.Timer_Running
         and then D.Actions.Count = 3
         and then D.Actions.Items (1) = Road_Controller.Act_Stop_Timer
         and then D.Actions.Items (2) = Road_Controller.Act_Light_Green
         and then D.Actions.Items (3) = Road_Controller.Act_Start_Min_Open_Timer,
         "T8 must emit StopTimer, Light(Green), StartTimer(Min_Open_Timer)");
      S := D.Next;

      --  T33: Min_Open -> Open
      D := Road_Controller.Step (S, Road_Controller.Timeout);
      Assert
        (D.Next.Phase = Road_Controller.Open
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 0,
         "T33 must return to Open with Timer_Running = False and 0 actions");
   end Test_Road_S1_And_Guards;

   --  M1 (Road_Controller) S5/S16 Waiting_Clear transitions (T5, T6) and
   --  SpanOccupied / unexpected message sneak paths in Waiting_Clear (D14).
   --  Verifies: A1, D11, D14, D15, P1, P9, P14, T1, T2, T5, T6
   procedure Test_Road_Waiting_Clear_T5_T6
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S_Closing_Occupied : constant Road_Controller.State :=
        (Phase         => Road_Controller.Closing,
         Clear         => False,
         Timer_Running => True);
      S : Road_Controller.State;
      D : Road_Controller.Decision;
   begin
      --  T5: Closing -> Waiting_Clear on BarriersDown [not Clear] / StopTimer
      D := Road_Controller.Step (S_Closing_Occupied, Road_Controller.Barriers_Down);
      Assert
        (D.Next.Phase = Road_Controller.Waiting_Clear
         and then not D.Next.Clear
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 1
         and then D.Actions.Items (1) = Road_Controller.Act_Stop_Timer,
         "T5 must enter Waiting_Clear, stop timer, keep Clear = False, and emit only StopTimer (no Release)");
      S := D.Next;

      --  D14 (model/LiftBridge.tla line 428): SpanOccupied is ignored in Waiting_Clear
      D := Road_Controller.Step (S, Road_Controller.Span_Occupied);
      Assert
        (D.Next = S and then D.Actions.Count = 0,
         "SpanOccupied in Waiting_Clear must fall into others (D14)");

      --  D14: verify SpanOccupied is ignored in Waiting_Clear even if Clear were True
      declare
         S_Waiting_True : constant Road_Controller.State :=
           (Phase => Road_Controller.Waiting_Clear, Clear => True, Timer_Running => False);
      begin
         D := Road_Controller.Step (S_Waiting_True, Road_Controller.Span_Occupied);
         Assert
           (D.Next = S_Waiting_True and then D.Actions.Count = 0,
            "SpanOccupied in Waiting_Clear must not take T1 (must leave state unchanged)");
      end;

      --  D14: other unexpected events in Waiting_Clear are ignored
      for Ev in Road_Controller.Input loop
         if Ev /= Road_Controller.Span_Clear then
            D := Road_Controller.Step (S, Ev);
            Assert
              (D.Next = S and then D.Actions.Count = 0,
               "Every event except Span_Clear must be ignored in Waiting_Clear (D14)");
         end if;
      end loop;

      --  T6: Waiting_Clear -> Closed on SpanClear / Clear := True, Release
      D := Road_Controller.Step (S, Road_Controller.Span_Clear);
      Assert
        (D.Next.Phase = Road_Controller.Closed
         and then D.Next.Clear
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 1
         and then D.Actions.Items (1) = Road_Controller.Act_Release,
         "T6 must transition Waiting_Clear -> Closed, set Clear = True, keep Timer_Running = False, and emit Release");
   end Test_Road_Waiting_Clear_T5_T6;

   --  M2 (River_Controller) S1 main journey, T23 in all 5 phases, and D14
   --  Verifies: T9, T10, T11, T12, T23, T25, T36, P13, D14, D15
   procedure Test_River_S1_And_T23
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S : River_Controller.State := River_Controller.Initial_State;
      D : River_Controller.Decision;
   begin
      --  T23 in all five M2 phases
      for P in River_Controller.Phase_Type loop
         declare
            Base : constant River_Controller.State :=
              (Phase         => P,
               Waiting       => True,
               Confirmed     => P /= River_Controller.Confirming,
               Timer_Running => P = River_Controller.Entering);
         begin
            D := River_Controller.Step (Base, River_Controller.Approach_Clear);
            Assert
              (D.Next = (Base with delta Waiting => False)
               and then D.Actions.Count = 0,
               "T23 must set Waiting = False with 0 actions in all five M2 phases");
         end;
      end loop;

      --  T9: Idle -> Waiting
      D := River_Controller.Step (S, River_Controller.Approach_Occupied);
      Assert
        (D.Next.Phase = River_Controller.Waiting
         and then D.Next.Waiting
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 1
         and then D.Actions.Items (1) = River_Controller.Act_Request,
         "T9 must set Waiting = True and emit Request");
      S := D.Next;

      --  T10: Waiting -> Entering
      D := River_Controller.Step (S, River_Controller.Granted);
      Assert
        (D.Next.Phase = River_Controller.Entering
         and then D.Next.Timer_Running
         and then D.Actions.Count = 2
         and then D.Actions.Items (1) = River_Controller.Act_Signal_Green
         and then D.Actions.Items (2) = River_Controller.Act_Start_Give_Up_Timer,
         "T10 must emit Signal(Green), StartTimer(Give_Up_Timer)");
      S := D.Next;

      --  T23 in Entering (boat leaves approach as it passes signal)
      D := River_Controller.Step (S, River_Controller.Approach_Clear);
      Assert (not D.Next.Waiting and then D.Actions.Count = 0, "T23 clears Waiting");
      S := D.Next;

      --  T11: Entering -> Passing
      D := River_Controller.Step (S, River_Controller.Channel_Occupied);
      Assert
        (D.Next.Phase = River_Controller.Passing
         and then not D.Next.Confirmed
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 2
         and then D.Actions.Items (1) = River_Controller.Act_Signal_Red
         and then D.Actions.Items (2) = River_Controller.Act_Stop_Timer,
         "T11 must emit Signal(Red), StopTimer and clear Confirmed");
      S := D.Next;

      --  T36: Passing internal SignalRed
      D := River_Controller.Step (S, River_Controller.Signal_Red);
      Assert
        (D.Next.Phase = River_Controller.Passing
         and then D.Next.Confirmed
         and then D.Actions.Count = 0,
         "T36 must set Confirmed = True with 0 actions");
      S := D.Next;

      --  T12_T25: Passing -> Idle
      D := River_Controller.Step (S, River_Controller.Channel_Clear);
      Assert
        (D.Next.Phase = River_Controller.Idle
         and then D.Actions.Count = 1
         and then D.Actions.Items (1) = River_Controller.Act_Release,
         "T12_T25 must return to Idle and emit Release");
   end Test_River_S1_And_T23;

   --  M2 (River_Controller) S2 give-up transitions (T18, T20_T25), Waiting = True
   --  isolation guard for #143, and non-Entering Timeout sneak paths (D14).
   --  Verifies: E1, P6, P13, D14, D15, D16, T18, T20, T25
   procedure Test_River_S2_Give_Up_And_Guards
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S_Entering : constant River_Controller.State :=
        (Phase         => River_Controller.Entering,
         Waiting       => False,
         Confirmed     => True,
         Timer_Running => True);
      S_Confirming_Waiting : constant River_Controller.State :=
        (Phase         => River_Controller.Confirming,
         Waiting       => True,
         Confirmed     => False,
         Timer_Running => False);
      S : River_Controller.State;
      D : River_Controller.Decision;
   begin
      --  T18: Entering -> Confirming on Timeout / Signal(Red), Confirmed = False,
      --  Timer_Running = False (no StopTimer because timer expired, D15)
      D := River_Controller.Step (S_Entering, River_Controller.Timeout);
      Assert
        (D.Next.Phase = River_Controller.Confirming
         and then not D.Next.Waiting
         and then not D.Next.Confirmed
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 1
         and then D.Actions.Items (1) = River_Controller.Act_Signal_Red,
         "T18 must move Entering -> Confirming, clear Confirmed and Timer_Running, and emit only Signal(Red)");
      S := D.Next;

      --  T20_T25: Confirming -> Idle on SignalRed [not Waiting] / Confirmed = True, Release
      D := River_Controller.Step (S, River_Controller.Signal_Red);
      Assert
        (D.Next.Phase = River_Controller.Idle
         and then not D.Next.Waiting
         and then D.Next.Confirmed
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 1
         and then D.Actions.Items (1) = River_Controller.Act_Release,
         "T20_T25 must move Confirming -> Idle, set Confirmed = True, keep Timer_Running = False, and emit Release");

      --  Explicit not S.Waiting guard on T20_T25: Waiting = True falls through
      --  to others until T20_T24 is added in #143
      D := River_Controller.Step (S_Confirming_Waiting, River_Controller.Signal_Red);
      Assert
        (D.Next = S_Confirming_Waiting and then D.Actions.Count = 0,
         "T20_T25 must not fire when S.Waiting = True (isolated for #143)");

      --  Sneak paths (D14): Timeout in non-Entering phases is ignored
      for P in River_Controller.Phase_Type loop
         if P /= River_Controller.Entering then
            declare
               Base : constant River_Controller.State :=
                 (Phase         => P,
                  Waiting       => False,
                  Confirmed     => P /= River_Controller.Confirming,
                  Timer_Running => False);
            begin
               D := River_Controller.Step (Base, River_Controller.Timeout);
               Assert
                 (D.Next = Base and then D.Actions.Count = 0,
                  "Timeout outside Entering must be ignored (D14, D15)");
            end;
         end if;
      end loop;
   end Test_River_S2_Give_Up_And_Guards;

   --  M3 (Span_Controller) S1 main journey and sneak paths (D14)
   --  Verifies: T13, T14, T15, T16, T17, D3, D14, D15
   procedure Test_Span_S1_And_Sneak_Paths
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S : Span_Controller.State := Span_Controller.Initial_State;
      D : Span_Controller.Decision;
   begin
      --  Sneak path in Road_Holds: Release_Road ignored (D14)
      D := Span_Controller.Step (S, Span_Controller.Release_Road);
      Assert
        (D.Next = S and then D.Actions.Count = 0,
         "Unexpected Release_Road in Road_Holds must be ignored (D14)");

      --  T13: Road_Holds -> Revoking
      D := Span_Controller.Step (S, Span_Controller.Request);
      Assert
        (D.Next.Phase = Span_Controller.Revoking
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 1
         and then D.Actions.Items (1) = Span_Controller.Act_Revoke,
         "T13 must emit Revoke");
      S := D.Next;

      --  T14: Revoking -> Raising
      D := Span_Controller.Step (S, Span_Controller.Release_Road);
      Assert
        (D.Next.Phase = Span_Controller.Raising
         and then D.Next.Timer_Running
         and then D.Actions.Count = 2
         and then D.Actions.Items (1) = Span_Controller.Act_Motor_Raise
         and then D.Actions.Items (2) = Span_Controller.Act_Start_Span_Timer,
         "T14 must emit Motor(Raise), StartTimer(Span_Timer)");
      S := D.Next;

      --  T15: Raising -> River_Holds
      D := Span_Controller.Step (S, Span_Controller.Raised);
      Assert
        (D.Next.Phase = Span_Controller.River_Holds
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 2
         and then D.Actions.Items (1) = Span_Controller.Act_Stop_Timer
         and then D.Actions.Items (2) = Span_Controller.Act_Granted_River,
         "T15 must emit StopTimer, Granted(River)");
      S := D.Next;

      --  T16: River_Holds -> Lowering
      D := Span_Controller.Step (S, Span_Controller.Release_River);
      Assert
        (D.Next.Phase = Span_Controller.Lowering
         and then D.Next.Timer_Running
         and then D.Actions.Count = 2
         and then D.Actions.Items (1) = Span_Controller.Act_Motor_Lower
         and then D.Actions.Items (2) = Span_Controller.Act_Start_Span_Timer,
         "T16 must emit Motor(Lower), StartTimer(Span_Timer)");
      S := D.Next;

      --  T17: Lowering -> Road_Holds
      D := Span_Controller.Step (S, Span_Controller.Down);
      Assert
        (D.Next.Phase = Span_Controller.Road_Holds
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 2
         and then D.Actions.Items (1) = Span_Controller.Act_Stop_Timer
         and then D.Actions.Items (2) = Span_Controller.Act_Granted_Road,
         "T17 must emit StopTimer, Granted(Road)");
   end Test_Span_S1_And_Sneak_Paths;

   overriding procedure Register_Tests (T : in out Test_Case) is
      use AUnit.Test_Cases.Registration;
   begin
      Register_Routine
        (T, Test_River_T35_Unconfirmed_Channel_Clear'Access,
         "River T35 unconfirmed ChannelClear vs T12_T25 confirmed (TEST.md criterion 1)");
      Register_Routine
        (T, Test_Road_S1_And_Guards'Access,
         "Road controller S1 transitions, T1/T2, and D14 sneak paths");
      Register_Routine
        (T, Test_Road_Waiting_Clear_T5_T6'Access,
         "Road controller Waiting_Clear (T5, T6) and SpanOccupied ignored (D14)");
      Register_Routine
        (T, Test_River_S1_And_T23'Access,
         "River controller S1 transitions and T23 across all five phases");
      Register_Routine
        (T, Test_River_S2_Give_Up_And_Guards'Access,
         "River controller S2 give-up (T18, T20_T25), Waiting guard, and Timeout sneak paths");
      Register_Routine
        (T, Test_Span_S1_And_Sneak_Paths'Access,
         "Span controller S1 transitions and D14 sneak paths");
   end Register_Tests;

   overriding function Name (T : Test_Case) return AUnit.Message_String is
      pragma Unreferenced (T);
   begin
      return AUnit.Format ("Pure controller unit tests");
   end Name;

end Controller_Tests;
