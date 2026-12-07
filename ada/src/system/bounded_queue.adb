pragma Ada_2022;

package body Bounded_Queue with SPARK_Mode is

   procedure Try_Send
     (B    : in out Buffer;
      Item : Element_Type;
      Sent : out Boolean)
   is
      Tail : Index_Type;
   begin
      if B.Count < Capacity then
         if B.Count <= Capacity - B.Head then
            Tail := B.Head + B.Count;
         else
            Tail := B.Count - (Capacity - B.Head);
         end if;
         B.Buf (Tail) := Item;
         B.Count := B.Count + 1;
         Sent := True;
      else
         Sent := False;
      end if;
   end Try_Send;

   procedure Try_Receive
     (B        : in out Buffer;
      Item     : out Element_Type;
      Received : out Boolean)
   is
   begin
      if B.Count > 0 then
         Item := B.Buf (B.Head);
         if B.Head = Capacity then
            B.Head := 1;
         else
            B.Head := B.Head + 1;
         end if;
         B.Count := B.Count - 1;
         Received := True;
      else
         Item := Default_Element;
         Received := False;
      end if;
   end Try_Receive;

   function Model (B : Buffer) return Model_Seq.Sequence is
      S : Model_Seq.Sequence := Model_Seq.Empty_Sequence;
   begin
      for I in 1 .. B.Count loop
         S := Model_Seq.Add (S, Element_At (B, I));
         pragma Loop_Invariant
           (Model_Seq.Length (S) = To_Big_Integer (I));
         pragma Loop_Invariant
           (for all J in 1 .. I => Model_Seq.Get (S, J) = Element_At (B, J));
      end loop;
      return S;
   end Model;

   procedure Prove_Try_Send_FIFO
     (B    : in out Buffer;
      Item : Element_Type;
      Sent : out Boolean)
   is
   begin
      Try_Send (B, Item, Sent);
   end Prove_Try_Send_FIFO;

   procedure Prove_Try_Receive_FIFO
     (B        : in out Buffer;
      Item     : out Element_Type;
      Received : out Boolean)
   is
   begin
      Try_Receive (B, Item, Received);
   end Prove_Try_Receive_FIFO;

   protected body Queue is

      procedure Try_Send (Item : Element_Type; Sent : out Boolean) is
      begin
         Try_Send (Inner, Item, Sent);
      end Try_Send;

      procedure Try_Receive
        (Item : out Element_Type; Received : out Boolean)
      is
      begin
         Try_Receive (Inner, Item, Received);
      end Try_Receive;

      function Current_Length return Count_Type is
      begin
         return Length (Inner);
      end Current_Length;

   end Queue;

end Bounded_Queue;
