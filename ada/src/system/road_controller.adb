pragma Ada_2022;

--  Implements: A1, A2, E2, D11, P1, P4, P5, P8, P9, P11, P12, P14,
--              T1, T2, T3, T4, T5, T6, T7, T8, T26, T27, T31, T32, T33,
--              D5, D6, D13, D14, D15, D18, D19, X9, X14, AS12
package body Road_Controller with SPARK_Mode is

   function One_Action (A1 : Action) return Action_List is
     (Count => 1, Items => [1 => A1, 2 => No_Action, 3 => No_Action])
   with Global => null;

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
            if S.Phase in Open | Closing | Closed | Reopening | Min_Open then
               --  Implements: T1 (model/LiftBridge.tla lines 172-182)
               return
                 (Next    => (S with delta Clear => False),
                  Actions => Empty_Actions);
            else
               --  Implements: D6, D14 (model/LiftBridge.tla lines 404-421, 428:
               --  SpanOccupied ignored in WaitingClear and Fault)
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Span_Clear =>
            if S.Phase = Waiting_Clear then
               --  Implements: T6 (model/LiftBridge.tla lines 254-269)
               return
                 (Next    =>
                    (S with delta
                       Phase => Closed,
                       Clear => True),
                  Actions => One_Action (Act_Release));
            elsif S.Phase in Open | Closing | Closed | Reopening | Min_Open
            then
               --  Implements: T2 (model/LiftBridge.tla lines 185-195)
               return
                 (Next    => (S with delta Clear => True),
                  Actions => Empty_Actions);
            else
               --  Implements: D6, D14 (model/LiftBridge.tla lines 404-421:
               --  RoadFaultIgnore)
               return (Next => S, Actions => Empty_Actions);
            end if;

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
            elsif S.Phase in Closed | Reopening | Min_Open then
               --  Implements: T31, A2, P8, P9, D18
               --  (model/LiftBridge.tla lines 343-367: T31a-T31c)
               return
                 (Next    => (S with delta Revoked => True),
                  Actions => Empty_Actions);
            else
               --  Implements: D6, D14 (model/LiftBridge.tla lines 404-421, 429:
               --  Revoke ignored in Closing | Waiting_Clear | Fault)
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Barriers_Down =>
            if S.Phase = Closing then
               if S.Clear then
                  --  Implements: T4 (model/LiftBridge.tla lines 217-234)
                  return
                    (Next    =>
                       (S with delta
                          Phase         => Closed,
                          Timer_Running => False),
                     Actions => Two_Actions (Act_Stop_Timer, Act_Release));
               else
                  --  Implements: T5 (model/LiftBridge.tla lines 237-251)
                  return
                    (Next    =>
                       (S with delta
                          Phase         => Waiting_Clear,
                          Timer_Running => False),
                     Actions => One_Action (Act_Stop_Timer));
               end if;
            else
               --  Implements: D14 (model/LiftBridge.tla line 430)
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
            if S.Phase = Closing then
               --  Implements: T26, E2, P11, P12, D6, D19
               --  (model/LiftBridge.tla lines 311-324)
               return
                 (Next    =>
                    (S with delta
                       Phase         => Fault,
                       Timer_Running => False),
                  Actions => One_Action (Act_Alarm));
            elsif S.Phase = Reopening then
               --  Implements: T27, E2, P11, P12, D6, D19
               --  (model/LiftBridge.tla lines 327-340)
               return
                 (Next    =>
                    (S with delta
                       Phase         => Fault,
                       Timer_Running => False),
                  Actions => One_Action (Act_Alarm));
            elsif S.Phase = Min_Open then
               if S.Revoked then
                  --  Implements: T32, A2, P8, P9, P14, D13, D15, D18, AS12
                  --  (model/LiftBridge.tla lines 370-387)
                  return
                    (Next    =>
                       (S with delta
                          Phase         => Closing,
                          Revoked       => False,
                          Timer_Running => True),
                     Actions =>
                       Three_Actions
                         (Act_Light_Red,
                          Act_Barriers_Down,
                          Act_Start_Barrier_Timer));
               else
                  --  Implements: T33 (model/LiftBridge.tla lines 390-400)
                  return
                    (Next    =>
                       (S with delta
                          Phase         => Open,
                          Timer_Running => False),
                     Actions => Empty_Actions);
               end if;
            else
               --  Implements: D6, D14 (model/LiftBridge.tla lines 404-446)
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
      pragma Assert (Inv_P12 (D.Next, Next_Shadow));
      pragma Assert (Inv_P14 (Next_Shadow));
      pragma Assert (Shadow_Consistent (D.Next, Next_Shadow));
   end Prove_Step_Invariants;

end Road_Controller;
