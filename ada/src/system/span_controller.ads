pragma Ada_2022;

--  Pure SPARK span controller decision interface (M3, SPEC.md section 3.3).
--  Zero task declarations; Bridge owns the Jorvik worker task.
--  Stub Step for #137; M3 transitions and TLA+ ghost invariants are filled in
--  by the downstream controller tickets.
--  Implements: D1, D2, D3, D5, D15, D19
package Span_Controller with SPARK_Mode is

   type Mode_Type is
     (Road_Holds,
      Revoking,
      Raising,
      River_Holds,
      Lowering,
      Fault);

   type State is record
      Mode          : Mode_Type := Road_Holds;
      Requested     : Boolean   := False;
      Timer_Running : Boolean   := False;
   end record;

   Initial_State : constant State :=
     (Mode          => Road_Holds,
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

end Span_Controller;
