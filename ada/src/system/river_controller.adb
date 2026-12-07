pragma Ada_2022;

--  Implements: E1, P6, P13, D5, D12, D14, D15, D16, D17, D18,
--              T9, T10, T11, T12, T18, T20, T23, T25, T35, T36
package body River_Controller with SPARK_Mode is

   function One_Action (A : Action) return Action_List is
     (Count => 1, Items => [1 => A, 2 => No_Action, 3 => No_Action])
   with Global => null;

   function Two_Actions (A1, A2 : Action) return Action_List is
     (Count => 2, Items => [1 => A1, 2 => A2, 3 => No_Action])
   with Global => null;

   function Step (S : State; Event : Input) return Decision is
   begin
      case Event is
         when Approach_Occupied =>
            if S.Phase = Idle then
               --  Implements: T9 (model/LiftBridge.tla lines 453-463)
               return
                 (Next    =>
                    (S with delta
                       Phase   => Waiting,
                       Waiting => True),
                  Actions => One_Action (Act_Request));
            else
               --  Implements: D14 (T22 is added in #143)
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Approach_Clear =>
            --  Implements: T23 (model/LiftBridge.tla lines 650-655)
            return
              (Next    => (S with delta Waiting => False),
               Actions => Empty_Actions);

         when Granted =>
            if S.Phase = Waiting then
               --  Implements: T10 (model/LiftBridge.tla lines 466-481)
               return
                 (Next    =>
                    (S with delta
                       Phase         => Entering,
                       Timer_Running => True),
                  Actions =>
                    Two_Actions (Act_Signal_Green, Act_Start_Give_Up_Timer));
            else
               --  Implements: D14 (model/LiftBridge.tla lines 658-674)
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Channel_Occupied =>
            if S.Phase = Entering then
               --  Implements: T11 (model/LiftBridge.tla lines 484-501)
               return
                 (Next    =>
                    (S with delta
                       Phase         => Passing,
                       Confirmed     => False,
                       Timer_Running => False),
                  Actions => Two_Actions (Act_Signal_Red, Act_Stop_Timer));
            else
               --  Implements: D14 (T19 is added in the S3 give-up race slice)
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Channel_Clear =>
            if S.Phase = Passing then
               if not S.Confirmed then
                  --  Implements: T35 (model/LiftBridge.tla lines 544-555)
                  return
                    (Next    => (S with delta Phase => Confirming),
                     Actions => Empty_Actions);
               elsif not S.Waiting then
                  --  Implements: T12, T25 (model/LiftBridge.tla lines 524-541)
                  return
                    (Next    => (S with delta Phase => Idle),
                     Actions => One_Action (Act_Release));
               else
                  --  Implements: D14 (T12_T24 is added in #143)
                  return (Next => S, Actions => Empty_Actions);
               end if;
            else
               --  Implements: D14
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Signal_Red =>
            if S.Phase = Passing then
               --  Implements: T36 (model/LiftBridge.tla lines 558-568)
               return
                 (Next    => (S with delta Confirmed => True),
                  Actions => Empty_Actions);
            elsif S.Phase = Confirming and then not S.Waiting then
               --  Implements: E1, P6, P13, D16, T20, T25
               --  (model/LiftBridge.tla lines 621-638)
               return
                 (Next    =>
                    (S with delta
                       Phase     => Idle,
                       Confirmed => True),
                  Actions => One_Action (Act_Release));
            else
               --  Implements: D14 (T20_T24 with Waiting = True is added in #143)
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Timeout =>
            if S.Phase = Entering then
               --  Implements: E1, P6, P13, D15, D16, T18
               --  (model/LiftBridge.tla lines 571-585)
               return
                 (Next    =>
                    (S with delta
                       Phase         => Confirming,
                       Confirmed     => False,
                       Timer_Running => False),
                  Actions => One_Action (Act_Signal_Red));
            else
               --  Implements: D14 (model/LiftBridge.tla lines 658-674)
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
      pragma Assert (Inv_P13 (Next_Shadow));
      pragma Assert (Shadow_Consistent (D.Next, Next_Shadow));
   end Prove_Step_Invariants;

end River_Controller;
