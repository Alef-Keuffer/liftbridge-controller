pragma Ada_2022;

--  Pure SPARK clock-free fake span hardware (SPEC.md section 3.1).
--  Zero task declarations; Bridge owns Span_HW_Task and movement due times.
--  Implements: C2, D4, D14, AS3, P11, P12
package Span_Hardware with SPARK_Mode is

   type Span_Position is (Down, Raising, Raised, Lowering);

   type State is record
      Span_Pos       : Span_Position := Down;
      Movement_Count : Natural       := 0;
      Stuck_Movement : Natural       := 0;
   end record;

   function Initial_State (Stuck_Movement : Natural := 0) return State is
     (Span_Pos       => Down,
      Movement_Count => 0,
      Stuck_Movement => Stuck_Movement)
   with Global => null;

   type Input is
     (Motor_Raise,
      Motor_Lower,
      Alarm_Cmd,
      Movement_Done);

   type Action is
     (Send_Raised,
      Send_Down,
      Start_Movement);

   subtype Action_Count is Natural range 0 .. 3;
   subtype Action_Index is Positive range 1 .. 3;
   type Action_Array is array (Action_Index) of Action;

   type Action_List is record
      Count : Action_Count := 0;
      Items : Action_Array := [others => Start_Movement];
   end record;

   Empty_Actions : constant Action_List :=
     (Count => 0, Items => [others => Start_Movement]);

   type Decision is record
      Next    : State       := Initial_State;
      Actions : Action_List := Empty_Actions;
   end record;

   function Sat_Inc (N : Natural) return Natural is
     (if N < Natural'Last then N + 1 else Natural'Last)
   with Global => null;

   --  Implements: C2, D4, P11, P12
   function Step (S : State; Event : Input) return Decision with
     Global         => null,
     Contract_Cases =>
       (Event = Motor_Raise =>
          Step'Result.Next =
            (S with delta
               Span_Pos       => Raising,
               Movement_Count => Sat_Inc (S.Movement_Count))
          and then
            (if Sat_Inc (S.Movement_Count) = S.Stuck_Movement then
                Step'Result.Actions.Count = 0
             else
                Step'Result.Actions.Count = 1
                and then Step'Result.Actions.Items (1) = Start_Movement),

        Event = Motor_Lower =>
          Step'Result.Next =
            (S with delta
               Span_Pos       => Lowering,
               Movement_Count => Sat_Inc (S.Movement_Count))
          and then
            (if Sat_Inc (S.Movement_Count) = S.Stuck_Movement then
                Step'Result.Actions.Count = 0
             else
                Step'Result.Actions.Count = 1
                and then Step'Result.Actions.Items (1) = Start_Movement),

        Event = Movement_Done
        and then S.Span_Pos = Raising =>
          Step'Result.Next = (S with delta Span_Pos => Raised)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Send_Raised,

        Event = Movement_Done
        and then S.Span_Pos = Lowering =>
          Step'Result.Next = (S with delta Span_Pos => Down)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Send_Down,

        Event = Alarm_Cmd =>
          Step'Result.Next = S
          and then Step'Result.Actions.Count = 0,

        others =>
          Step'Result.Next = S
          and then Step'Result.Actions.Count = 0);

end Span_Hardware;
