pragma Ada_2022;

--  Pure SPARK road controller decision interface (M1, SPEC.md section 3.3).
--  Zero task declarations; Bridge owns the Jorvik worker task.
--  Stub Step for #137; M1 transitions and TLA+ ghost invariants are filled in
--  by the downstream controller tickets.
--  Implements: D1, D5, D15, D19
package Road_Controller with SPARK_Mode is

   type Mode_Type is
     (Open,
      Closing,
      Waiting_Clear,
      Closed,
      Reopening,
      Min_Open,
      Fault);

   type State is record
      Mode          : Mode_Type := Open;
      Clear         : Boolean   := True;
      Revoked       : Boolean   := False;
      Timer_Running : Boolean   := False;
   end record;

   Initial_State : constant State :=
     (Mode          => Open,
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

end Road_Controller;
