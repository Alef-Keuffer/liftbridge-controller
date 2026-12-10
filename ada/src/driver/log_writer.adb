pragma Ada_2022;
with File_IO_Boundary;
with Messages;

package body Log_Writer with SPARK_Mode is

   use type Messages.Log_Msg_Kind;

   --  To_Bridge_Ms = Elapsed_Us * Speed / 1_000 with Speed <= 1_000, so a
   --  bridge time in ms never exceeds Max_Elapsed_Us (in us).
   Max_Bridge_Ms : constant Long_Long_Integer := Timing.Max_Elapsed_Us;

   --  Messages.Format_Natural's postcondition, over 11 digits (a bridge time
   --  can exceed Natural'Last), with Messages.Parse_Natural as ghost inverse.
   --  Implements: D9
   function Format_Bridge_Ms (N : Long_Long_Integer) return String with
     Global => null,
     Pre    => N >= 0 and then N <= Max_Bridge_Ms,
     Post   =>
       Format_Bridge_Ms'Result'Length in 1 .. 11
       and then (for all I in Format_Bridge_Ms'Result'Range =>
                   Format_Bridge_Ms'Result (I) in Messages.Digit_Char)
       and then (if N = 0 then
                    Format_Bridge_Ms'Result = "0"
                 else
                    Format_Bridge_Ms'Result (Format_Bridge_Ms'Result'First)
                    /= '0')
       and then Messages.Parse_Natural (Format_Bridge_Ms'Result) = N
   is
      Buf   : String (1 .. 11) := [others => '0'];
      Pos   : Positive range 1 .. 11 := 11;
      Rem_V : Long_Long_Integer := N;
      Digit : Long_Long_Integer range 0 .. 9;
   begin
      if N = 0 then
         return "0";
      end if;

      Digit := Rem_V mod 10;
      Rem_V := Rem_V / 10;
      Buf (11) := Character'Val (Character'Pos ('0') + Integer (Digit));

      while Rem_V > 0 loop
         pragma Loop_Variant (Decreases => Rem_V);
         pragma Loop_Invariant
           (for all I in Pos .. 11 => Buf (I) in Messages.Digit_Char);
         pragma Loop_Invariant
           (Rem_V >= 0
            and then N =
              Rem_V * Messages.Pow10 (12 - Pos)
              + Messages.Parse_Natural (Buf (Pos .. 11)));
         pragma Loop_Invariant (Rem_V < Messages.Pow10 (Pos - 1));
         pragma Loop_Invariant (if Rem_V = 0 then Buf (Pos) /= '0');

         declare
            --  Ghost steps for the second invariant: prepending a digit
            --  unfolds Parse_Natural once and multiplies Pow10 by 10.
            Old_Buf : constant String (1 .. 11) := Buf with Ghost;
            Old_Rem : constant Long_Long_Integer := Rem_V with Ghost;
         begin
            Pos := Pos - 1;
            Digit := Rem_V mod 10;
            Rem_V := Rem_V / 10;
            Buf (Pos) :=
              Character'Val (Character'Pos ('0') + Integer (Digit));

            pragma Assert (Old_Rem = 10 * Rem_V + Digit);
            pragma Assert (Buf (Pos + 1 .. 11) = Old_Buf (Pos + 1 .. 11));
            pragma Assert
              (Messages.Parse_Natural (Buf (Pos + 1 .. 11))
               = Messages.Parse_Natural (Old_Buf (Pos + 1 .. 11)));
            pragma Assert (Messages.Digit_Value (Buf (Pos)) = Digit);
            pragma Assert
              (for all I in Pos .. 11 => Buf (I) in Messages.Digit_Char);
            pragma Assert
              (Messages.Parse_Natural (Buf (Pos .. 11))
               = Messages.Digit_Value (Buf (Pos)) * Messages.Pow10 (11 - Pos)
                 + Messages.Parse_Natural (Buf (Pos + 1 .. 11)));
            pragma Assert
              (Messages.Parse_Natural (Buf (Pos .. 11))
               = Digit * Messages.Pow10 (11 - Pos)
                 + Messages.Parse_Natural (Buf (Pos + 1 .. 11)));
            pragma Assert
              (Messages.Pow10 (12 - Pos) = 10 * Messages.Pow10 (11 - Pos));
            pragma Assert
              (Old_Rem * Messages.Pow10 (11 - Pos)
               = Rem_V * Messages.Pow10 (12 - Pos)
                 + Digit * Messages.Pow10 (11 - Pos));
         end;
      end loop;

      return Buf (Pos .. 11);
   end Format_Bridge_Ms;

   --  A formatted message, then its bridge time (TEST.md section 3.4). One
   --  expression function, shared by Format_Line's contract and body, keeps
   --  that proof a match of two identical calls.
   --  Implements: D9
   function Line_Of (Msg : String; Bridge_Ms : Long_Long_Integer) return String
   is (Msg & " # " & Format_Bridge_Ms (Bridge_Ms) & " ms")
   with
     Global => null,
     Pre    =>
       Msg'First = 1
       and then Msg'Length <= 34
       and then Bridge_Ms in 0 .. Max_Bridge_Ms;

   --  One line of the actual log: a received copy gives no line (SPEC.md
   --  section 3.1); otherwise the message, with a StartTimer duration
   --  multiplied back by Speed, then its bridge time (TEST.md section 3.4).
   --  Implements: D8, D9
   function Format_Line
     (E     : Messages.Log_Entry;
      Speed : Timing.Speed_Factor) return String
   with
     Global         => null,
     Pre            =>
       Messages.Is_Valid_Log_Entry (E)
       and then (if E.Kind = Messages.Msg_Start_Timer then
                    E.Timer_Ms <= Natural'Last / Speed),
     Contract_Cases =>
       (Messages.Is_Received_Copy (E) =>
          Format_Line'Result = "",
        not Messages.Is_Received_Copy (E)
        and then E.Kind = Messages.Msg_Start_Timer =>
          Format_Line'Result =
            Line_Of
              (Messages.Format_Message
                 ((E with delta
                     Timer_Ms =>
                       Timing.Unscale_Timer_Ms (E.Timer_Ms, Speed))),
               Timing.To_Bridge_Ms (E.Elapsed_Us, Speed)),
        not Messages.Is_Received_Copy (E)
        and then E.Kind /= Messages.Msg_Start_Timer =>
          Format_Line'Result =
            Line_Of
              (Messages.Format_Message (E),
               Timing.To_Bridge_Ms (E.Elapsed_Us, Speed)))
   is
   begin
      if Messages.Is_Received_Copy (E) then
         return "";
      elsif E.Kind = Messages.Msg_Start_Timer then
         return
           Line_Of
             (Messages.Format_Message
                ((E with delta
                    Timer_Ms => Timing.Unscale_Timer_Ms (E.Timer_Ms, Speed))),
              Timing.To_Bridge_Ms (E.Elapsed_Us, Speed));
      else
         return
           Line_Of
             (Messages.Format_Message (E),
              Timing.To_Bridge_Ms (E.Elapsed_Us, Speed));
      end if;
   end Format_Line;

   procedure Write_Actual_Log
     (Output_Path    : String;
      Speed          : Timing.Speed_Factor;
      Log_Overflowed : Boolean;
      OK             : out Boolean)
   is
      File       : Ada.Text_IO.File_Type;
      Opened     : Boolean;
      Count      : Run_Context.Log_Count;
      Entry_Item : Messages.Log_Entry;
      Found      : Boolean;
   begin
      OK := False;

      --  Never silently truncate an overflowed Event_Log.
      if Log_Overflowed then
         Ada.Text_IO.Flush;
         return;
      end if;

      File_IO_Boundary.Create_Write (File, Output_Path, Opened);
      if not Opened then
         Ada.Text_IO.Flush;
         return;
      end if;

      Count := Run_Context.Event_Log.Entry_Count;
      OK := True;

      for I in 1 .. Count loop
         pragma Loop_Invariant
           (Ada.Text_IO.Is_Open (File)
            and then Ada.Text_IO."="
              (Ada.Text_IO.Mode (File), Ada.Text_IO.Out_File));

         Run_Context.Event_Log.Read_Entry (I, Entry_Item, Found);
         if Found then
            if Entry_Item.Kind = Messages.Msg_Start_Timer
              and then Entry_Item.Timer_Ms > Natural'Last / Speed
            then
               OK := False;
               exit;
            end if;

            declare
               Line : constant String := Format_Line (Entry_Item, Speed);
            begin
               if Line'Length > 0 then
                  Ada.Text_IO.Put_Line (File, Line);
               end if;
            end;
         end if;
      end loop;

      Ada.Text_IO.Close (File);
      pragma Assert (not Ada.Text_IO.Is_Open (File));
      Ada.Text_IO.Flush;
   end Write_Actual_Log;

end Log_Writer;
