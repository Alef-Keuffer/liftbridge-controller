pragma Ada_2022;

--  Implements: A2, E3, P4, P5, P8, P11, P12, T13, T14, T15, T16, T17,
--              T28, T29, T30, T34, D2, D3, D5, D6, D14, D15, D18, D19,
--              D20, X9, X14, AS12
package body Span_Controller with SPARK_Mode is

   function One_Action (A : Action) return Action_List is
     (Count => 1, Items => [1 => A, 2 => No_Action, 3 => No_Action])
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
         when Request =>
            if S.Phase = Road_Holds then
               --  Implements: T13 (model/LiftBridge.tla lines 681-694)
               return
                 (Next    => (S with delta Phase => Revoking),
                  Actions => One_Action (Act_Revoke));
            elsif S.Phase in River_Holds | Lowering then
               --  Implements: T30, A2, P8, D18
               --  (model/LiftBridge.tla lines 821-836: T30a/T30b)
               return
                 (Next    => (S with delta Requested => True),
                  Actions => Empty_Actions);
            else
               --  Implements: D6, D14 (model/LiftBridge.tla lines 840-851, 858:
               --  Request ignored in Revoking | Raising | Fault)
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Release_Road =>
            if S.Phase = Revoking then
               --  Implements: T14 (model/LiftBridge.tla lines 697-712)
               return
                 (Next    =>
                    (S with delta
                       Phase         => Raising,
                       Timer_Running => True),
                  Actions =>
                    Two_Actions (Act_Motor_Raise, Act_Start_Span_Timer));
            else
               --  Implements: D14 (model/LiftBridge.tla lines 854-870)
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Raised =>
            if S.Phase = Raising then
               --  Implements: T15 (model/LiftBridge.tla lines 715-730)
               return
                 (Next    =>
                    (S with delta
                       Phase         => River_Holds,
                       Timer_Running => False),
                  Actions => Two_Actions (Act_Stop_Timer, Act_Granted_River));
            else
               --  Implements: D14
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Release_River =>
            if S.Phase = River_Holds then
               --  Implements: T16 (model/LiftBridge.tla lines 733-748)
               return
                 (Next    =>
                    (S with delta
                       Phase         => Lowering,
                       Timer_Running => True),
                  Actions =>
                    Two_Actions (Act_Motor_Lower, Act_Start_Span_Timer));
            else
               --  Implements: D14
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Down =>
            if S.Phase = Lowering then
               if S.Requested then
                  --  Implements: T34, A2, P8, D18, D20, AS12
                  --  (model/LiftBridge.tla lines 770-786)
                  return
                    (Next    =>
                       (S with delta
                          Phase         => Revoking,
                          Requested     => False,
                          Timer_Running => False),
                     Actions =>
                       Three_Actions
                         (Act_Stop_Timer, Act_Revoke, Act_Granted_Road));
               else
                  --  Implements: T17 (model/LiftBridge.tla lines 751-767)
                  return
                    (Next    =>
                       (S with delta
                          Phase         => Road_Holds,
                          Timer_Running => False),
                     Actions => Two_Actions (Act_Stop_Timer, Act_Granted_Road));
               end if;
            else
               --  Implements: D14 (model/LiftBridge.tla line 862)
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Timeout =>
            if S.Phase = Raising then
               --  Implements: T28, E3, P11, P12, D6, D19
               --  (model/LiftBridge.tla lines 789-802)
               return
                 (Next    =>
                    (S with delta
                       Phase         => Fault,
                       Timer_Running => False),
                  Actions => One_Action (Act_Alarm));
            elsif S.Phase = Lowering then
               --  Implements: T29, E3, P11, P12, D6, D19
               --  (model/LiftBridge.tla lines 805-818)
               return
                 (Next    =>
                    (S with delta
                       Phase         => Fault,
                       Timer_Running => False),
                  Actions => One_Action (Act_Alarm));
            else
               --  Implements: D6, D14 (model/LiftBridge.tla lines 840-870)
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
      pragma Assert (Inv_P12 (D.Next, Next_Shadow));
      pragma Assert (Shadow_Consistent (D.Next, Next_Shadow));
   end Prove_Step_Invariants;

end Span_Controller;
