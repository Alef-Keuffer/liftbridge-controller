pragma Ada_2022;

package body River_Hardware with SPARK_Mode is

   function One_Action (A : Action) return Action_List is
     (Count => 1, Items => [1 => A, 2 => Reply_Stopped, 3 => Reply_Stopped])
   with Global => null;

   function Two_Actions (A1, A2 : Action) return Action_List is
     (Count => 2, Items => [1 => A1, 2 => A2, 3 => Reply_Stopped])
   with Global => null;

   function Three_Actions (A1, A2, A3 : Action) return Action_List is
     (Count => 3, Items => [1 => A1, 2 => A2, 3 => A3])
   with Global => null;

   function Step (S : State; Event : Input) return Decision is
   begin
      case Event is
         when Arrive =>
            if S.Approach_Boats = 0 then
               return
                 (Next    => (S with delta Approach_Boats => 1),
                  Actions => One_Action (Send_Approach_Occupied));
            elsif S.Approach_Boats < Natural'Last then
               return
                 (Next    => (S with delta Approach_Boats => S.Approach_Boats + 1),
                  Actions => Empty_Actions);
            else
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Turn_Back =>
            if S.Approach_Boats = 1 then
               return
                 (Next    => (S with delta Approach_Boats => 0),
                  Actions => One_Action (Send_Approach_Clear));
            elsif S.Approach_Boats > 1 then
               return
                 (Next    => (S with delta Approach_Boats => S.Approach_Boats - 1),
                  Actions => Empty_Actions);
            else
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Pass =>
            if S.Boat_Signal = Red then
               return (Next => S, Actions => One_Action (Reply_Stopped));
            elsif S.Approach_Boats = 0 or else S.Channel_Boats = Natural'Last then
               return (Next => S, Actions => Empty_Actions);
            elsif S.Approach_Boats = 1 and then S.Channel_Boats = 0 then
               return
                 (Next    => (S with delta
                                Approach_Boats => 0,
                                Channel_Boats  => 1),
                  Actions => Three_Actions
                               (Send_Approach_Clear,
                                Send_Channel_Occupied,
                                Reply_Passed));
            elsif S.Approach_Boats = 1 then
               return
                 (Next    => (S with delta
                                Approach_Boats => 0,
                                Channel_Boats  => S.Channel_Boats + 1),
                  Actions => Two_Actions (Send_Approach_Clear, Reply_Passed));
            elsif S.Channel_Boats = 0 then
               return
                 (Next    => (S with delta
                                Approach_Boats => S.Approach_Boats - 1,
                                Channel_Boats  => 1),
                  Actions => Two_Actions (Send_Channel_Occupied, Reply_Passed));
            else
               return
                 (Next    => (S with delta
                                Approach_Boats => S.Approach_Boats - 1,
                                Channel_Boats  => S.Channel_Boats + 1),
                  Actions => One_Action (Reply_Passed));
            end if;

         when Leave =>
            if S.Channel_Boats = 1 then
               return
                 (Next    => (S with delta Channel_Boats => 0),
                  Actions => One_Action (Send_Channel_Clear));
            elsif S.Channel_Boats > 1 then
               return
                 (Next    => (S with delta Channel_Boats => S.Channel_Boats - 1),
                  Actions => Empty_Actions);
            else
               return (Next => S, Actions => Empty_Actions);
            end if;

         when Signal_Green_Cmd =>
            return
              (Next    => (S with delta Boat_Signal => Green),
               Actions => One_Action (Reply_Green));

         when Signal_Red_Cmd =>
            return
              (Next    => (S with delta Boat_Signal => Red),
               Actions => Two_Actions (Reply_Red, Send_Signal_Red));
      end case;
   end Step;

end River_Hardware;
