pragma Ada_2022;
with AUnit.Assertions; use AUnit.Assertions;
with River_Hardware;
with Road_Hardware;
with Span_Hardware;

package body Hardware_Tests is

   use type River_Hardware.Action;
   use type River_Hardware.Signal_State;
   use type Road_Hardware.Action;
   use type Road_Hardware.Barrier_State;
   use type Road_Hardware.Light_State;
   use type Span_Hardware.Action;
   use type Span_Hardware.Span_Position;

   --  TEST.md criterion 1 check 1: river hardware channel count
   --  Verifies: D12, AS2
   procedure Test_River_Channel_Count
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S : River_Hardware.State := River_Hardware.Initial_State;
      D : River_Hardware.Decision;
   begin
      --  Two boats arrive at the approach
      D := River_Hardware.Step (S, River_Hardware.Arrive);
      S := D.Next;
      Assert (D.Actions.Count = 1
              and then D.Actions.Items (1) = River_Hardware.Send_Approach_Occupied,
              "first Arrive sends ApproachOccupied");

      D := River_Hardware.Step (S, River_Hardware.Arrive);
      S := D.Next;
      Assert (D.Actions.Count = 0 and then S.Approach_Boats = 2,
              "second Arrive increments approach count with no message");

      --  Boat signal turns green
      D := River_Hardware.Step (S, River_Hardware.Signal_Green_Cmd);
      S := D.Next;
      Assert (S.Boat_Signal = River_Hardware.Green
              and then D.Actions.Count = 1
              and then D.Actions.Items (1) = River_Hardware.Reply_Green,
              "Signal(Green) sets signal green and notifies environment");

      --  First Pass while green: ChannelOccupied once, no ApproachClear yet
      D := River_Hardware.Step (S, River_Hardware.Pass);
      S := D.Next;
      Assert (S.Approach_Boats = 1 and then S.Channel_Boats = 1,
              "first Pass moves one boat from approach to channel");
      Assert (D.Actions.Count = 2
              and then D.Actions.Items (1) = River_Hardware.Send_Channel_Occupied
              and then D.Actions.Items (2) = River_Hardware.Reply_Passed,
              "first Pass emits ChannelOccupied once and replies Passed");

      --  Second Pass while green: no second ChannelOccupied; ApproachClear now
      D := River_Hardware.Step (S, River_Hardware.Pass);
      S := D.Next;
      Assert (S.Approach_Boats = 0 and then S.Channel_Boats = 2,
              "second Pass moves second boat into channel");
      Assert (D.Actions.Count = 2
              and then D.Actions.Items (1) = River_Hardware.Send_Approach_Clear
              and then D.Actions.Items (2) = River_Hardware.Reply_Passed,
              "second Pass emits ApproachClear and Passed without second ChannelOccupied");

      --  First Leave: channel still has 1 boat, nothing sent
      D := River_Hardware.Step (S, River_Hardware.Leave);
      S := D.Next;
      Assert (S.Channel_Boats = 1 and then D.Actions.Count = 0,
              "first Leave sends nothing while one boat stays in channel");

      --  Second Leave: channel now clear -> ChannelClear
      D := River_Hardware.Step (S, River_Hardware.Leave);
      S := D.Next;
      Assert (S.Channel_Boats = 0
              and then D.Actions.Count = 1
              and then D.Actions.Items (1) = River_Hardware.Send_Channel_Clear,
              "second Leave emits ChannelClear");
   end Test_River_Channel_Count;

   --  TEST.md criterion 1 check 2: road hardware road-light check
   --  Verifies: AS1
   procedure Test_Road_Light_Check
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S : Road_Hardware.State := Road_Hardware.Initial_State;
      D : Road_Hardware.Decision;
   begin
      --  Turn road light red
      D := Road_Hardware.Step (S, Road_Hardware.Light_Red);
      S := D.Next;
      Assert (S.Road_Light = Road_Hardware.Red
              and then D.Actions.Count = 1
              and then D.Actions.Items (1) = Road_Hardware.Reply_Red,
              "Light(Red) sets road light red and notifies environment");

      --  Enter while red -> Stopped, nothing to road controller, car count unchanged
      D := Road_Hardware.Step (S, Road_Hardware.Enter);
      S := D.Next;
      Assert (S.Span_Cars = 0
              and then D.Actions.Count = 1
              and then D.Actions.Items (1) = Road_Hardware.Reply_Stopped,
              "Enter while red replies Stopped with count unchanged and nothing to controller");

      --  Turn road light green
      D := Road_Hardware.Step (S, Road_Hardware.Light_Green);
      S := D.Next;
      Assert (S.Road_Light = Road_Hardware.Green
              and then D.Actions.Count = 1
              and then D.Actions.Items (1) = Road_Hardware.Reply_Green,
              "Light(Green) sets road light green and notifies environment");

      --  Enter while green -> SpanOccupied and Entered
      D := Road_Hardware.Step (S, Road_Hardware.Enter);
      S := D.Next;
      Assert (S.Span_Cars = 1
              and then D.Actions.Count = 2
              and then D.Actions.Items (1) = Road_Hardware.Send_Span_Occupied
              and then D.Actions.Items (2) = Road_Hardware.Reply_Entered,
              "Enter while green increments count, emits SpanOccupied, and replies Entered");
   end Test_Road_Light_Check;

   --  TEST.md criterion 1 check 3: river hardware boat-signal check
   --  Verifies: AS2, D17
   procedure Test_River_Boat_Signal_Check
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S : River_Hardware.State := River_Hardware.Initial_State;
      D : River_Hardware.Decision;
   begin
      --  Boat waits at approach, signal turns green then red
      D := River_Hardware.Step (S, River_Hardware.Arrive);
      S := D.Next;
      D := River_Hardware.Step (S, River_Hardware.Signal_Green_Cmd);
      S := D.Next;
      D := River_Hardware.Step (S, River_Hardware.Signal_Red_Cmd);
      S := D.Next;
      Assert (S.Boat_Signal = River_Hardware.Red
              and then D.Actions.Count = 2
              and then D.Actions.Items (1) = River_Hardware.Reply_Red
              and then D.Actions.Items (2) = River_Hardware.Send_Signal_Red,
              "Signal(Red) notifies Red and sends SignalRed immediately");

      --  Pass while red -> Stopped, no ApproachClear, no ChannelOccupied, counts unchanged
      D := River_Hardware.Step (S, River_Hardware.Pass);
      S := D.Next;
      Assert (S.Approach_Boats = 1 and then S.Channel_Boats = 0,
              "Pass while red leaves approach and channel counts unchanged");
      Assert (D.Actions.Count = 1
              and then D.Actions.Items (1) = River_Hardware.Reply_Stopped,
              "Pass while red replies Stopped and sends nothing to river controller");
   end Test_River_Boat_Signal_Check;

   --  Additional checks: single-boat Pass ordering (D17) and TurnBack while red
   --  Verifies: D17, AS2
   procedure Test_River_Single_Pass_And_Turn_Back
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S : River_Hardware.State := River_Hardware.Initial_State;
      D : River_Hardware.Decision;
   begin
      --  TurnBack while red clears approach
      D := River_Hardware.Step (S, River_Hardware.Arrive);
      S := D.Next;
      D := River_Hardware.Step (S, River_Hardware.Turn_Back);
      S := D.Next;
      Assert (S.Approach_Boats = 0
              and then D.Actions.Count = 1
              and then D.Actions.Items (1) = River_Hardware.Send_Approach_Clear,
              "TurnBack while red emits ApproachClear");

      --  Single boat Pass while green emits ApproachClear before ChannelOccupied
      D := River_Hardware.Step (S, River_Hardware.Arrive);
      S := D.Next;
      D := River_Hardware.Step (S, River_Hardware.Signal_Green_Cmd);
      S := D.Next;
      D := River_Hardware.Step (S, River_Hardware.Pass);
      S := D.Next;
      Assert (S.Approach_Boats = 0 and then S.Channel_Boats = 1,
              "single Pass transfers boat from approach to channel");
      Assert (D.Actions.Count = 3
              and then D.Actions.Items (1) = River_Hardware.Send_Approach_Clear
              and then D.Actions.Items (2) = River_Hardware.Send_Channel_Occupied
              and then D.Actions.Items (3) = River_Hardware.Reply_Passed,
              "ApproachClear precedes ChannelOccupied then Passed (D17)");
   end Test_River_Single_Pass_And_Turn_Back;

   --  Road hardware barriers movement, car exit while barriers down, stuck & alarm
   --  Verifies: C4, C8, D4, D21, P11, P12
   procedure Test_Road_Barriers_And_Fault
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S : Road_Hardware.State := Road_Hardware.Initial_State (Stuck_Movement => 2);
      D : Road_Hardware.Decision;
   begin
      --  Car enters while green, road closes, car exits while barrier lowers
      D := Road_Hardware.Step (S, Road_Hardware.Enter);
      S := D.Next;
      D := Road_Hardware.Step (S, Road_Hardware.Light_Red);
      S := D.Next;
      D := Road_Hardware.Step (S, Road_Hardware.Barriers_Down_Cmd);
      S := D.Next;
      Assert (S.Barriers = Road_Hardware.Lowering
              and then S.Movement_Count = 1
              and then D.Actions.Count = 1
              and then D.Actions.Items (1) = Road_Hardware.Start_Movement,
              "movement 1 starts barrier lowering");

      --  Alarm is warning-only and leaves in-flight movement intact
      D := Road_Hardware.Step (S, Road_Hardware.Alarm_Cmd);
      S := D.Next;
      Assert (S.Barriers = Road_Hardware.Lowering and then D.Actions.Count = 0,
              "Alarm does not cancel in-flight barrier movement");

      --  Car leaves off far end while barrier lowers
      D := Road_Hardware.Step (S, Road_Hardware.Leave);
      S := D.Next;
      Assert (S.Span_Cars = 0
              and then D.Actions.Count = 1
              and then D.Actions.Items (1) = Road_Hardware.Send_Span_Clear,
              "car leaving off far end emits SpanClear");

      --  Movement 1 finishes
      D := Road_Hardware.Step (S, Road_Hardware.Movement_Done);
      S := D.Next;
      Assert (S.Barriers = Road_Hardware.Down
              and then D.Actions.Count = 1
              and then D.Actions.Items (1) = Road_Hardware.Send_Barriers_Down,
              "Movement_Done emits BarriersDown");

      --  Movement 2 is stuck: Start_Movement omitted
      D := Road_Hardware.Step (S, Road_Hardware.Barriers_Up_Cmd);
      S := D.Next;
      Assert (S.Barriers = Road_Hardware.Raising
              and then S.Movement_Count = 2
              and then D.Actions.Count = 0,
              "stuck movement omits Start_Movement");
   end Test_Road_Barriers_And_Fault;

   --  Span hardware movement, warning-only alarm, and stuck movement
   --  Verifies: D4, P11, P12
   procedure Test_Span_Movements_And_Fault
     (T : in out AUnit.Test_Cases.Test_Case'Class)
   is
      pragma Unreferenced (T);
      S : Span_Hardware.State := Span_Hardware.Initial_State (Stuck_Movement => 2);
      D : Span_Hardware.Decision;
   begin
      D := Span_Hardware.Step (S, Span_Hardware.Motor_Raise);
      S := D.Next;
      Assert (S.Span_Pos = Span_Hardware.Raising
              and then S.Movement_Count = 1
              and then D.Actions.Count = 1
              and then D.Actions.Items (1) = Span_Hardware.Start_Movement,
              "Motor(Raise) starts movement 1");

      D := Span_Hardware.Step (S, Span_Hardware.Alarm_Cmd);
      S := D.Next;
      Assert (S.Span_Pos = Span_Hardware.Raising and then D.Actions.Count = 0,
              "Alarm leaves in-flight span movement unchanged");

      D := Span_Hardware.Step (S, Span_Hardware.Movement_Done);
      S := D.Next;
      Assert (S.Span_Pos = Span_Hardware.Raised
              and then D.Actions.Count = 1
              and then D.Actions.Items (1) = Span_Hardware.Send_Raised,
              "Movement_Done emits Raised");

      D := Span_Hardware.Step (S, Span_Hardware.Motor_Lower);
      S := D.Next;
      Assert (S.Span_Pos = Span_Hardware.Lowering
              and then S.Movement_Count = 2
              and then D.Actions.Count = 0,
              "stuck span lowering omits Start_Movement");
   end Test_Span_Movements_And_Fault;

   overriding procedure Register_Tests (T : in out Test_Case) is
      use AUnit.Test_Cases.Registration;
   begin
      Register_Routine
        (T, Test_River_Channel_Count'Access,
         "River hardware channel count (D12, AS2)");
      Register_Routine
        (T, Test_Road_Light_Check'Access,
         "Road hardware road-light check (AS1)");
      Register_Routine
        (T, Test_River_Boat_Signal_Check'Access,
         "River hardware boat-signal check (AS2, D17)");
      Register_Routine
        (T, Test_River_Single_Pass_And_Turn_Back'Access,
         "River hardware single pass ordering and turn-back (D17, AS2)");
      Register_Routine
        (T, Test_Road_Barriers_And_Fault'Access,
         "Road hardware barrier travel, far exit, stuck and alarm (C4, C8, P11, P12)");
      Register_Routine
        (T, Test_Span_Movements_And_Fault'Access,
         "Span hardware travel, stuck and alarm (D4, P11, P12)");
   end Register_Tests;

   overriding function Name (T : Test_Case) return AUnit.Message_String is
      pragma Unreferenced (T);
   begin
      return AUnit.Format ("Fake hardware unit tests");
   end Name;

end Hardware_Tests;
