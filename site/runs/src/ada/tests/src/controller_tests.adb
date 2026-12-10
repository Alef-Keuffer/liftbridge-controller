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
   use type Span_Controller.Input;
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

   --  Mandatory TEST.md criterion 1 deterministic unit test for T19
   --  (Confirming -> Passing on ChannelOccupied with zero actions) for both
   --  Waiting = False and Waiting = True, plus D14 ChannelOccupied sneak paths.
   --  Verifies: T19, E1, P2, P13, D14, D15, D16, AS11
   procedure Test_River_T19_Channel_Occupied_Confirming
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      D : River_Controller.Decision;
   begin
      --  T19 for both Waiting = False and Waiting = True:
      --  Confirming -> Passing on ChannelOccupied with 0 actions (no StopTimer,
      --  no Signal(Red), no Release), Confirmed = False, Timer_Running = False,
      --  and Waiting preserved.
      for W in Boolean loop
         declare
            S_Confirming : constant River_Controller.State :=
              (Phase         => River_Controller.Confirming,
               Waiting       => W,
               Confirmed     => False,
               Timer_Running => False);
         begin
            D := River_Controller.Step
              (S_Confirming, River_Controller.Channel_Occupied);
            Assert
              (D.Next.Phase = River_Controller.Passing,
               "T19 must transition Confirming -> Passing on ChannelOccupied");
            Assert
              (D.Actions.Count = 0,
               "T19 must emit zero actions (no StopTimer, no Signal(Red), no Release)");
            Assert
              (not D.Next.Confirmed,
               "T19 must leave Confirmed = False (still awaiting SignalRed, P13)");
            Assert
              (not D.Next.Timer_Running,
               "T19 must keep Timer_Running = False (D15)");
            Assert
              (D.Next.Waiting = S_Confirming.Waiting,
               "T19 must leave Waiting unchanged");
         end;
      end loop;

      --  D14 sneak paths (model/LiftBridge.tla line 662): ChannelOccupied is
      --  ignored in Idle, Waiting, and Passing.
      for P in River_Controller.Phase_Type loop
         if P in River_Controller.Idle
               | River_Controller.Waiting
               | River_Controller.Passing
         then
            declare
               Base : constant River_Controller.State :=
                 (Phase         => P,
                  Waiting       => P = River_Controller.Waiting,
                  Confirmed     => P /= River_Controller.Passing,
                  Timer_Running => False);
            begin
               D := River_Controller.Step
                 (Base, River_Controller.Channel_Occupied);
               Assert
                 (D.Next = Base and then D.Actions.Count = 0,
                  "ChannelOccupied outside Entering/Confirming must be ignored (D14)");
            end;
         end if;
      end loop;
   end Test_River_T19_Channel_Occupied_Confirming;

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
      --  T1 and T2 in all five active non-Waiting_Clear, non-Fault phases
      --  (Open, Closing, Closed, Reopening, Min_Open)
      for P in Road_Controller.Phase_Type loop
         if P in Road_Controller.Open
               | Road_Controller.Closing
               | Road_Controller.Closed
               | Road_Controller.Reopening
               | Road_Controller.Min_Open
         then
            declare
               Timer_On : constant Boolean :=
                 P in Road_Controller.Closing
                    | Road_Controller.Reopening
                    | Road_Controller.Min_Open;
               Base     : constant Road_Controller.State :=
                 (Phase         => P,
                  Clear         => True,
                  Revoked       => False,
                  Timer_Running => Timer_On);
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
         Revoked       => False,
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
           (Phase         => Road_Controller.Waiting_Clear,
            Clear         => True,
            Revoked       => False,
            Timer_Running => False);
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

   --  M2 (River_Controller) S2 give-up transitions (T18, T20_T25) and
   --  non-Entering Timeout sneak paths (D14).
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

   --  M2 (River_Controller) contention transitions: T22 across Waiting | Entering |
   --  Passing | Confirming, T12_T24, and T20_T24 with strict Request-before-Release
   --  ordering (D20, AS12).
   --  Verifies: A2, P2, P8, P13, D7, D12, D17, D18, D20, AS12, T22, T24, T12, T20
   procedure Test_River_Contention_T22_T24
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S_Passing_Waiting    : constant River_Controller.State :=
        (Phase         => River_Controller.Passing,
         Waiting       => True,
         Confirmed     => True,
         Timer_Running => False);
      S_Confirming_Waiting : constant River_Controller.State :=
        (Phase         => River_Controller.Confirming,
         Waiting       => True,
         Confirmed     => False,
         Timer_Running => False);
      D                    : River_Controller.Decision;
   begin
      --  T22: ApproachOccupied / Waiting := True with 0 actions in all 4 non-Idle phases
      for P in River_Controller.Phase_Type loop
         if P /= River_Controller.Idle then
            declare
               Base : constant River_Controller.State :=
                 (Phase         => P,
                  Waiting       => False,
                  Confirmed     => P /= River_Controller.Confirming,
                  Timer_Running => P = River_Controller.Entering);
            begin
               D := River_Controller.Step (Base, River_Controller.Approach_Occupied);
               Assert
                 (D.Next = (Base with delta Waiting => True)
                  and then D.Actions.Count = 0,
                  "T22 must set Waiting = True with 0 actions in Waiting/Entering/Passing/Confirming");
            end;
         end if;
      end loop;

      --  T12_T24: Passing -> Waiting on ChannelClear [Confirmed and Waiting] / Request, Release
      D := River_Controller.Step (S_Passing_Waiting, River_Controller.Channel_Clear);
      Assert
        (D.Next.Phase = River_Controller.Waiting
         and then D.Next.Waiting
         and then D.Next.Confirmed
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 2
         and then D.Actions.Items (1) = River_Controller.Act_Request
         and then D.Actions.Items (2) = River_Controller.Act_Release,
         "T12_T24 must enter Waiting and emit Request strictly before Release (D20)");

      --  T20_T24: Confirming -> Waiting on SignalRed [Waiting] / Confirmed := True, Request, Release
      D := River_Controller.Step (S_Confirming_Waiting, River_Controller.Signal_Red);
      Assert
        (D.Next.Phase = River_Controller.Waiting
         and then D.Next.Waiting
         and then D.Next.Confirmed
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 2
         and then D.Actions.Items (1) = River_Controller.Act_Request
         and then D.Actions.Items (2) = River_Controller.Act_Release,
         "T20_T24 must enter Waiting, set Confirmed = True, and emit Request strictly before Release (D20)");
   end Test_River_Contention_T22_T24;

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
         and then not D.Next.Requested
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 2
         and then D.Actions.Items (1) = Span_Controller.Act_Stop_Timer
         and then D.Actions.Items (2) = Span_Controller.Act_Granted_Road,
         "T17 must emit StopTimer, Granted(Road)");
   end Test_Span_S1_And_Sneak_Paths;

   --  M3 (Span_Controller) contention transitions: T30 in River_Holds | Lowering,
   --  T34 with strict Stop_Timer, Revoke, Granted(Road) order (D20, AS12), and
   --  Request ignored in Revoking | Raising (D14).
   --  Verifies: A2, P8, D14, D18, D20, AS12, T30, T34, T17
   procedure Test_Span_Contention_T30_T34
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S_River_Holds : constant Span_Controller.State :=
        (Phase         => Span_Controller.River_Holds,
         Requested     => False,
         Timer_Running => False);
      S_Lowering    : constant Span_Controller.State :=
        (Phase         => Span_Controller.Lowering,
         Requested     => False,
         Timer_Running => True);
      S_Revoking    : constant Span_Controller.State :=
        (Phase         => Span_Controller.Revoking,
         Requested     => False,
         Timer_Running => False);
      S_Raising     : constant Span_Controller.State :=
        (Phase         => Span_Controller.Raising,
         Requested     => False,
         Timer_Running => True);
      D             : Span_Controller.Decision;
   begin
      --  T30a: River_Holds internal Request / Requested := True, 0 actions
      D := Span_Controller.Step (S_River_Holds, Span_Controller.Request);
      Assert
        (D.Next = (S_River_Holds with delta Requested => True)
         and then D.Actions.Count = 0,
         "T30 in River_Holds must set Requested = True with 0 actions");

      --  T30b: Lowering internal Request / Requested := True, 0 actions
      D := Span_Controller.Step (S_Lowering, Span_Controller.Request);
      Assert
        (D.Next = (S_Lowering with delta Requested => True)
         and then D.Actions.Count = 0,
         "T30 in Lowering must set Requested = True with 0 actions");

      --  T34: Lowering -> Revoking on Down [Requested] / StopTimer, Revoke, Granted(Road)
      D := Span_Controller.Step (D.Next, Span_Controller.Down);
      Assert
        (D.Next.Phase = Span_Controller.Revoking
         and then not D.Next.Requested
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 3
         and then D.Actions.Items (1) = Span_Controller.Act_Stop_Timer
         and then D.Actions.Items (2) = Span_Controller.Act_Revoke
         and then D.Actions.Items (3) = Span_Controller.Act_Granted_Road,
         "T34 must enter Revoking, clear Requested and Timer_Running, and emit StopTimer, Revoke, Granted(Road) in order (D20)");

      --  D14: Request ignored in Revoking and Raising
      D := Span_Controller.Step (S_Revoking, Span_Controller.Request);
      Assert
        (D.Next = S_Revoking and then D.Actions.Count = 0,
         "Request in Revoking must be ignored (D14)");

      D := Span_Controller.Step (S_Raising, Span_Controller.Request);
      Assert
        (D.Next = S_Raising and then D.Actions.Count = 0,
         "Request in Raising must be ignored (D14)");
   end Test_Span_Contention_T30_T34;

   --  M1 (Road_Controller) contention transitions: T31 in Closed | Reopening |
   --  Min_Open, T32 with strict Light(Red), Barriers(Down), StartTimer(Barrier)
   --  order (P9, P14, D13, D15, D18, AS12), and Revoke ignored in Closing |
   --  Waiting_Clear (D14).
   --  Verifies: A2, P8, P9, P14, D13, D14, D15, D18, AS12, T31, T32, T33
   procedure Test_Road_Contention_T31_T32
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S_Closing       : constant Road_Controller.State :=
        (Phase         => Road_Controller.Closing,
         Clear         => True,
         Revoked       => False,
         Timer_Running => True);
      S_Waiting_Clear : constant Road_Controller.State :=
        (Phase         => Road_Controller.Waiting_Clear,
         Clear         => False,
         Revoked       => False,
         Timer_Running => False);
      S_Min_Open_Rev  : constant Road_Controller.State :=
        (Phase         => Road_Controller.Min_Open,
         Clear         => False,
         Revoked       => True,
         Timer_Running => True);
      D               : Road_Controller.Decision;
   begin
      --  T31a/b/c: Revoke / Revoked := True with 0 actions in Closed | Reopening | Min_Open
      for P in Road_Controller.Phase_Type loop
         if P in Road_Controller.Closed
               | Road_Controller.Reopening
               | Road_Controller.Min_Open
         then
            declare
               Base : constant Road_Controller.State :=
                 (Phase         => P,
                  Clear         => True,
                  Revoked       => False,
                  Timer_Running => P /= Road_Controller.Closed);
            begin
               D := Road_Controller.Step (Base, Road_Controller.Revoke);
               Assert
                 (D.Next = (Base with delta Revoked => True)
                  and then D.Actions.Count = 0,
                  "T31 must set Revoked = True with 0 actions in Closed/Reopening/Min_Open");
            end;
         end if;
      end loop;

      --  T32: Min_Open -> Closing on Timeout [Revoked] /
      --  Revoked := False, Light(Red), Barriers(Down), StartTimer(Barrier_Timer)
      D := Road_Controller.Step (S_Min_Open_Rev, Road_Controller.Timeout);
      Assert
        (D.Next.Phase = Road_Controller.Closing
         and then D.Next.Clear = S_Min_Open_Rev.Clear
         and then not D.Next.Revoked
         and then D.Next.Timer_Running
         and then D.Actions.Count = 3
         and then D.Actions.Items (1) = Road_Controller.Act_Light_Red
         and then D.Actions.Items (2) = Road_Controller.Act_Barriers_Down
         and then D.Actions.Items (3) = Road_Controller.Act_Start_Barrier_Timer,
         "T32 must enter Closing, clear Revoked, keep Clear and Timer_Running = True, and emit Light(Red), Barriers(Down), StartTimer(Barrier_Timer) in order");

      --  D14: Revoke ignored in Closing and Waiting_Clear
      D := Road_Controller.Step (S_Closing, Road_Controller.Revoke);
      Assert
        (D.Next = S_Closing and then D.Actions.Count = 0,
         "Revoke in Closing must be ignored (D14)");

      D := Road_Controller.Step (S_Waiting_Clear, Road_Controller.Revoke);
      Assert
        (D.Next = S_Waiting_Clear and then D.Actions.Count = 0,
         "Revoke in Waiting_Clear must be ignored (D14)");
   end Test_Road_Contention_T31_T32;

   --  M1 (Road_Controller) fault transitions (T26, T27), exhaustive P11
   --  alarm-only-on-fault-timeout check, and exhaustive Fault latching (D6,
   --  D14, X9, X14, S12, S13, S18).
   --  Verifies: E2, P11, P12, D6, D14, D19, X9, X14, T26, T27
   procedure Test_Road_Faults_T26_T27_And_Latching
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S_Closing_Occupied  : constant Road_Controller.State :=
        (Phase         => Road_Controller.Closing,
         Clear         => False,
         Revoked       => False,
         Timer_Running => True);
      S_Reopening_Revoked : constant Road_Controller.State :=
        (Phase         => Road_Controller.Reopening,
         Clear         => True,
         Revoked       => True,
         Timer_Running => True);
      D                   : Road_Controller.Decision;
   begin
      --  T26: Closing -> Fault on Timeout / Alarm, Timer_Running := False
      D := Road_Controller.Step (S_Closing_Occupied, Road_Controller.Timeout);
      Assert
        (D.Next.Phase = Road_Controller.Fault
         and then not D.Next.Clear
         and then not D.Next.Revoked
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 1
         and then D.Actions.Items (1) = Road_Controller.Act_Alarm,
         "T26 must enter Fault, clear Timer_Running, preserve Clear/Revoked, and emit only Alarm");

      --  S12 / S18: late SpanClear and late BarriersDown in Fault are ignored
      declare
         Fault_S12 : constant Road_Controller.State := D.Next;
      begin
         D := Road_Controller.Step (Fault_S12, Road_Controller.Span_Clear);
         Assert
           (D.Next = Fault_S12 and then D.Actions.Count = 0,
            "SpanClear in Fault must be ignored (S12, D6, D14)");

         D := Road_Controller.Step (Fault_S12, Road_Controller.Barriers_Down);
         Assert
           (D.Next = Fault_S12 and then D.Actions.Count = 0,
            "Late BarriersDown in Fault must be ignored (S18, D6, D14, X14)");
      end;

      --  T27: Reopening -> Fault on Timeout / Alarm, Timer_Running := False
      D := Road_Controller.Step (S_Reopening_Revoked, Road_Controller.Timeout);
      Assert
        (D.Next.Phase = Road_Controller.Fault
         and then D.Next.Clear
         and then D.Next.Revoked
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 1
         and then D.Actions.Items (1) = Road_Controller.Act_Alarm,
         "T27 must enter Fault, clear Timer_Running, preserve Clear/Revoked, and emit only Alarm");

      --  S13: Revoke and late BarriersUp in Fault are ignored
      declare
         Fault_S13 : constant Road_Controller.State := D.Next;
      begin
         D := Road_Controller.Step (Fault_S13, Road_Controller.Revoke);
         Assert
           (D.Next = Fault_S13 and then D.Actions.Count = 0,
            "Revoke in Fault must be ignored (S13, D6, D14)");

         D := Road_Controller.Step (Fault_S13, Road_Controller.Barriers_Up);
         Assert
           (D.Next = Fault_S13 and then D.Actions.Count = 0,
            "Late BarriersUp in Fault must be ignored (D6, D14, X14)");
      end;

      --  Exhaustive P11 and Fault-latching verification across all states and inputs
      for P in Road_Controller.Phase_Type loop
         for Clr in Boolean loop
            for Rev in Boolean loop
               for Tmr in Boolean loop
                  declare
                     Base : constant Road_Controller.State :=
                       (Phase         => P,
                        Clear         => Clr,
                        Revoked       => Rev,
                        Timer_Running => Tmr);
                  begin
                     for Ev in Road_Controller.Input loop
                        D := Road_Controller.Step (Base, Ev);
                        Assert
                          (Road_Controller.Emits_Alarm (D.Actions)
                             = (Ev = Road_Controller.Timeout
                                and then P in Road_Controller.Closing
                                            | Road_Controller.Reopening),
                           "P11: Road Alarm must be emitted iff Timeout in Closing or Reopening");
                        if P = Road_Controller.Fault then
                           Assert
                             (D.Next = Base and then D.Actions.Count = 0,
                              "D6/D14: Every input in Road Fault must leave state unchanged with 0 actions");
                        end if;
                     end loop;
                  end;
               end loop;
            end loop;
         end loop;
      end loop;
   end Test_Road_Faults_T26_T27_And_Latching;

   --  M3 (Span_Controller) fault transitions (T28, T29), exhaustive P11
   --  alarm-only-on-fault-timeout check, and exhaustive Fault latching (D6,
   --  D14, X9, X14, S14, S15, S19).
   --  Verifies: E3, P11, P12, D6, D14, D19, X9, X14, T28, T29
   procedure Test_Span_Faults_T28_T29_And_Latching
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S_Raising            : constant Span_Controller.State :=
        (Phase         => Span_Controller.Raising,
         Requested     => False,
         Timer_Running => True);
      S_Lowering_Requested : constant Span_Controller.State :=
        (Phase         => Span_Controller.Lowering,
         Requested     => True,
         Timer_Running => True);
      D                    : Span_Controller.Decision;
   begin
      --  T28: Raising -> Fault on Timeout / Alarm, Timer_Running := False
      D := Span_Controller.Step (S_Raising, Span_Controller.Timeout);
      Assert
        (D.Next.Phase = Span_Controller.Fault
         and then not D.Next.Requested
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 1
         and then D.Actions.Items (1) = Span_Controller.Act_Alarm,
         "T28 must enter Fault, clear Timer_Running, preserve Requested, and emit only Alarm");

      --  S19: late Raised in Fault is ignored
      declare
         Fault_S19 : constant Span_Controller.State := D.Next;
      begin
         D := Span_Controller.Step (Fault_S19, Span_Controller.Raised);
         Assert
           (D.Next = Fault_S19 and then D.Actions.Count = 0,
            "Late Raised in Fault must be ignored (S19, D6, D14, X14)");
      end;

      --  T29: Lowering -> Fault on Timeout / Alarm, keeps Requested = True (S15)
      D := Span_Controller.Step (S_Lowering_Requested, Span_Controller.Timeout);
      Assert
        (D.Next.Phase = Span_Controller.Fault
         and then D.Next.Requested
         and then not D.Next.Timer_Running
         and then D.Actions.Count = 1
         and then D.Actions.Items (1) = Span_Controller.Act_Alarm,
         "T29 must enter Fault, clear Timer_Running, preserve Requested = True, and emit only Alarm");

      --  S15: kept Requested = True remains unanswered on every input in Fault
      declare
         Fault_S15 : constant Span_Controller.State := D.Next;
      begin
         D := Span_Controller.Step (Fault_S15, Span_Controller.Down);
         Assert
           (D.Next = Fault_S15 and then D.Actions.Count = 0,
            "Late Down in Fault must leave kept Requested unanswered (S15, D6, D14)");

         D := Span_Controller.Step (Fault_S15, Span_Controller.Request);
         Assert
           (D.Next = Fault_S15 and then D.Actions.Count = 0,
            "Request in Fault must be ignored (S15, D6, D14)");
      end;

      --  Exhaustive P11 and Fault-latching verification across all states and inputs
      for P in Span_Controller.Phase_Type loop
         for Req in Boolean loop
            for Tmr in Boolean loop
               declare
                  Base : constant Span_Controller.State :=
                    (Phase         => P,
                     Requested     => Req,
                     Timer_Running => Tmr);
               begin
                  for Ev in Span_Controller.Input loop
                     D := Span_Controller.Step (Base, Ev);
                     Assert
                       (Span_Controller.Emits_Alarm (D.Actions)
                          = (Ev = Span_Controller.Timeout
                             and then P in Span_Controller.Raising
                                         | Span_Controller.Lowering),
                        "P11: Span Alarm must be emitted iff Timeout in Raising or Lowering");
                     if P = Span_Controller.Fault then
                        Assert
                          (D.Next = Base and then D.Actions.Count = 0,
                           "D6/D14: Every input in Span Fault must leave state unchanged with 0 actions");
                     end if;
                  end loop;
               end;
            end loop;
         end loop;
      end loop;
   end Test_Span_Faults_T28_T29_And_Latching;

   overriding procedure Register_Tests (T : in out Test_Case) is
      use AUnit.Test_Cases.Registration;
   begin
      Register_Routine
        (T, Test_River_T35_Unconfirmed_Channel_Clear'Access,
         "River T35 unconfirmed ChannelClear vs T12_T25 confirmed (TEST.md criterion 1)");
      Register_Routine
        (T, Test_River_T19_Channel_Occupied_Confirming'Access,
         "River T19 Confirming -> Passing on ChannelOccupied (TEST.md criterion 1)");
      Register_Routine
        (T, Test_Road_S1_And_Guards'Access,
         "Road controller S1 transitions, T1/T2, and D14 sneak paths");
      Register_Routine
        (T, Test_Road_Waiting_Clear_T5_T6'Access,
         "Road controller Waiting_Clear (T5, T6) and SpanOccupied ignored (D14)");
      Register_Routine
        (T, Test_Road_Contention_T31_T32'Access,
         "Road controller contention (T31, T32) and Revoke ignored in Closing/Waiting_Clear (D14)");
      Register_Routine
        (T, Test_Road_Faults_T26_T27_And_Latching'Access,
         "Road controller faults (T26, T27), P11 alarm rule, and exhaustive Fault latching");
      Register_Routine
        (T, Test_River_S1_And_T23'Access,
         "River controller S1 transitions and T23 across all five phases");
      Register_Routine
        (T, Test_River_S2_Give_Up_And_Guards'Access,
         "River controller S2 give-up (T18, T20_T25) and Timeout sneak paths");
      Register_Routine
        (T, Test_River_Contention_T22_T24'Access,
         "River controller contention (T22, T12_T24, T20_T24) with Request before Release (D20)");
      Register_Routine
        (T, Test_Span_S1_And_Sneak_Paths'Access,
         "Span controller S1 transitions and D14 sneak paths");
      Register_Routine
        (T, Test_Span_Contention_T30_T34'Access,
         "Span controller contention (T30, T34) and Request ignored in Revoking/Raising (D14)");
      Register_Routine
        (T, Test_Span_Faults_T28_T29_And_Latching'Access,
         "Span controller faults (T28, T29), P11 alarm rule, and exhaustive Fault latching");
   end Register_Tests;

   overriding function Name (T : Test_Case) return AUnit.Message_String is
      pragma Unreferenced (T);
   begin
      return AUnit.Format ("Pure controller unit tests");
   end Name;

end Controller_Tests;
