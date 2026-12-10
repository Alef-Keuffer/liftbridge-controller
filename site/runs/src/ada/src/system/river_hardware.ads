pragma Ada_2022;

--  Pure SPARK clock-free fake river hardware (SPEC.md section 3.1).
--  Zero task declarations; Bridge owns River_HW_Task.
--  Implements: C2, C7, D4, D12, D17, AS2, AS3, AS11
package River_Hardware with SPARK_Mode is

   type Signal_State is (Red, Green);

   type State is record
      Boat_Signal    : Signal_State := Red;
      Approach_Boats : Natural      := 0;
      Channel_Boats  : Natural      := 0;
   end record;

   Initial_State : constant State :=
     (Boat_Signal    => Red,
      Approach_Boats => 0,
      Channel_Boats  => 0);

   type Input is
     (Arrive,
      Pass,
      Turn_Back,
      Leave,
      Signal_Green_Cmd,
      Signal_Red_Cmd);

   type Action is
     (Send_Approach_Occupied,
      Send_Approach_Clear,
      Send_Channel_Occupied,
      Send_Channel_Clear,
      Send_Signal_Red,
      Reply_Green,
      Reply_Red,
      Reply_Passed,
      Reply_Stopped);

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

   --  Implements: C2, C7, D4, D12, D17, AS2, AS11
   function Step (S : State; Event : Input) return Decision with
     Global         => null,
     Contract_Cases =>
       (Event = Arrive
        and then S.Approach_Boats = 0 =>
          Step'Result.Next = (S with delta Approach_Boats => 1)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Send_Approach_Occupied,

        Event = Arrive
        and then S.Approach_Boats > 0
        and then S.Approach_Boats < Natural'Last =>
          Step'Result.Next =
            (S with delta Approach_Boats => S.Approach_Boats + 1)
          and then Step'Result.Actions.Count = 0,

        Event = Turn_Back
        and then S.Approach_Boats = 1 =>
          Step'Result.Next = (S with delta Approach_Boats => 0)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Send_Approach_Clear,

        Event = Turn_Back
        and then S.Approach_Boats > 1 =>
          Step'Result.Next =
            (S with delta Approach_Boats => S.Approach_Boats - 1)
          and then Step'Result.Actions.Count = 0,

        Event = Pass
        and then S.Boat_Signal = Green
        and then S.Approach_Boats = 1
        and then S.Channel_Boats = 0 =>
          Step'Result.Next =
            (S with delta Approach_Boats => 0, Channel_Boats => 1)
          and then Step'Result.Actions.Count = 3
          and then Step'Result.Actions.Items (1) = Send_Approach_Clear
          and then Step'Result.Actions.Items (2) = Send_Channel_Occupied
          and then Step'Result.Actions.Items (3) = Reply_Passed,

        Event = Pass
        and then S.Boat_Signal = Green
        and then S.Approach_Boats = 1
        and then S.Channel_Boats > 0
        and then S.Channel_Boats < Natural'Last =>
          Step'Result.Next =
            (S with delta
               Approach_Boats => 0,
               Channel_Boats  => S.Channel_Boats + 1)
          and then Step'Result.Actions.Count = 2
          and then Step'Result.Actions.Items (1) = Send_Approach_Clear
          and then Step'Result.Actions.Items (2) = Reply_Passed,

        Event = Pass
        and then S.Boat_Signal = Green
        and then S.Approach_Boats > 1
        and then S.Channel_Boats = 0 =>
          Step'Result.Next =
            (S with delta
               Approach_Boats => S.Approach_Boats - 1,
               Channel_Boats  => 1)
          and then Step'Result.Actions.Count = 2
          and then Step'Result.Actions.Items (1) = Send_Channel_Occupied
          and then Step'Result.Actions.Items (2) = Reply_Passed,

        Event = Pass
        and then S.Boat_Signal = Green
        and then S.Approach_Boats > 1
        and then S.Channel_Boats > 0
        and then S.Channel_Boats < Natural'Last =>
          Step'Result.Next =
            (S with delta
               Approach_Boats => S.Approach_Boats - 1,
               Channel_Boats  => S.Channel_Boats + 1)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Reply_Passed,

        Event = Pass
        and then S.Boat_Signal = Red =>
          Step'Result.Next = S
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Reply_Stopped,

        Event = Leave
        and then S.Channel_Boats = 1 =>
          Step'Result.Next = (S with delta Channel_Boats => 0)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Send_Channel_Clear,

        Event = Leave
        and then S.Channel_Boats > 1 =>
          Step'Result.Next =
            (S with delta Channel_Boats => S.Channel_Boats - 1)
          and then Step'Result.Actions.Count = 0,

        Event = Signal_Green_Cmd =>
          Step'Result.Next = (S with delta Boat_Signal => Green)
          and then Step'Result.Actions.Count = 1
          and then Step'Result.Actions.Items (1) = Reply_Green,

        Event = Signal_Red_Cmd =>
          Step'Result.Next = (S with delta Boat_Signal => Red)
          and then Step'Result.Actions.Count = 2
          and then Step'Result.Actions.Items (1) = Reply_Red
          and then Step'Result.Actions.Items (2) = Send_Signal_Red,

        others =>
          Step'Result.Next = S
          and then Step'Result.Actions.Count = 0);

end River_Hardware;
