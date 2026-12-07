pragma Ada_2022;

package body Road_Hardware with SPARK_Mode is

   function One_Action (A : Action) return Action_List is
     (Count => 1, Items => [1 => A, 2 => Reply_Stopped, 3 => Reply_Stopped])
   with Global => null;

   function Two_Actions (A1, A2 : Action) return Action_List is
     (Count => 2, Items => [1 => A1, 2 => A2, 3 => Reply_Stopped])
   with Global => null;

   function Step (S : State; Event : Input) return Decision is
      Next_Move : Natural;
   begin
      case Event is
         when Enter =>
            if S.Road_Light = Red then
               return (Next => S, Actions => One_Action (Reply_Stopped));
            elsif S.Span_Cars = 0 then
               return
                 (Next    => (S with delta Span_Cars => 1),
                  Actions => Two_Actions (Send_Span_Occupied, Reply_Entered));
            elsif S.Span_Cars < Natural'Last then
               return
                 (Next    => (S with delta Span_Cars => S.Span_Cars + 1),
                  Actions => One_Action (Reply_Entered));
            else
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Leave =>
            if S.Span_Cars = 1 then
               return
                 (Next    => (S with delta Span_Cars => 0),
                  Actions => One_Action (Send_Span_Clear));
            elsif S.Span_Cars > 1 then
               return
                 (Next    => (S with delta Span_Cars => S.Span_Cars - 1),
                  Actions => Empty_Actions);
            else
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Light_Red =>
            return
              (Next    => (S with delta Road_Light => Red),
               Actions => One_Action (Reply_Red));

         when Light_Green =>
            return
              (Next    => (S with delta Road_Light => Green),
               Actions => One_Action (Reply_Green));

         when Barriers_Down_Cmd =>
            Next_Move := Sat_Inc (S.Movement_Count);
            if Next_Move = S.Stuck_Movement then
               return
                 (Next    => (S with delta
                                Barriers       => Lowering,
                                Movement_Count => Next_Move),
                  Actions => Empty_Actions);
            else
               return
                 (Next    => (S with delta
                                Barriers       => Lowering,
                                Movement_Count => Next_Move),
                  Actions => One_Action (Start_Movement));
            end if;

         when Barriers_Up_Cmd =>
            Next_Move := Sat_Inc (S.Movement_Count);
            if Next_Move = S.Stuck_Movement then
               return
                 (Next    => (S with delta
                                Barriers       => Raising,
                                Movement_Count => Next_Move),
                  Actions => Empty_Actions);
            else
               return
                 (Next    => (S with delta
                                Barriers       => Raising,
                                Movement_Count => Next_Move),
                  Actions => One_Action (Start_Movement));
            end if;

         when Movement_Done =>
            if S.Barriers = Lowering then
               return
                 (Next    => (S with delta Barriers => Down),
                  Actions => One_Action (Send_Barriers_Down));
            elsif S.Barriers = Raising then
               return
                 (Next    => (S with delta Barriers => Up),
                  Actions => One_Action (Send_Barriers_Up));
            else
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Alarm_Cmd =>
            return (Next => S, Actions => Empty_Actions);
      end case;
   end Step;

   procedure Prove_Phys_P14 (S : State; Event : Input) is
      D : constant Decision := Step (S, Event);
   begin
      pragma Assert (Inv_Phys_P14 (D.Next));
   end Prove_Phys_P14;

end Road_Hardware;
