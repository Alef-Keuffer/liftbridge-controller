pragma Ada_2022;

--  Pure SPARK river controller decision interface (M2, SPEC.md section 3.3).
--  Zero task declarations; Bridge owns the Jorvik worker task.
--  Stub Step for #137; M2 transitions and TLA+ ghost invariants are filled in
--  by the downstream controller tickets.
--  Implements: D1, D5, D15
package River_Controller with SPARK_Mode is

   type Mode_Type is
     (Idle,
      Waiting,
      Entering,
      Passing,
      Confirming);

   type State is record
      Mode          : Mode_Type := Idle;
      Waiting       : Boolean   := False;
      Confirmed     : Boolean   := True;
      Timer_Running : Boolean   := False;
   end record;

   Initial_State : constant State :=
     (Mode          => Idle,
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

   function Step (S : State; Event : Input) return Decision with
     Global => null;

end River_Controller;
