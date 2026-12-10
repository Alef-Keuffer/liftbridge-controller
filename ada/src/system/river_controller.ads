pragma Ada_2022;

--  Pure SPARK river controller decision interface (M2, SPEC.md section 3.3,
--  Figure 5). Zero task declarations, zero I/O, and zero clock access;
--  Bridge owns River_Ctrl_Task.
--  Implements: J2, A2, E1, P2, P3, P4, P5, P6, P8, P13, D1, D3, D5, D7, D8,
--              D12, D14, D15, D16, D17, D18, D20, D22, AS11
package River_Controller with SPARK_Mode is

   --  All five M2 phases (Idle at rest; AS3).
   type Phase_Type is
     (Idle,
      Waiting,
      Entering,
      Passing,
      Confirming);

   type State is record
      Phase         : Phase_Type := Idle;
      Waiting       : Boolean    := False;
      Confirmed     : Boolean    := True;
      Timer_Running : Boolean    := False;
   end record;

   --  Implements: AS3, D15, D17 (model/LiftBridge.tla lines 124-127)
   Initial_State : constant State :=
     (Phase         => Idle,
      Waiting       => False,
      Confirmed     => True,
      Timer_Running => False);

   type Input is
     (Approach_Occupied,
      Approach_Clear,
      Channel_Occupied,
      Channel_Clear,
      Signal_Red,
      Granted,
      Timeout);

   type Timer_Kind is (Give_Up_Timer);

   type Action_Kind is
     (Send_Signal_Green,
      Send_Signal_Red,
      Send_Request,
      Send_Release,
      Start_Timer,
      Stop_Timer);

   type Action is record
      Kind  : Action_Kind := Stop_Timer;
      Timer : Timer_Kind  := Give_Up_Timer;
   end record;

   No_Action : constant Action :=
     (Kind => Stop_Timer, Timer => Give_Up_Timer);

   Act_Signal_Green : constant Action :=
     (Kind => Send_Signal_Green, Timer => Give_Up_Timer);

   Act_Signal_Red : constant Action :=
     (Kind => Send_Signal_Red, Timer => Give_Up_Timer);

   Act_Request : constant Action :=
     (Kind => Send_Request, Timer => Give_Up_Timer);

   Act_Release : constant Action :=
     (Kind => Send_Release, Timer => Give_Up_Timer);

   Act_Start_Give_Up_Timer : constant Action :=
     (Kind => Start_Timer, Timer => Give_Up_Timer);

   Act_Stop_Timer : constant Action :=
     (Kind => Stop_Timer, Timer => Give_Up_Timer);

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

   --  Pure M2 decision function (SPEC.md section 3.3, Figure 5;
   --  model/LiftBridge.tla lines 449-675).
   --  Implements: A2, E1, P2, P6, P8, P13, D5, D7, D12, D14, D15, D16, D17,
   --              D18, D20, AS11, AS12, T9, T10, T11, T12, T18, T19, T20,
   --              T22, T23, T24, T25, T35, T36
   function Step (S : State; Event : Input) return Decision with
     Global         => null,
     Contract_Cases =>
       (--  T9 (model/LiftBridge.tla lines 453-463):
        --  Idle -> Waiting: ApproachOccupied / waiting = true, Request
        --  Verifies: T9
        Event = Approach_Occupied and then S.Phase = Idle =>
          Step'Result.Next =
            (S with delta
               Phase   => Waiting,
               Waiting => True)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Act_Request,

        --  T22 (model/LiftBridge.tla lines 641-647):
        --  Internal in Waiting | Entering | Passing | Confirming:
        --  ApproachOccupied / waiting = true
        --  Verifies: T22
        Event = Approach_Occupied
        and then (S.Phase in Waiting | Entering | Passing | Confirming) =>
          Step'Result.Next = (S with delta Waiting => True)
          and then Step'Result.Actions.Count = 0,

        --  T10 (model/LiftBridge.tla lines 466-481):
        --  Waiting -> Entering: Granted / Signal(Green), StartTimer(BOAT_GIVE_UP)
        --  Verifies: T10
        Event = Granted and then S.Phase = Waiting =>
          Step'Result.Next =
            (S with delta
               Phase         => Entering,
               Timer_Running => True)
          and then Step'Result.Actions.Count = 2
          and then Step'Result.Actions.Items (1) = Act_Signal_Green
          and then Step'Result.Actions.Items (2) = Act_Start_Give_Up_Timer,

        --  T11 (model/LiftBridge.tla lines 484-501):
        --  Entering -> Passing: ChannelOccupied / Signal(Red), StopTimer, confirmed = false
        --  Verifies: T11
        Event = Channel_Occupied and then S.Phase = Entering =>
          Step'Result.Next =
            (S with delta
               Phase         => Passing,
               Confirmed     => False,
               Timer_Running => False)
          and then Step'Result.Actions.Count = 2
          and then Step'Result.Actions.Items (1) = Act_Signal_Red
          and then Step'Result.Actions.Items (2) = Act_Stop_Timer,

        --  T12_T24 (model/LiftBridge.tla lines 504-521; D20, AS12):
        --  Passing -> Waiting: ChannelClear [S.Confirmed and S.Waiting] / Request, Release
        --  Verifies: T12, T24, D20, AS12
        Event = Channel_Clear
        and then S.Phase = Passing
        and then S.Confirmed
        and then S.Waiting =>
          Step'Result.Next = (S with delta Phase => Waiting)
          and then Step'Result.Actions.Count = 2
          and then Step'Result.Actions.Items (1) = Act_Request
          and then Step'Result.Actions.Items (2) = Act_Release,

        --  T12_T25 (model/LiftBridge.tla lines 524-541):
        --  Passing -> Idle: ChannelClear [S.Confirmed and not S.Waiting] / Release
        --  Verifies: T12, T25
        Event = Channel_Clear
        and then S.Phase = Passing
        and then S.Confirmed
        and then not S.Waiting =>
          Step'Result.Next = (S with delta Phase => Idle)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Act_Release,

        --  T18 (model/LiftBridge.tla lines 571-585):
        --  Entering -> Confirming: Timeout / Signal(Red), confirmed = false
        --  (no StopTimer because the timer has just expired, D15)
        --  Verifies: T18
        Event = Timeout and then S.Phase = Entering =>
          Step'Result.Next =
            (S with delta
               Phase         => Confirming,
               Confirmed     => False,
               Timer_Running => False)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Act_Signal_Red,

        --  T19 (model/LiftBridge.tla lines 588-598; E1, P2, P13, D15, D16, AS11):
        --  Confirming -> Passing: ChannelOccupied (0 actions; no StopTimer
        --  since no timer runs in Confirming, no Signal(Red) since T18 already
        --  sent it, no Release; Confirmed, Waiting, and Timer_Running unchanged)
        --  Verifies: T19, E1, P2, P13, D15, D16, AS11
        Event = Channel_Occupied and then S.Phase = Confirming =>
          Step'Result.Next = (S with delta Phase => Passing)
          and then Step'Result.Actions.Count = 0,

        --  T20_T24 (model/LiftBridge.tla lines 601-618; D20, AS12):
        --  Confirming -> Waiting: SignalRed [S.Waiting] / confirmed = true, Request, Release
        --  Verifies: T20, T24, D20, AS12
        Event = Signal_Red
        and then S.Phase = Confirming
        and then S.Waiting =>
          Step'Result.Next =
            (S with delta
               Phase     => Waiting,
               Confirmed => True)
          and then Step'Result.Actions.Count = 2
          and then Step'Result.Actions.Items (1) = Act_Request
          and then Step'Result.Actions.Items (2) = Act_Release,

        --  T20_T25 (model/LiftBridge.tla lines 621-638):
        --  Confirming -> Idle: SignalRed [not S.Waiting] / confirmed = true, Release
        --  Verifies: T20, T25
        Event = Signal_Red
        and then S.Phase = Confirming
        and then not S.Waiting =>
          Step'Result.Next =
            (S with delta
               Phase     => Idle,
               Confirmed => True)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Act_Release,

        --  T23 (model/LiftBridge.tla lines 650-655):
        --  ApproachClear / waiting = false in all five M2 phases
        --  Verifies: T23
        Event = Approach_Clear =>
          Step'Result.Next = (S with delta Waiting => False)
          and then Step'Result.Actions.Count = 0,

        --  T35 (model/LiftBridge.tla lines 544-555):
        --  Passing -> Confirming: ChannelClear [not S.Confirmed]
        --  Verifies: T35
        Event = Channel_Clear
        and then S.Phase = Passing
        and then not S.Confirmed =>
          Step'Result.Next = (S with delta Phase => Confirming)
          and then Step'Result.Actions.Count = 0,

        --  T36 (model/LiftBridge.tla lines 558-568):
        --  Passing internal: SignalRed / confirmed = true
        --  Verifies: T36
        Event = Signal_Red and then S.Phase = Passing =>
          Step'Result.Next = (S with delta Confirmed => True)
          and then Step'Result.Actions.Count = 0,

        --  D14 (model/LiftBridge.tla lines 658-674): ignore unexpected messages
        --  Verifies: D14
        others =>
          Step'Result.Next = S
          and then Step'Result.Actions.Count = 0);

   --  Ghost log shadow and TLA+ local invariants (ADR-0011, ADR-0014, #123).
   type Signal_Red_State_Type is (Init, Green, Red_Cmd, Red_Confirmed)
   with Ghost;

   type Log_Shadow is record
      Log_Signal_Red_State : Signal_Red_State_Type := Init;
      Log_P13_Broken       : Boolean               := False;
   end record with Ghost;

   --  Implements: AS3, P13 (model/LiftBridge.tla lines 159-160)
   Initial_Shadow : constant Log_Shadow :=
     (Log_Signal_Red_State => Init,
      Log_P13_Broken       => False)
   with Ghost;

   function Apply_Input
     (Shadow : Log_Shadow;
      Event  : Input) return Log_Shadow
   is
     (if Event = Signal_Red and then Shadow.Log_Signal_Red_State = Red_Cmd then
         (Shadow with delta Log_Signal_Red_State => Red_Confirmed)
      else
         Shadow)
   with Ghost, Global => null;

   function Apply_Action
     (Shadow : Log_Shadow;
      Act    : Action) return Log_Shadow
   is
     (case Act.Kind is
        when Send_Signal_Green =>
          (Shadow with delta Log_Signal_Red_State => Green),
        when Send_Signal_Red =>
          (Shadow with delta Log_Signal_Red_State => Red_Cmd),
        when Send_Release =>
          (Log_Signal_Red_State => Init,
           Log_P13_Broken       =>
             Shadow.Log_P13_Broken
             or else Shadow.Log_Signal_Red_State /= Red_Confirmed),
        when Send_Request | Start_Timer | Stop_Timer =>
          Shadow)
   with Ghost, Global => null;

   --  Advances M2's ghost log shadow across one input and its ordered outputs.
   --  Implements: P13 (model/LiftBridge.tla lines 475-674)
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

   --  Implements: D15 (model/LiftBridge.tla line 1180)
   function Inv_Timers (S : State) return Boolean is
     (S.Timer_Running = (S.Phase = Entering))
   with Ghost, Global => null;

   --  Implements: P13 (model/LiftBridge.tla lines 1155-1156)
   function Inv_P13 (Shadow : Log_Shadow) return Boolean is
     (not Shadow.Log_P13_Broken)
   with Ghost, Global => null;

   --  Inductive strengthening relating M2 state to its ghost log shadow.
   --  Implements: P13, D15 (model/LiftBridge.tla lines 1155-1156, 1180)
   function Shadow_Consistent
     (S      : State;
      Shadow : Log_Shadow) return Boolean
   is
     (Inv_Timers (S)
      and then Inv_P13 (Shadow)
      and then (case S.Phase is
                  when Idle | Waiting =>
                    Shadow.Log_Signal_Red_State = Init,
                  when Entering =>
                    Shadow.Log_Signal_Red_State = Green,
                  when Passing =>
                    (if S.Confirmed then
                        Shadow.Log_Signal_Red_State = Red_Confirmed
                     else
                        Shadow.Log_Signal_Red_State in Red_Cmd | Red_Confirmed),
                  when Confirming =>
                    not S.Confirmed
                    and then Shadow.Log_Signal_Red_State
                               in Red_Cmd | Red_Confirmed))
   with Ghost, Global => null;

   --  Inductive step lemma proving Inv_Timers, Inv_P13, and Shadow_Consistent
   --  are preserved by Step without adding ghost parameters to Step.
   --  Implements: P13, D15 (model/LiftBridge.tla lines 1155-1156, 1180)
   procedure Prove_Step_Invariants
     (S      : State;
      Shadow : Log_Shadow;
      Event  : Input)
   with
     Ghost,
     Global => null,
     Pre    => Inv_Timers (S)
               and then Inv_P13 (Shadow)
               and then Shadow_Consistent (S, Shadow),
     Post   => Inv_Timers (Step (S, Event).Next)
               and then Inv_P13
                 (Update_Shadow (Shadow, Event, Step (S, Event).Actions))
               and then Shadow_Consistent
                 (Step (S, Event).Next,
                  Update_Shadow (Shadow, Event, Step (S, Event).Actions));

end River_Controller;
