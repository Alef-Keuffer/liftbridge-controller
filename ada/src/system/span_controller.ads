pragma Ada_2022;

--  Pure SPARK span controller decision interface (M3, SPEC.md section 3.3,
--  Figure 6). Zero task declarations, zero I/O, and zero clock access;
--  Bridge owns Span_Ctrl_Task.
--  Implements: J2, A2, E3, P1, P2, P3, P4, P5, P8, P11, P12, D1, D2, D3, D5,
--              D6, D8, D14, D15, D18, D19, D20, D22, X9, X14
package Span_Controller with SPARK_Mode is

   --  M3 phases (Road_Holds at rest; AS3; latched Fault per D6, X9).
   type Phase_Type is
     (Road_Holds,
      Revoking,
      Raising,
      River_Holds,
      Lowering,
      Fault);

   type State is record
      Phase         : Phase_Type := Road_Holds;
      Requested     : Boolean    := False;
      Timer_Running : Boolean    := False;
   end record;

   --  Implements: AS3, D3, D15, D18 (model/LiftBridge.tla lines 130-132)
   Initial_State : constant State :=
     (Phase         => Road_Holds,
      Requested     => False,
      Timer_Running => False);

   type Input is
     (Request,
      Release_Road,
      Release_River,
      Raised,
      Down,
      Timeout);

   type Timer_Kind is (Span_Timer);

   type Action_Kind is
     (Send_Revoke,
      Send_Granted_Road,
      Send_Granted_River,
      Send_Motor_Raise,
      Send_Motor_Lower,
      Send_Alarm,
      Start_Timer,
      Stop_Timer);

   type Action is record
      Kind  : Action_Kind := Stop_Timer;
      Timer : Timer_Kind  := Span_Timer;
   end record;

   No_Action : constant Action :=
     (Kind => Stop_Timer, Timer => Span_Timer);

   Act_Revoke : constant Action :=
     (Kind => Send_Revoke, Timer => Span_Timer);

   Act_Granted_Road : constant Action :=
     (Kind => Send_Granted_Road, Timer => Span_Timer);

   Act_Granted_River : constant Action :=
     (Kind => Send_Granted_River, Timer => Span_Timer);

   Act_Motor_Raise : constant Action :=
     (Kind => Send_Motor_Raise, Timer => Span_Timer);

   Act_Motor_Lower : constant Action :=
     (Kind => Send_Motor_Lower, Timer => Span_Timer);

   Act_Alarm : constant Action :=
     (Kind => Send_Alarm, Timer => Span_Timer);

   Act_Start_Span_Timer : constant Action :=
     (Kind => Start_Timer, Timer => Span_Timer);

   Act_Stop_Timer : constant Action :=
     (Kind => Stop_Timer, Timer => Span_Timer);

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

   --  Pure M3 decision function (SPEC.md section 3.3, Figure 6;
   --  model/LiftBridge.tla lines 677-870).
   --  Implements: A2, E3, P4, P5, P8, P11, P12, T13, T14, T15, T16, T17,
   --              T28, T29, T30, T34, D2, D3, D5, D6, D14, D15, D18, D19,
   --              D20, X9, X14, AS12
   function Step (S : State; Event : Input) return Decision with
     Global         => null,
     Post           =>
       --  Implements: P11, D19 (alarm emitted iff timeout in Raising/Lowering)
       Emits_Alarm (Step'Result.Actions)
         = (Event = Timeout and then S.Phase in Raising | Lowering)
       --  Implements: D6, D14 (Fault latches and emits nothing;
       --  model/LiftBridge.tla lines 840-851)
       and then (if S.Phase = Fault then
                   Step'Result.Next = S
                   and then Step'Result.Actions.Count = 0),
     Contract_Cases =>
       (--  T13 (model/LiftBridge.tla lines 681-694):
        --  RoadHolds -> Revoking: Request / Revoke
        --  Verifies: T13
        Event = Request and then S.Phase = Road_Holds =>
          Step'Result.Next = (S with delta Phase => Revoking)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Act_Revoke,

        --  T30 (model/LiftBridge.tla lines 821-836: T30a/T30b):
        --  Internal in River_Holds | Lowering: Request / requested = true
        --  (Request in Revoking | Raising | Fault falls into others; D6, D14,
        --  lines 840-851, 858)
        --  Verifies: T30
        Event = Request and then (S.Phase in River_Holds | Lowering) =>
          Step'Result.Next = (S with delta Requested => True)
          and then Step'Result.Actions.Count = 0,

        --  T14 (model/LiftBridge.tla lines 697-712):
        --  Revoking -> Raising: Release(Road) / Motor(Raise), StartTimer(SPAN_TIME)
        --  Verifies: T14
        Event = Release_Road and then S.Phase = Revoking =>
          Step'Result.Next =
            (S with delta
               Phase         => Raising,
               Timer_Running => True)
          and then Step'Result.Actions.Count = 2
          and then Step'Result.Actions.Items (1) = Act_Motor_Raise
          and then Step'Result.Actions.Items (2) = Act_Start_Span_Timer,

        --  T15 (model/LiftBridge.tla lines 715-730):
        --  Raising -> RiverHolds: Raised / StopTimer, Granted(River)
        --  Verifies: T15
        Event = Raised and then S.Phase = Raising =>
          Step'Result.Next =
            (S with delta
               Phase         => River_Holds,
               Timer_Running => False)
          and then Step'Result.Actions.Count = 2
          and then Step'Result.Actions.Items (1) = Act_Stop_Timer
          and then Step'Result.Actions.Items (2) = Act_Granted_River,

        --  T16 (model/LiftBridge.tla lines 733-748):
        --  RiverHolds -> Lowering: Release(River) / Motor(Lower), StartTimer(SPAN_TIME)
        --  Verifies: T16
        Event = Release_River and then S.Phase = River_Holds =>
          Step'Result.Next =
            (S with delta
               Phase         => Lowering,
               Timer_Running => True)
          and then Step'Result.Actions.Count = 2
          and then Step'Result.Actions.Items (1) = Act_Motor_Lower
          and then Step'Result.Actions.Items (2) = Act_Start_Span_Timer,

        --  T34 (model/LiftBridge.tla lines 770-786; D20, AS12):
        --  Lowering -> Revoking: Down [S.Requested] / StopTimer, Revoke, Granted(Road), requested = false
        --  Verifies: T34, D20, AS12
        Event = Down and then S.Phase = Lowering and then S.Requested =>
          Step'Result.Next =
            (S with delta
               Phase         => Revoking,
               Requested     => False,
               Timer_Running => False)
          and then Step'Result.Actions.Count = 3
          and then Step'Result.Actions.Items (1) = Act_Stop_Timer
          and then Step'Result.Actions.Items (2) = Act_Revoke
          and then Step'Result.Actions.Items (3) = Act_Granted_Road,

        --  T17 (model/LiftBridge.tla lines 751-767):
        --  Lowering -> RoadHolds: Down [not S.Requested] / StopTimer, Granted(Road)
        --  Verifies: T17
        Event = Down and then S.Phase = Lowering and then not S.Requested =>
          Step'Result.Next =
            (S with delta
               Phase         => Road_Holds,
               Timer_Running => False)
          and then Step'Result.Actions.Count = 2
          and then Step'Result.Actions.Items (1) = Act_Stop_Timer
          and then Step'Result.Actions.Items (2) = Act_Granted_Road,

        --  T28 (model/LiftBridge.tla lines 789-802; E3, P11, P12, D6, D19):
        --  Raising -> Fault: Timeout / Alarm
        --  Verifies: T28, E3, P11, P12, D6, D19
        Event = Timeout and then S.Phase = Raising =>
          Step'Result.Next =
            (S with delta
               Phase         => Fault,
               Timer_Running => False)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Act_Alarm,

        --  T29 (model/LiftBridge.tla lines 805-818; E3, P11, P12, D6, D19):
        --  Lowering -> Fault: Timeout / Alarm (keeps any pending Requested)
        --  Verifies: T29, E3, P11, P12, D6, D19
        Event = Timeout and then S.Phase = Lowering =>
          Step'Result.Next =
            (S with delta
               Phase         => Fault,
               Timer_Running => False)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Act_Alarm,

        --  D6, D14 (model/LiftBridge.tla lines 840-870: SpanFaultIgnore and
        --  SpanUnexpectedIgnore): ignore every input in Fault and unexpected
        --  messages outside Fault
        --  Verifies: D6, D14
        others =>
          Step'Result.Next = S
          and then Step'Result.Actions.Count = 0);

   --  Ghost log shadow and TLA+ local invariants (ADR-0014, #144).
   type Span_Pos_Type is (Pos_Down, Pos_Rising, Pos_Raised, Pos_Lowering)
   with Ghost;

   type Log_Shadow is record
      Log_Span_Pos     : Span_Pos_Type := Pos_Down;
      Log_Span_Alarmed : Boolean       := False;
      Log_P12_Broken   : Boolean       := False;
   end record with Ghost;

   --  Implements: AS3 (model/LiftBridge.tla lines 148, 157-158)
   Initial_Shadow : constant Log_Shadow :=
     (Log_Span_Pos     => Pos_Down,
      Log_Span_Alarmed => False,
      Log_P12_Broken   => False)
   with Ghost;

   function Apply_Input
     (Shadow : Log_Shadow;
      Event  : Input) return Log_Shadow
   is
     (case Event is
        when Raised =>
          (Shadow with delta Log_Span_Pos => Pos_Raised),
        when Down =>
          (Shadow with delta Log_Span_Pos => Pos_Down),
        when Request | Release_Road | Release_River | Timeout =>
          Shadow)
   with Ghost, Global => null;

   function Apply_Action
     (Shadow : Log_Shadow;
      Act    : Action) return Log_Shadow
   is
     (case Act.Kind is
        when Send_Motor_Raise =>
          (Shadow with delta
             Log_Span_Pos   => Pos_Rising,
             Log_P12_Broken =>
               Shadow.Log_P12_Broken or else Shadow.Log_Span_Alarmed),
        when Send_Motor_Lower =>
          (Shadow with delta
             Log_Span_Pos   => Pos_Lowering,
             Log_P12_Broken =>
               Shadow.Log_P12_Broken or else Shadow.Log_Span_Alarmed),
        when Send_Alarm =>
          (Shadow with delta
             Log_Span_Alarmed => True,
             Log_P12_Broken   =>
               Shadow.Log_P12_Broken or else Shadow.Log_Span_Alarmed),
        when Send_Revoke
           | Send_Granted_Road
           | Send_Granted_River
           | Start_Timer
           | Stop_Timer =>
          (Shadow with delta
             Log_P12_Broken =>
               Shadow.Log_P12_Broken or else Shadow.Log_Span_Alarmed))
   with Ghost, Global => null;

   --  Advances M3's ghost log shadow across one input and its ordered outputs.
   --  Implements: P12 (model/LiftBridge.tla lines 688-870)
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

   --  Implements: D15 (model/LiftBridge.tla line 1181)
   function Inv_Timers (S : State) return Boolean is
     (S.Timer_Running = (S.Phase in Raising | Lowering))
   with Ghost, Global => null;

   --  Implements: P12 (model/LiftBridge.tla lines 1147-1150)
   function Inv_P12
     (S      : State;
      Shadow : Log_Shadow) return Boolean
   is
     (not Shadow.Log_P12_Broken
      and then (if Shadow.Log_Span_Alarmed then S.Phase = Fault))
   with Ghost, Global => null;

   --  Inductive strengthening relating M3 state to its ghost log shadow.
   --  Implements: P12, D6, D15 (model/LiftBridge.tla lines 1147-1150, 1181)
   function Shadow_Consistent
     (S      : State;
      Shadow : Log_Shadow) return Boolean
   is
     (Inv_Timers (S) and then Inv_P12 (S, Shadow))
   with Ghost, Global => null;

   --  Inductive step lemma proving Inv_Timers, Inv_P12, and Shadow_Consistent
   --  are preserved by Step without adding ghost parameters to Step.
   --  Implements: P12, D15 (model/LiftBridge.tla lines 1147-1150, 1181)
   procedure Prove_Step_Invariants
     (S      : State;
      Shadow : Log_Shadow;
      Event  : Input)
   with
     Ghost,
     Global => null,
     Pre    => Inv_Timers (S)
               and then Inv_P12 (S, Shadow)
               and then Shadow_Consistent (S, Shadow),
     Post   => Inv_Timers (Step (S, Event).Next)
               and then Inv_P12
                 (Step (S, Event).Next,
                  Update_Shadow (Shadow, Event, Step (S, Event).Actions))
               and then Shadow_Consistent
                 (Step (S, Event).Next,
                  Update_Shadow (Shadow, Event, Step (S, Event).Actions));

end Span_Controller;
