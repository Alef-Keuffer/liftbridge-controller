pragma Ada_2022;

--  Pure SPARK clock-free fake road hardware (SPEC.md section 3.1).
--  Zero task declarations; Bridge owns Road_HW_Task and movement due times.
--  Implements: C2, C4, C5, C6, C8, D4, D14, D21, AS1, AS3, AS10, P11, P12, P14
package Road_Hardware with SPARK_Mode is

   type Light_State is (Green, Red);
   type Barrier_State is (Up, Lowering, Down, Raising);

   type State is record
      Road_Light     : Light_State   := Green;
      Barriers       : Barrier_State := Up;
      Span_Cars      : Natural       := 0;
      Movement_Count : Natural       := 0;
      Stuck_Movement : Natural       := 0;
   end record;

   function Initial_State (Stuck_Movement : Natural := 0) return State is
     (Road_Light     => Green,
      Barriers       => Up,
      Span_Cars      => 0,
      Movement_Count => 0,
      Stuck_Movement => Stuck_Movement)
   with Global => null;

   type Input is
     (Enter,
      Leave,
      Light_Red,
      Light_Green,
      Barriers_Down_Cmd,
      Barriers_Up_Cmd,
      Alarm_Cmd,
      Movement_Done);

   type Action is
     (Send_Span_Occupied,
      Send_Span_Clear,
      Send_Barriers_Down,
      Send_Barriers_Up,
      Reply_Green,
      Reply_Red,
      Reply_Entered,
      Reply_Stopped,
      Start_Movement);

   subtype Action_Count is Natural range 0 .. 3;
   subtype Action_Index is Positive range 1 .. 3;
   type Action_Array is array (Action_Index) of Action;

   type Action_List is record
      Count : Action_Count := 0;
      Items : Action_Array := [others => Reply_Stopped];
   end record;

   Empty_Actions : constant Action_List :=
     (Count => 0, Items => [others => Reply_Stopped]);

   type Decision is record
      Next    : State       := Initial_State;
      Actions : Action_List := Empty_Actions;
   end record;

   function Sat_Inc (N : Natural) return Natural is
     (if N < Natural'Last then N + 1 else Natural'Last)
   with Global => null;

   --  Implements: C2, C4, C8, D4, D21, AS1, AS10, P11, P12
   function Step (S : State; Event : Input) return Decision with
     Global         => null,
     Contract_Cases =>
       (Event = Enter
        and then S.Road_Light = Green
        and then S.Span_Cars = 0 =>
          Step'Result.Next = (S with delta Span_Cars => 1)
          and then Step'Result.Actions.Count = 2
          and then Step'Result.Actions.Items (1) = Send_Span_Occupied
          and then Step'Result.Actions.Items (2) = Reply_Entered,

        Event = Enter
        and then S.Road_Light = Green
        and then S.Span_Cars > 0
        and then S.Span_Cars < Natural'Last =>
          Step'Result.Next = (S with delta Span_Cars => S.Span_Cars + 1)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Reply_Entered,

        Event = Enter
        and then S.Road_Light = Red =>
          Step'Result.Next = S
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Reply_Stopped,

        Event = Leave
        and then S.Span_Cars = 1 =>
          Step'Result.Next = (S with delta Span_Cars => 0)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Send_Span_Clear,

        Event = Leave
        and then S.Span_Cars > 1 =>
          Step'Result.Next = (S with delta Span_Cars => S.Span_Cars - 1)
          and then Step'Result.Actions.Count = 0,

        Event = Light_Red =>
          Step'Result.Next = (S with delta Road_Light => Red)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Reply_Red,

        Event = Light_Green =>
          Step'Result.Next = (S with delta Road_Light => Green)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Reply_Green,

        Event = Barriers_Down_Cmd =>
          Step'Result.Next =
            (S with delta
               Barriers       => Lowering,
               Movement_Count => Sat_Inc (S.Movement_Count))
          and then
            (if Sat_Inc (S.Movement_Count) = S.Stuck_Movement then
                Step'Result.Actions.Count = 0
             else
                Step'Result.Actions.Count = 1
                and then Step'Result.Actions.Items (1) = Start_Movement),

        Event = Barriers_Up_Cmd =>
          Step'Result.Next =
            (S with delta
               Barriers       => Raising,
               Movement_Count => Sat_Inc (S.Movement_Count))
          and then
            (if Sat_Inc (S.Movement_Count) = S.Stuck_Movement then
                Step'Result.Actions.Count = 0
             else
                Step'Result.Actions.Count = 1
                and then Step'Result.Actions.Items (1) = Start_Movement),

        Event = Movement_Done
        and then S.Barriers = Lowering =>
          Step'Result.Next = (S with delta Barriers => Down)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Send_Barriers_Down,

        Event = Movement_Done
        and then S.Barriers = Raising =>
          Step'Result.Next = (S with delta Barriers => Up)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Send_Barriers_Up,

        Event = Alarm_Cmd =>
          Step'Result.Next = S
          and then Step'Result.Actions.Count = 0,

        others =>
          Step'Result.Next = S
          and then Step'Result.Actions.Count = 0);

   --  Physical P14 invariant matching model/LiftBridge.tla lines 1174-1175.
   --  Implements: P14
   function Inv_Phys_P14 (S : State) return Boolean is
     (if S.Road_Light = Green then S.Barriers = Up)
   with Ghost, Global => null;

   --  Conditional preservation lemma for Inv_Phys_P14 under M1 command
   --  discipline, keeping Road_Hardware.Step total.
   --  Implements: P14 (model/LiftBridge.tla lines 1174-1175)
   procedure Prove_Phys_P14 (S : State; Event : Input) with
     Ghost,
     Global => null,
     Pre    => Inv_Phys_P14 (S)
               and then (if Event = Light_Green then S.Barriers = Up)
               and then (if Event in Barriers_Down_Cmd | Barriers_Up_Cmd then
                            S.Road_Light = Red),
     Post   => Inv_Phys_P14 (Step (S, Event).Next);

end Road_Hardware;
