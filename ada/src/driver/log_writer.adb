pragma Ada_2022;
with File_IO_Boundary;
with Messages;

package body Log_Writer with SPARK_Mode is

   use type Messages.Log_Msg_Kind;

   Max_Bridge_Ms : constant Long_Long_Integer :=
     (Timing.Max_Elapsed_Us * 1_000) / 1_000;

   function Format_Bridge_Ms (N : Long_Long_Integer) return String with
     Global => null,
     Pre    => N >= 0 and then N <= Max_Bridge_Ms
   is
      Buf   : String (1 .. 12) := [others => '0'];
      Pos   : Positive range 1 .. 12 := 12;
      Rem_V : Long_Long_Integer := N;
      Digit : Long_Long_Integer range 0 .. 9;
   begin
      if N = 0 then
         return "0";
      end if;

      Digit := Rem_V mod 10;
      Rem_V := Rem_V / 10;
      Buf (12) := Character'Val (Character'Pos ('0') + Integer (Digit));

      while Rem_V > 0 and then Pos > 1 loop
         pragma Loop_Variant (Decreases => Rem_V);
         Pos := Pos - 1;
         Digit := Rem_V mod 10;
         Rem_V := Rem_V / 10;
         Buf (Pos) := Character'Val (Character'Pos ('0') + Integer (Digit));
      end loop;

      return Buf (Pos .. 12);
   end Format_Bridge_Ms;

   procedure Write_Actual_Log
     (Output_Path : String;
      Speed       : Timing.Speed_Factor;
      OK          : out Boolean)
   is
      File            : Ada.Text_IO.File_Type;
      Opened          : Boolean;
      Count           : Run_Context.Log_Count;
      Entry_Item      : Messages.Log_Entry;
      Formatted_Entry : Messages.Log_Entry;
      Found           : Boolean;
      Overflowed      : Boolean;
      Bridge_Ms       : Long_Long_Integer;
   begin
      OK := False;

      --  Never silently truncate an overflowed Event_Log.
      Overflowed := Run_Context.Event_Log.Has_Overflowed;
      if Overflowed then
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
         if Found and then not Messages.Is_Received_Copy (Entry_Item) then
            Bridge_Ms := Timing.To_Bridge_Ms (Entry_Item.Elapsed_Us, Speed);

            if Entry_Item.Kind = Messages.Msg_Start_Timer then
               if Entry_Item.Timer_Ms > Natural'Last / Speed then
                  OK := False;
                  exit;
               end if;
               Formatted_Entry :=
                 (Entry_Item with delta
                    Timer_Ms =>
                      Timing.Unscale_Timer_Ms (Entry_Item.Timer_Ms, Speed));
            else
               Formatted_Entry := Entry_Item;
            end if;

            Ada.Text_IO.Put (File, Messages.Format_Message (Formatted_Entry));
            Ada.Text_IO.Put (File, " # ");
            Ada.Text_IO.Put (File, Format_Bridge_Ms (Bridge_Ms));
            Ada.Text_IO.Put_Line (File, " ms");
         end if;
      end loop;

      Ada.Text_IO.Close (File);
      pragma Assert (not Ada.Text_IO.Is_Open (File));
      Ada.Text_IO.Flush;
   end Write_Actual_Log;

end Log_Writer;
