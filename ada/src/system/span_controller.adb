pragma Ada_2022;

--  Implements: T13, T14, T15, T16, T17, D2, D3, D5, D14, D15, D19
package body Span_Controller with SPARK_Mode is

   function One_Action (A : Action) return Action_List is
     (Count => 1, Items => [1 => A, 2 => No_Action, 3 => No_Action])
   with Global => null;

   function Two_Actions (A1, A2 : Action) return Action_List is
     (Count => 2, Items => [1 => A1, 2 => A2, 3 => No_Action])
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
            else
               --  Implements: D14 (T30 is added in #143)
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
               --  Implements: T17 (model/LiftBridge.tla lines 751-767)
               return
                 (Next    =>
                    (S with delta
                       Phase         => Road_Holds,
                       Timer_Running => False),
                  Actions => Two_Actions (Act_Stop_Timer, Act_Granted_Road));
            else
               --  Implements: D14 (T34 is added in #143)
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Timeout =>
            --  Implements: D14 (T28, T29 are added in #144)
            return (Next => S, Actions => Empty_Actions);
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
      pragma Assert (Shadow_Consistent (D.Next, Next_Shadow));
   end Prove_Step_Invariants;

end Span_Controller;
