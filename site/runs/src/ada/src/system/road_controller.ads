pragma Ada_2022;

--  Pure SPARK road controller decision interface (M1, SPEC.md section 3.3,
--  Figure 4). Zero task declarations, zero I/O, and zero clock access;
--  Bridge owns Road_Ctrl_Task.
--  Implements: J1, J2, A1, A2, E2, P1, P4, P5, P8, P9, P11, P12, P14, D1, D3,
--              D5, D6, D8, D11, D13, D14, D15, D18, D19, D22, X9, X14
package Road_Controller with SPARK_Mode is

   --  M1 phases (Open at rest; AS3; latched Fault per D6, X9).
   type Phase_Type is
     (Open,
      Closing,
      Waiting_Clear,
      Closed,
      Reopening,
      Min_Open,
      Fault);

   type State is record
      Phase         : Phase_Type := Open;
      Clear         : Boolean    := True;
      Revoked       : Boolean    := False;
      Timer_Running : Boolean    := False;
   end record;

   --  Implements: AS3, D11, D15, D18 (model/LiftBridge.tla lines 118-121)
   Initial_State : constant State :=
     (Phase         => Open,
      Clear         => True,
      Revoked       => False,
      Timer_Running => False);

   type Input is
     (Span_Occupied,
      Span_Clear,
      Barriers_Down,
      Barriers_Up,
      Revoke,
      Granted,
      Timeout);

   type Timer_Kind is (Barrier_Timer, Min_Open_Timer);

   type Action_Kind is
     (Send_Light_Red,
      Send_Light_Green,
      Send_Barriers_Down,
      Send_Barriers_Up,
      Send_Alarm,
      Send_Release,
      Start_Timer,
      Stop_Timer);

   type Action is record
      Kind  : Action_Kind := Stop_Timer;
      Timer : Timer_Kind  := Barrier_Timer;
   end record;

   No_Action : constant Action :=
     (Kind => Stop_Timer, Timer => Barrier_Timer);

   Act_Light_Red : constant Action :=
     (Kind => Send_Light_Red, Timer => Barrier_Timer);

   Act_Light_Green : constant Action :=
     (Kind => Send_Light_Green, Timer => Barrier_Timer);

   Act_Barriers_Down : constant Action :=
     (Kind => Send_Barriers_Down, Timer => Barrier_Timer);

   Act_Barriers_Up : constant Action :=
     (Kind => Send_Barriers_Up, Timer => Barrier_Timer);

   Act_Alarm : constant Action :=
     (Kind => Send_Alarm, Timer => Barrier_Timer);

   Act_Release : constant Action :=
     (Kind => Send_Release, Timer => Barrier_Timer);

   Act_Start_Barrier_Timer : constant Action :=
     (Kind => Start_Timer, Timer => Barrier_Timer);

   Act_Start_Min_Open_Timer : constant Action :=
     (Kind => Start_Timer, Timer => Min_Open_Timer);

   Act_Stop_Timer : constant Action :=
     (Kind => Stop_Timer, Timer => Barrier_Timer);

   subtype Action_Count is Natural range 0 .. 3;
   subtype Action_Index is Positive range 1 .. 3;
   type Action_Array is array (Action_Index) of Action;

   type Action_List is record
      Count : Action_Count := 0;
      Items : Action_Array := [others => No_Action];
   end record;

   Empty_Actions : constant Action_List :=
     (Count => 0, Items => [others => No_Action]);

   type Decision is record
      Next    : State       := Initial_State;
      Actions : Action_List := Empty_Actions;
   end record;

   --  Implements: P11, D19
   function Emits_Alarm (Actions : Action_List) return Boolean is
     (for some I in 1 .. Actions.Count => Actions.Items (I).Kind = Send_Alarm)
   with Global => null;

   --  Pure M1 decision function (SPEC.md section 3.3, Figure 4;
   --  model/LiftBridge.tla lines 171-446).
   --  Implements: A1, A2, E2, D11, P1, P4, P5, P8, P9, P11, P12, P14,
   --              T1, T2, T3, T4, T5, T6, T7, T8, T26, T27, T31, T32, T33,
   --              D5, D6, D13, D14, D15, D18, D19, X9, X14, AS12
   function Step (S : State; Event : Input) return Decision with
     Global         => null,
     Post           =>
       --  Implements: P11, D19 (alarm emitted iff timeout in Closing/Reopening)
       Emits_Alarm (Step'Result.Actions)
         = (Event = Timeout and then S.Phase in Closing | Reopening)
       --  Implements: D6, D14 (Fault latches and emits nothing;
       --  model/LiftBridge.tla lines 404-421)
       and then (if S.Phase = Fault then
                   Step'Result.Next = S
                   and then Step'Result.Actions.Count = 0),
     Contract_Cases =>
       (--  T1 (model/LiftBridge.tla lines 172-182):
        --  SpanOccupied / clear = false in Open | Closing | Closed | Reopening | Min_Open
        --  (excluded in Waiting_Clear and Fault, which fall into others; D6, D14,
        --  lines 404-421, 428)
        --  Verifies: T1
        Event = Span_Occupied
        and then (S.Phase in Open | Closing | Closed | Reopening | Min_Open) =>
          Step'Result.Next = (S with delta Clear => False)
          and then Step'Result.Actions.Count = 0,

        --  T2 (model/LiftBridge.tla lines 185-195):
        --  SpanClear / clear = true in Open | Closing | Closed | Reopening | Min_Open
        --  (excluded in Waiting_Clear, where SpanClear takes T6, and Fault,
        --  which falls into others; D6, D14, lines 404-421)
        --  Verifies: T2
        Event = Span_Clear
        and then (S.Phase in Open | Closing | Closed | Reopening | Min_Open) =>
          Step'Result.Next = (S with delta Clear => True)
          and then Step'Result.Actions.Count = 0,

        --  T3 (model/LiftBridge.tla lines 198-214):
        --  Open -> Closing: Revoke / Light(Red), Barriers(Down), StartTimer(BARRIER_TIME)
        --  Verifies: T3
        Event = Revoke and then S.Phase = Open =>
          Step'Result.Next =
            (S with delta
               Phase         => Closing,
               Timer_Running => True)
          and then Step'Result.Actions.Count = 3
          and then Step'Result.Actions.Items (1) = Act_Light_Red
          and then Step'Result.Actions.Items (2) = Act_Barriers_Down
          and then Step'Result.Actions.Items (3) = Act_Start_Barrier_Timer,

        --  T31 (model/LiftBridge.tla lines 343-367: T31a-T31c):
        --  Internal in Closed | Reopening | Min_Open: Revoke / revoked = true
        --  (Revoke in Closing | Waiting_Clear falls into others; D14, line 429)
        --  Verifies: T31
        Event = Revoke and then (S.Phase in Closed | Reopening | Min_Open) =>
          Step'Result.Next = (S with delta Revoked => True)
          and then Step'Result.Actions.Count = 0,

        --  T4 (model/LiftBridge.tla lines 217-234):
        --  Closing -> Closed: BarriersDown [S.Clear] / StopTimer, Release
        --  Verifies: T4
        Event = Barriers_Down
        and then S.Phase = Closing
        and then S.Clear =>
          Step'Result.Next =
            (S with delta
               Phase         => Closed,
               Timer_Running => False)
          and then Step'Result.Actions.Count = 2
          and then Step'Result.Actions.Items (1) = Act_Stop_Timer
          and then Step'Result.Actions.Items (2) = Act_Release,

        --  T5 (model/LiftBridge.tla lines 237-251):
        --  Closing -> WaitingClear: BarriersDown [not S.Clear] / StopTimer
        --  Verifies: T5
        Event = Barriers_Down
        and then S.Phase = Closing
        and then not S.Clear =>
          Step'Result.Next =
            (S with delta
               Phase         => Waiting_Clear,
               Timer_Running => False)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Act_Stop_Timer,

        --  T6 (model/LiftBridge.tla lines 254-269):
        --  WaitingClear -> Closed: SpanClear / clear = true, Release
        --  Verifies: T6
        Event = Span_Clear and then S.Phase = Waiting_Clear =>
          Step'Result.Next =
            (S with delta
               Phase => Closed,
               Clear => True)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Act_Release,

        --  T7 (model/LiftBridge.tla lines 272-288):
        --  Closed -> Reopening: Granted / Barriers(Up), StartTimer(BARRIER_TIME)
        --  Verifies: T7
        Event = Granted and then S.Phase = Closed =>
          Step'Result.Next =
            (S with delta
               Phase         => Reopening,
               Timer_Running => True)
          and then Step'Result.Actions.Count = 2
          and then Step'Result.Actions.Items (1) = Act_Barriers_Up
          and then Step'Result.Actions.Items (2) = Act_Start_Barrier_Timer,

        --  T8 (model/LiftBridge.tla lines 291-308):
        --  Reopening -> MinOpen: BarriersUp / StopTimer, Light(Green), StartTimer(ROAD_MIN_OPEN)
        --  Verifies: T8
        Event = Barriers_Up and then S.Phase = Reopening =>
          Step'Result.Next =
            (S with delta
               Phase         => Min_Open,
               Timer_Running => True)
          and then Step'Result.Actions.Count = 3
          and then Step'Result.Actions.Items (1) = Act_Stop_Timer
          and then Step'Result.Actions.Items (2) = Act_Light_Green
          and then Step'Result.Actions.Items (3) = Act_Start_Min_Open_Timer,

        --  T26 (model/LiftBridge.tla lines 311-324; E2, P11, P12, D6, D19):
        --  Closing -> Fault: Timeout / Alarm
        --  Verifies: T26, E2, P11, P12, D6, D19
        Event = Timeout and then S.Phase = Closing =>
          Step'Result.Next =
            (S with delta
               Phase         => Fault,
               Timer_Running => False)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Act_Alarm,

        --  T27 (model/LiftBridge.tla lines 327-340; E2, P11, P12, D6, D19):
        --  Reopening -> Fault: Timeout / Alarm
        --  Verifies: T27, E2, P11, P12, D6, D19
        Event = Timeout and then S.Phase = Reopening =>
          Step'Result.Next =
            (S with delta
               Phase         => Fault,
               Timer_Running => False)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Act_Alarm,

        --  T32 (model/LiftBridge.tla lines 370-387; P9, P14, D13, D15, D18, AS12):
        --  MinOpen -> Closing: Timeout [S.Revoked] /
        --    revoked = false, Light(Red), Barriers(Down), StartTimer(BARRIER_TIME)
        --  Verifies: T32, P9, P14, D13, D15, D18, AS12
        Event = Timeout and then S.Phase = Min_Open and then S.Revoked =>
          Step'Result.Next =
            (S with delta
               Phase         => Closing,
               Revoked       => False,
               Timer_Running => True)
          and then Step'Result.Actions.Count = 3
          and then Step'Result.Actions.Items (1) = Act_Light_Red
          and then Step'Result.Actions.Items (2) = Act_Barriers_Down
          and then Step'Result.Actions.Items (3) = Act_Start_Barrier_Timer,

        --  T33 (model/LiftBridge.tla lines 390-400):
        --  MinOpen -> Open: Timeout [not S.Revoked]
        --  Verifies: T33
        Event = Timeout and then S.Phase = Min_Open and then not S.Revoked =>
          Step'Result.Next =
            (S with delta
               Phase         => Open,
               Timer_Running => False)
          and then Step'Result.Actions.Count = 0,

        --  D6, D14 (model/LiftBridge.tla lines 404-446: RoadFaultIgnore and
        --  RoadUnexpectedIgnore): ignore every input in Fault and unexpected
        --  messages outside Fault
        --  Verifies: D6, D14
        others =>
          Step'Result.Next = S
          and then Step'Result.Actions.Count = 0);

   --  Ghost log shadow and TLA+ local invariants (ADR-0014, #123, #144).
   type Light_State is (Green, Red) with Ghost;

   type Log_Shadow is record
      Log_Road_Light       : Light_State := Green;
      Log_Barriers_Down    : Boolean     := False;
      Log_Barriers_Up      : Boolean     := True;
      Log_Span_Clear       : Boolean     := True;
      Log_Min_Open_Elapsed : Boolean     := True;
      Log_Road_Alarmed     : Boolean     := False;
      Log_P12_Broken       : Boolean     := False;
   end record with Ghost;

   --  Implements: AS3, P12 (model/LiftBridge.tla lines 149-158)
   Initial_Shadow : constant Log_Shadow :=
     (Log_Road_Light       => Green,
      Log_Barriers_Down    => False,
      Log_Barriers_Up      => True,
      Log_Span_Clear       => True,
      Log_Min_Open_Elapsed => True,
      Log_Road_Alarmed     => False,
      Log_P12_Broken       => False)
   with Ghost;

   function Apply_Input
     (Shadow : Log_Shadow;
      Event  : Input) return Log_Shadow
   is
     (case Event is
        when Span_Occupied =>
          (Shadow with delta Log_Span_Clear => False),
        when Span_Clear =>
          (Shadow with delta Log_Span_Clear => True),
        when Barriers_Down =>
          (Shadow with delta Log_Barriers_Down => True),
        when Barriers_Up =>
          (Shadow with delta Log_Barriers_Up => True),
        when Timeout =>
          (Shadow with delta Log_Min_Open_Elapsed => True),
        when Revoke | Granted =>
          Shadow)
   with Ghost, Global => null;

   function Apply_Action
     (Shadow : Log_Shadow;
      Act    : Action) return Log_Shadow
   is
     (case Act.Kind is
        when Send_Light_Red =>
          (Shadow with delta
             Log_Road_Light => Red,
             Log_P12_Broken =>
               Shadow.Log_P12_Broken or else Shadow.Log_Road_Alarmed),
        when Send_Light_Green =>
          (Shadow with delta
             Log_Road_Light       => Green,
             Log_Min_Open_Elapsed => False,
             Log_P12_Broken       =>
               Shadow.Log_P12_Broken or else Shadow.Log_Road_Alarmed),
        when Send_Barriers_Down =>
          (Shadow with delta
             Log_Barriers_Up => False,
             Log_P12_Broken  =>
               Shadow.Log_P12_Broken or else Shadow.Log_Road_Alarmed),
        when Send_Barriers_Up =>
          (Shadow with delta
             Log_Barriers_Down => False,
             Log_Barriers_Up   => False,
             Log_P12_Broken    =>
               Shadow.Log_P12_Broken or else Shadow.Log_Road_Alarmed),
        when Send_Alarm =>
          (Shadow with delta
             Log_Road_Alarmed => True,
             Log_P12_Broken   =>
               Shadow.Log_P12_Broken or else Shadow.Log_Road_Alarmed),
        when Send_Release | Start_Timer | Stop_Timer =>
          (Shadow with delta
             Log_P12_Broken =>
               Shadow.Log_P12_Broken or else Shadow.Log_Road_Alarmed))
   with Ghost, Global => null;

   --  Advances M1's ghost log shadow across one input and its ordered outputs.
   --  Implements: P9, P12, P14 (model/LiftBridge.tla lines 178-446)
   function Update_Shadow
     (Shadow  : Log_Shadow;
      Event   : Input;
      Actions : Action_List) return Log_Shadow
   is
     (case Actions.Count is
        when 0 =>
          Apply_Input (Shadow, Event),
        when 1 =>
          Apply_Action (Apply_Input (Shadow, Event), Actions.Items (1)),
        when 2 =>
          Apply_Action
            (Apply_Action (Apply_Input (Shadow, Event), Actions.Items (1)),
             Actions.Items (2)),
        when 3 =>
          Apply_Action
            (Apply_Action
               (Apply_Action (Apply_Input (Shadow, Event), Actions.Items (1)),
                Actions.Items (2)),
             Actions.Items (3)))
   with Ghost, Global => null;

   --  Implements: D15 (model/LiftBridge.tla line 1179)
   function Inv_Timers (S : State) return Boolean is
     (S.Timer_Running = (S.Phase in Closing | Reopening | Min_Open))
   with Ghost, Global => null;

   --  Implements: P9 (model/LiftBridge.tla lines 1141-1143)
   function Inv_P9_Structure
     (S      : State;
      Shadow : Log_Shadow) return Boolean
   is
     ((if Shadow.Log_Road_Light = Red then Shadow.Log_Min_Open_Elapsed)
      and then (if S.Phase = Min_Open then
                   Shadow.Log_Road_Light = Green and then S.Timer_Running))
   with Ghost, Global => null;

   --  Implements: P12 (model/LiftBridge.tla lines 1147-1150)
   function Inv_P12
     (S      : State;
      Shadow : Log_Shadow) return Boolean
   is
     (not Shadow.Log_P12_Broken
      and then (if Shadow.Log_Road_Alarmed then S.Phase = Fault))
   with Ghost, Global => null;

   --  Implements: P14 (model/LiftBridge.tla lines 1160-1161)
   function Inv_P14 (Shadow : Log_Shadow) return Boolean is
     (if Shadow.Log_Road_Light = Green then Shadow.Log_Barriers_Up)
   with Ghost, Global => null;

   --  Inductive strengthening relating M1 state to its ghost log shadow.
   --  Implements: P9, P12, P14, D6, D11, D15
   --  (model/LiftBridge.tla lines 1141-1143, 1147-1150, 1160-1161, 1179)
   function Shadow_Consistent
     (S      : State;
      Shadow : Log_Shadow) return Boolean
   is
     (Inv_Timers (S)
      and then Inv_P9_Structure (S, Shadow)
      and then Inv_P12 (S, Shadow)
      and then Inv_P14 (Shadow)
      and then (case S.Phase is
                  when Open =>
                    Shadow.Log_Span_Clear = S.Clear
                    and then Shadow.Log_Road_Light = Green
                    and then Shadow.Log_Barriers_Up
                    and then Shadow.Log_Min_Open_Elapsed,
                  when Closing | Closed | Reopening =>
                    Shadow.Log_Span_Clear = S.Clear
                    and then Shadow.Log_Road_Light = Red
                    and then Shadow.Log_Min_Open_Elapsed,
                  when Waiting_Clear =>
                    Shadow.Log_Span_Clear = S.Clear
                    and then Shadow.Log_Road_Light = Red
                    and then Shadow.Log_Barriers_Down
                    and then not Shadow.Log_Span_Clear
                    and then Shadow.Log_Min_Open_Elapsed,
                  when Min_Open =>
                    Shadow.Log_Span_Clear = S.Clear
                    and then Shadow.Log_Road_Light = Green
                    and then Shadow.Log_Barriers_Up,
                  when Fault =>
                    Shadow.Log_Road_Light = Red
                    and then Shadow.Log_Min_Open_Elapsed))
   with Ghost, Global => null;

   --  Inductive step lemma proving Inv_Timers, Inv_P9_Structure, Inv_P12,
   --  Inv_P14, and Shadow_Consistent are preserved by Step without adding
   --  ghost parameters to Step.
   --  Implements: P9, P12, P14, D15
   --  (model/LiftBridge.tla lines 1141-1143, 1147-1150, 1160-1161, 1179)
   procedure Prove_Step_Invariants
     (S      : State;
      Shadow : Log_Shadow;
      Event  : Input)
   with
     Ghost,
     Global => null,
     Pre    => Inv_Timers (S)
               and then Inv_P9_Structure (S, Shadow)
               and then Inv_P12 (S, Shadow)
               and then Inv_P14 (Shadow)
               and then Shadow_Consistent (S, Shadow),
     Post   => Inv_Timers (Step (S, Event).Next)
               and then Inv_P9_Structure
                 (Step (S, Event).Next,
                  Update_Shadow (Shadow, Event, Step (S, Event).Actions))
               and then Inv_P12
                 (Step (S, Event).Next,
                  Update_Shadow (Shadow, Event, Step (S, Event).Actions))
               and then Inv_P14
                 (Update_Shadow (Shadow, Event, Step (S, Event).Actions))
               and then Shadow_Consistent
                 (Step (S, Event).Next,
                  Update_Shadow (Shadow, Event, Step (S, Event).Actions));

end Road_Controller;
