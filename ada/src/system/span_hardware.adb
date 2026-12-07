pragma Ada_2022;

package body Span_Hardware with SPARK_Mode is

   function One_Action (A : Action) return Action_List is
     (Count => 1, Items => [1 => A, 2 => Start_Movement, 3 => Start_Movement])
   with Global => null;

   function Step (S : State; Event : Input) return Decision is
      Next_Move : Natural;
   begin
      case Event is
         when Motor_Raise =>
            Next_Move := Sat_Inc (S.Movement_Count);
            if Next_Move = S.Stuck_Movement then
               return
                 (Next    => (S with delta
                                Span_Pos       => Raising,
                                Movement_Count => Next_Move),
                  Actions => Empty_Actions);
            else
               return
                 (Next    => (S with delta
                                Span_Pos       => Raising,
                                Movement_Count => Next_Move),
                  Actions => One_Action (Start_Movement));
            end if;

         when Motor_Lower =>
            Next_Move := Sat_Inc (S.Movement_Count);
            if Next_Move = S.Stuck_Movement then
               return
                 (Next    => (S with delta
                                Span_Pos       => Lowering,
                                Movement_Count => Next_Move),
                  Actions => Empty_Actions);
            else
               return
                 (Next    => (S with delta
                                Span_Pos       => Lowering,
                                Movement_Count => Next_Move),
                  Actions => One_Action (Start_Movement));
            end if;

         when Movement_Done =>
            if S.Span_Pos = Raising then
               return
                 (Next    => (S with delta Span_Pos => Raised),
                  Actions => One_Action (Send_Raised));
            elsif S.Span_Pos = Lowering then
               return
                 (Next    => (S with delta Span_Pos => Down),
                  Actions => One_Action (Send_Down));
            else
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Alarm_Cmd =>
            return (Next => S, Actions => Empty_Actions);
      end case;
   end Step;

end Span_Hardware;
