pragma Ada_2022;
with System;
with SPARK.Big_Integers; use SPARK.Big_Integers;
with SPARK.Containers.Functional.Vectors;

--  Generic Jorvik bounded FIFO queue using a 3-layer SPARKlib proof:
--    1. Pure SPARK O(1) circular Buffer ADT with gold FIFO Contract_Cases.
--    2. Thin protected type Queue with generic formal Ceiling priority.
--    3. Ghost => SPARKlib_Full correspondence against
--       SPARK.Containers.Functional.Vectors.
--  Implements: C1, AS12
generic
   type Element_Type is private;
   Default_Element : Element_Type;
   Capacity        : Positive;
   Ceiling         : System.Priority;
package Bounded_Queue with SPARK_Mode is

   pragma Unevaluated_Use_Of_Old (Allow);

   subtype Index_Type is Positive range 1 .. Capacity;
   subtype Count_Type is Natural range 0 .. Capacity;

   type Buffer is private with
     Default_Initial_Condition => Length (Buffer) = 0;

   function Length (B : Buffer) return Count_Type with
     Global => null;

   function Element_At (B : Buffer; Pos : Index_Type) return Element_Type with
     Ghost,
     Global => null,
     Pre    => Pos <= Length (B);

   procedure Try_Send
     (B    : in out Buffer;
      Item : Element_Type;
      Sent : out Boolean)
   with
     Global         => null,
     Contract_Cases =>
       (Length (B) < Capacity =>
          Sent
          and then Length (B) = Length (B)'Old + 1
          and then Element_At (B, Length (B)) = Item
          and then (for all I in 1 .. Length (B)'Old =>
                      Element_At (B, I) = Element_At (B'Old, I)),
        Length (B) = Capacity =>
          not Sent
          and then Length (B) = Capacity
          and then (for all I in 1 .. Capacity =>
                      Element_At (B, I) = Element_At (B'Old, I)));

   procedure Try_Receive
     (B        : in out Buffer;
      Item     : out Element_Type;
      Received : out Boolean)
   with
     Global         => null,
     Contract_Cases =>
       (Length (B) > 0 =>
          Received
          and then Length (B) = Length (B)'Old - 1
          and then Item = Element_At (B'Old, 1)
          and then (for all I in 1 .. Length (B) =>
                      Element_At (B, I) = Element_At (B'Old, I + 1)),
        Length (B) = 0 =>
          not Received
          and then Length (B) = 0
          and then Item = Default_Element);

   --  SPARKlib functional sequence model and FIFO correspondence proofs
   package Model_Seq is new SPARK.Containers.Functional.Vectors
     (Index_Type   => Index_Type,
      Element_Type => Element_Type);

   function Model (B : Buffer) return Model_Seq.Sequence with
     Ghost  => SPARKlib_Full,
     Global => null,
     Post   =>
       Model_Seq.Length (Model'Result) = To_Big_Integer (Length (B))
       and then Model_Seq.Length (Model'Result) <= To_Big_Integer (Capacity)
       and then (for all I in 1 .. Length (B) =>
                   Model_Seq.Get (Model'Result, I) = Element_At (B, I));

   procedure Prove_Try_Send_FIFO
     (B    : in out Buffer;
      Item : Element_Type;
      Sent : out Boolean)
   with
     Ghost  => SPARKlib_Full,
     Global => null,
     Post   =>
       Model_Seq.Length (Model (B)) <= To_Big_Integer (Capacity)
       and then (if Length (B)'Old < Capacity then
                    Sent
                    and then Model_Seq.Length (Model (B)) =
                               Model_Seq.Length (Model (B)'Old) + 1
                    and then Model_Seq.Equal_Prefix (Model (B)'Old, Model (B))
                    and then Model_Seq.Get (Model (B), Length (B)) = Item
                 else
                    not Sent
                    and then Model_Seq."=" (Model (B), Model (B)'Old));

   procedure Prove_Try_Receive_FIFO
     (B        : in out Buffer;
      Item     : out Element_Type;
      Received : out Boolean)
   with
     Ghost  => SPARKlib_Full,
     Global => null,
     Post   =>
       Model_Seq.Length (Model (B)) <= To_Big_Integer (Capacity)
       and then (if Length (B)'Old > 0 then
                    Received
                    and then Model_Seq.Length (Model (B)) =
                               Model_Seq.Length (Model (B)'Old) - 1
                    and then Item = Model_Seq.Get (Model (B)'Old, 1)
                    and then Model_Seq.Range_Shifted
                               (Left   => Model (B),
                                Right  => Model (B)'Old,
                                Fst    => 1,
                                Lst    => Length (B),
                                Offset => 1)
                 else
                    not Received
                    and then Model_Seq.Length (Model (B)) = 0
                    and then Item = Default_Element);

   --  Thin Jorvik protected wrapper (Ceiling as generic formal constant)
   protected type Queue with Priority => Ceiling is
      procedure Try_Send (Item : Element_Type; Sent : out Boolean);
      procedure Try_Receive (Item : out Element_Type; Received : out Boolean);
      function Current_Length return Count_Type;
   private
      Inner : Buffer;
   end Queue;

private

   type Element_Array is array (Index_Type) of Element_Type;

   type Buffer is record
      Buf   : Element_Array := [others => Default_Element];
      Head  : Index_Type    := 1;
      Count : Count_Type    := 0;
   end record;

   function Slot (Head : Index_Type; Pos : Index_Type) return Index_Type is
     (if Pos - 1 <= Capacity - Head
      then Head + (Pos - 1)
      else (Pos - 1) - (Capacity - Head))
   with Ghost, Global => null;

   function Length (B : Buffer) return Count_Type is (B.Count);

   function Element_At (B : Buffer; Pos : Index_Type) return Element_Type is
     (B.Buf (Slot (B.Head, Pos)));

end Bounded_Queue;
