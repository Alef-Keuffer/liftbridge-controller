pragma Ada_2022;

--  Implements: T1, T2, T3, T4, T7, T8, T33, P9, P14, D5, D11, D13, D14, D15, D18, D19
package body Road_Controller with SPARK_Mode is

   function Two_Actions (A1, A2 : Action) return Action_List is
     (Count => 2, Items => [1 => A1, 2 => A2, 3 => No_Action])
   with Global => null;

   function Three_Actions (A1, A2, A3 : Action) return Action_List is
     (Count => 3, Items => [1 => A1, 2 => A2, 3 => A3])
   with Global => null;

   function Step (S : State; Event : Input) return Decision is
   begin
      case Event is
         when Span_Occupied =>
            --  Implements: T1 (model/LiftBridge.tla lines 172-182)
            return
              (Next    => (S with delta Clear => False),
               Actions => Empty_Actions);

         when Span_Clear =>
            --  Implements: T2 (model/LiftBridge.tla lines 185-195)
            return
              (Next    => (S with delta Clear => True),
               Actions => Empty_Actions);

         when Revoke =>
            if S.Phase = Open then
               --  Implements: T3 (model/LiftBridge.tla lines 198-214)
               return
                 (Next    =>
                    (S with delta
                       Phase         => Closing,
                       Timer_Running => True),
                  Actions =>
                    Three_Actions
                      (Act_Light_Red,
                       Act_Barriers_Down,
                       Act_Start_Barrier_Timer));
            else
               --  Implements: D14 (model/LiftBridge.tla lines 424-446)
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Barriers_Down =>
            if S.Phase = Closing and then S.Clear then
               --  Implements: T4 (model/LiftBridge.tla lines 217-234)
               return
                 (Next    =>
                    (S with delta
                       Phase         => Closed,
                       Timer_Running => False),
                  Actions => Two_Actions (Act_Stop_Timer, Act_Release));
            else
               --  Implements: D14 (not S.Clear falls through until #142)
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Granted =>
            if S.Phase = Closed then
               --  Implements: T7 (model/LiftBridge.tla lines 272-288)
               return
                 (Next    =>
                    (S with delta
                       Phase         => Reopening,
                       Timer_Running => True),
                  Actions =>
                    Two_Actions (Act_Barriers_Up, Act_Start_Barrier_Timer));
            else
               --  Implements: D14
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Barriers_Up =>
            if S.Phase = Reopening then
               --  Implements: T8 (model/LiftBridge.tla lines 291-308)
               return
                 (Next    =>
                    (S with delta
                       Phase         => Min_Open,
                       Timer_Running => True),
                  Actions =>
                    Three_Actions
                      (Act_Stop_Timer,
                       Act_Light_Green,
                       Act_Start_Min_Open_Timer));
            else
               --  Implements: D14
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Timeout =>
            if S.Phase = Min_Open then
               --  Implements: T33 (model/LiftBridge.tla lines 390-400)
               return
                 (Next    =>
                    (S with delta
                       Phase         => Open,
                       Timer_Running => False),
                  Actions => Empty_Actions);
            else
               --  Implements: D14
               return (Next => S, Actions => Empty_Actions);
            end if;
      end case;
   end Step;

   procedure Prove_Step_Invariants
     (S      : State;
      Shadow : Log_Shadow;
      Event  : Input)
   is
      D           : constant Decision   := Step (S, Event);
      Next_Shadow : constant Log_Shadow :=
        Update_Shadow (Shadow, Event, D.Actions);
   begin
      pragma Assert (Inv_Timers (D.Next));
      pragma Assert (Inv_P9_Structure (D.Next, Next_Shadow));
      pragma Assert (Inv_P14 (Next_Shadow));
      pragma Assert (Shadow_Consistent (D.Next, Next_Shadow));
   end Prove_Step_Invariants;

end Road_Controller;
