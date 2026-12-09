pragma Ada_2022;
with File_IO_Boundary;

package body Scenario_Reader with SPARK_Mode is

   Max_Line_Length : constant Positive := 512;

   procedure Trim_Bounds
     (S         : String;
      First     : out Positive;
      Last      : out Natural;
      Non_Empty : out Boolean)
   with
     Always_Terminates,
     Global => null,
     Post   => (if Non_Empty then Is_Trimmed (S, First, Last)
                else First = 1
                     and then Last = 0
                     and then (for all I in S'Range => Is_Space (S (I))))
   is
      F : Positive;
      L : Positive;
   begin
      First := 1;
      Last := 0;
      Non_Empty := False;
      if S'Length = 0 then
         return;
      end if;

      F := S'First;
      loop
         pragma Loop_Invariant (F in S'Range);
         pragma Loop_Invariant
           (for all I in S'First .. F - 1 => Is_Space (S (I)));
         pragma Loop_Variant (Increases => F);
         exit when not Is_Space (S (F));
         if F = S'Last then
            return;
         end if;
         F := F + 1;
      end loop;

      L := S'Last;
      loop
         pragma Loop_Invariant (L in F .. S'Last);
         pragma Loop_Invariant (not Is_Space (S (F)));
         pragma Loop_Invariant
           (for all I in S'Range => (if I > L then Is_Space (S (I))));
         pragma Loop_Variant (Decreases => L);
         exit when not Is_Space (S (L));
         exit when L = F;
         L := L - 1;
      end loop;

      First := F;
      Last := L;
      Non_Empty := True;
   end Trim_Bounds;

   procedure Parse_Natural_Bounded
     (S     : String;
      Max_V : Natural;
      Value : out Natural;
      OK    : out Boolean)
   with
     Always_Terminates,
     Global => null,
     Pre    => Max_V >= 9 and then Max_V <= Max_Scenario_Ms,
     Post   => (if OK then Value <= Max_V and then Is_Decimal (S, Value)
                else Value = 0)
   is
      Acc : Natural := 0;
      D   : Natural;
   begin
      Value := 0;
      OK := False;
      if S'Length = 0 then
         return;
      end if;

      for I in S'Range loop
         pragma Loop_Invariant (Acc <= Max_V);
         pragma Loop_Invariant
           (for all J in S'First .. I - 1 => Is_Digit (S (J)));
         pragma Loop_Invariant
           (Digits_Value (S, I - 1) = Long_Long_Integer (Acc));
         if not Is_Digit (S (I)) then
            return;
         end if;
         D := Character'Pos (S (I)) - Character'Pos ('0');
         if Acc > (Max_V - D) / 10 then
            return;
         end if;
         Acc := Acc * 10 + D;
      end loop;

      Value := Acc;
      OK := True;
   end Parse_Natural_Bounded;

   --  W (1 .. N) are the words of S (S'First .. Last): Is_Words for a prefix.
   function Words_Through
     (S    : String;
      W    : Word_Array;
      N    : Word_Count;
      Last : Natural) return Boolean
   is ((for all K in 1 .. N =>
          W (K).First in S'Range
          and then W (K).Last in W (K).First .. S'Last
          and then W (K).Last <= Last
          and then (for all I in W (K).First .. W (K).Last =>
                      not Is_Space (S (I))))
       and then (for all K in 2 .. N => W (K).First - 1 > W (K - 1).Last)
       and then
         (if N = 0 then (for all I in S'First .. Last => Is_Space (S (I)))
          else
            (for all I in S'First .. W (1).First - 1 => Is_Space (S (I)))
            and then (for all K in 2 .. N =>
                        (for all I in W (K - 1).Last + 1 .. W (K).First - 1 =>
                           Is_Space (S (I))))
            and then (for all I in S'First .. Last =>
                        (if I > W (N).Last then Is_Space (S (I))))))
   with
     Ghost,
     Global => null,
     Pre    => Last <= S'Last;

   procedure Tokenize
     (S     : String;
      Words : out Word_Array;
      Count : out Word_Count;
      OK    : out Boolean)
   with
     Always_Terminates,
     Global => null,
     Post   => (if OK then Is_Words (S, Words, Count))
   is
      I     : Positive;
      Start : Positive;
      Stop  : Positive;
   begin
      Words := [others => (First => 1, Last => 0)];
      Count := 0;
      OK := True;

      if S'Length = 0 then
         return;
      end if;

      I := S'First;
      loop
         pragma Loop_Invariant (I in S'Range);
         pragma Loop_Invariant (Words_Through (S, Words, Count, I - 1));
         pragma Loop_Invariant
           (if Count > 0 then
              Words (Count).Last = I - 1 and then Is_Space (S (I)));
         pragma Loop_Variant (Increases => I);

         while Is_Space (S (I)) loop
            pragma Loop_Invariant (I in S'Range);
            pragma Loop_Invariant (Words_Through (S, Words, Count, I - 1));
            pragma Loop_Invariant
              (if Count > 0 then Words (Count).Last <= I - 1);
            pragma Loop_Variant (Increases => I);
            if I = S'Last then
               return;
            end if;
            I := I + 1;
         end loop;
         pragma Assert (if Count > 0 then Words (Count).Last < I - 1);

         Start := I;
         Stop := I;
         loop
            pragma Loop_Invariant (Stop in Start .. S'Last);
            pragma Loop_Invariant
              (for all J in Start .. Stop => not Is_Space (S (J)));
            pragma Loop_Variant (Increases => Stop);
            if Stop = S'Last then
               exit;
            elsif Is_Space (S (Stop + 1)) then
               exit;
            end if;
            Stop := Stop + 1;
         end loop;

         if Count = Max_Words then
            OK := False;
            return;
         end if;

         Count := Count + 1;
         Words (Count) := (First => Start, Last => Stop);

         if Stop = S'Last then
            return;
         end if;
         I := Stop + 1;
      end loop;
   end Tokenize;

   --  A line with '=' in its code is a parameter: `<name> = <value>`.
   procedure Classify_Parameter
     (Line : String;
      P    : in out Parsed_Line)
   with
     Always_Terminates,
     Global => null,
     Pre    => P.Kind = Malformed
               and then Line'Length > 0
               and then Is_Code_Last (Line, P.Code_Last)
               and then P.Eq_Pos in Line'First .. P.Code_Last
               and then Line (P.Eq_Pos) = '='
               and then (for all I in Line'First .. P.Eq_Pos - 1 =>
                           Line (I) /= '=')
               and then not (for all I in Line'First .. P.Code_Last =>
                               Is_Space (Line (I))),
     Post   => Is_Parse_Of (Line, P)
   is
      Key_First : Positive;
      Key_Last  : Natural;
      Key_OK    : Boolean;
      Val_First : Positive;
      Val_Last  : Natural;
      Val_OK    : Boolean;
      Parsed    : Natural;
      Num_OK    : Boolean;
      Words     : Word_Array;
      Count     : Word_Count;
      Tok_OK    : Boolean;
   begin
      if P.Eq_Pos = P.Code_Last then
         return;
      end if;

      Trim_Bounds
        (Line (Line'First .. P.Eq_Pos - 1), Key_First, Key_Last, Key_OK);
      Trim_Bounds
        (Line (P.Eq_Pos + 1 .. P.Code_Last), Val_First, Val_Last, Val_OK);
      if not Key_OK or else not Val_OK then
         return;
      end if;
      P.Key := (First => Key_First, Last => Key_Last);
      P.Val := (First => Val_First, Last => Val_Last);

      declare
         Key : constant String := Line (Key_First .. Key_Last);
         Val : constant String := Line (Val_First .. Val_Last);
      begin
         if Key = "car_cross"
           or else Key = "boat_enter"
           or else Key = "boat_pass"
         then
            Parse_Natural_Bounded (Val, Max_Scenario_Ms, Parsed, Num_OK);
            if Num_OK then
               P.Value := Parsed;
               P.Kind :=
                 (if Key = "car_cross" then Car_Cross_Line
                  elsif Key = "boat_enter" then Boat_Enter_Line
                  else Boat_Pass_Line);
            end if;
         elsif Key = "barrier_travel" or else Key = "span_travel" then
            Parse_Natural_Bounded (Val, Max_Scenario_Ms, Parsed, Num_OK);
            if Num_OK and then Parsed >= 1 then
               P.Travel_Ms := Parsed;
               P.Kind :=
                 (if Key = "barrier_travel" then Barrier_Travel_Line
                  else Span_Travel_Line);
            end if;
         elsif Key = "stuck" then
            Tokenize (Val, Words, Count, Tok_OK);
            if Tok_OK and then Count = 2 then
               Parse_Natural_Bounded
                 (Val (Words (2).First .. Words (2).Last),
                  Max_Scenario_Ms, Parsed, Num_OK);
               if Num_OK and then Parsed >= 1 then
                  if Val (Words (1).First .. Words (1).Last) = "barriers" then
                     P.Kind := Stuck_Barriers_Line;
                  elsif Val (Words (1).First .. Words (1).Last) = "span" then
                     P.Kind := Stuck_Span_Line;
                  end if;
                  P.Movement := Parsed;
                  P.Words := Words;
                  P.Num_Words := Count;
               end if;
            end if;
         end if;
      end;
   end Classify_Parameter;

   --  A line without '=' is a car or a boat:
   --  `car <id> at <ms>`, `boat <id> at <ms>`, or
   --  `boat <id> at <ms> turns back at <ms>`.
   procedure Classify_Traffic
     (Line : String;
      P    : in out Parsed_Line)
   with
     Always_Terminates,
     Global => null,
     Pre    => P.Kind = Malformed
               and then Line'Length > 0
               and then Is_Code_Last (Line, P.Code_Last)
               and then (for all I in Line'First .. P.Code_Last =>
                           Line (I) /= '=')
               and then not (for all I in Line'First .. P.Code_Last =>
                               Is_Space (Line (I))),
     Post   => Is_Parse_Of (Line, P)
   is
      Words  : Word_Array;
      Count  : Word_Count;
      Tok_OK : Boolean;
      Id_Val : Natural;
      Id_OK  : Boolean;
      At_Val : Natural;
      At_OK  : Boolean;
      TB_Val : Natural;
      TB_OK  : Boolean;
   begin
      Tokenize (Line (Line'First .. P.Code_Last), Words, Count, Tok_OK);
      if not Tok_OK or else (Count /= 4 and then Count /= 8) then
         return;
      end if;

      declare
         Kind_S : constant String :=
           Line (Words (1).First .. Words (1).Last);
         Id_S   : constant String :=
           Line (Words (2).First .. Words (2).Last);
         At_Kw  : constant String :=
           Line (Words (3).First .. Words (3).Last);
         Time_S : constant String :=
           Line (Words (4).First .. Words (4).Last);
      begin
         if (Kind_S /= "car" and then Kind_S /= "boat") or else At_Kw /= "at"
         then
            return;
         end if;
         Parse_Natural_Bounded (Id_S, Max_Id, Id_Val, Id_OK);
         Parse_Natural_Bounded (Time_S, Max_Scenario_Ms, At_Val, At_OK);
         if not Id_OK or else Id_Val = 0 or else not At_OK then
            return;
         end if;

         if Count = 4 then
            P.Kind := (if Kind_S = "car" then Car_Line else Boat_Line);
         else
            declare
               Turns_S : constant String :=
                 Line (Words (5).First .. Words (5).Last);
               Back_S  : constant String :=
                 Line (Words (6).First .. Words (6).Last);
               At2_Kw  : constant String :=
                 Line (Words (7).First .. Words (7).Last);
               Time2_S : constant String :=
                 Line (Words (8).First .. Words (8).Last);
            begin
               if Kind_S /= "boat"
                 or else Turns_S /= "turns"
                 or else Back_S /= "back"
                 or else At2_Kw /= "at"
               then
                  return;
               end if;
               Parse_Natural_Bounded
                 (Time2_S, Max_Scenario_Ms, TB_Val, TB_OK);
               if not TB_OK or else TB_Val < At_Val then
                  return;
               end if;
               P.Turn_Back_Ms := TB_Val;
               P.Kind := Boat_Turn_Back_Line;
            end;
         end if;
         P.Id := Id_Val;
         P.At_Ms := At_Val;
         P.Words := Words;
         P.Num_Words := Count;
      end;
   end Classify_Traffic;

   function Classify (Line : String) return Parsed_Line is
      P         : Parsed_Line;
      Code_Last : Natural;
      First     : Positive;
      Last      : Natural;
      Non_Empty : Boolean;
      Has_Eq    : Boolean := False;
   begin
      if Line'Length = 0 then
         P.Kind := Blank;
         return P;
      end if;
      Code_Last := Line'First - 1;

      --  The code ends before the first '#'.
      for I in Line'Range loop
         pragma Loop_Invariant (Code_Last = I - 1);
         pragma Loop_Invariant
           (for all J in Line'First .. I - 1 => Line (J) /= '#');
         exit when Line (I) = '#';
         Code_Last := I;
      end loop;
      P.Code_Last := Code_Last;

      Trim_Bounds (Line (Line'First .. Code_Last), First, Last, Non_Empty);
      if not Non_Empty then
         P.Kind := Blank;
         return P;
      end if;

      --  Only spaces surround First .. Last, so the first '=' is in it.
      for I in First .. Last loop
         pragma Loop_Invariant (not Has_Eq);
         pragma Loop_Invariant
           (for all J in Line'First .. I - 1 => Line (J) /= '=');
         if Line (I) = '=' then
            Has_Eq := True;
            P.Eq_Pos := I;
            exit;
         end if;
      end loop;

      if Has_Eq then
         Classify_Parameter (Line, P);
      else
         Classify_Traffic (Line, P);
      end if;
      return P;
   end Classify;

   procedure Parse_Line
     (Line : String;
      Data : in out Scenario;
      OK   : out Boolean)
   is
      P : constant Parsed_Line := Classify (Line);
   begin
      OK := Accepts (Data, P);
      Data := Apply (Data, P);
   end Parse_Line;

   --  Apply_All only reads the first N lines.
   procedure Lemma_Apply_All_Prefix
     (A, B : Line_Sequences.Sequence;
      N    : Big_Natural)
   with
     Ghost              => SPARKlib_Full,
     Global             => null,
     Pre                => N <= Line_Sequences.Length (A)
                           and then Line_Sequences.Equal_Prefix (A, B),
     Post               => Apply_All (A, N) = Apply_All (B, N),
     Subprogram_Variant => (Decreases => N);

   procedure Lemma_Apply_All_Prefix
     (A, B : Line_Sequences.Sequence;
      N    : Big_Natural)
   is
   begin
      if N > 0 then
         Lemma_Apply_All_Prefix (A, B, N - 1);
      end if;
   end Lemma_Apply_All_Prefix;

   procedure Read_File
     (Path : String;
      Data : out Scenario;
      OK   : out Boolean)
   is
      File     : Ada.Text_IO.File_Type;
      Opened   : Boolean;
      Buffer   : String (1 .. Max_Line_Length);
      Last     : Natural;
      Has_Line : Boolean;
      Line_OK  : Boolean;
      Before   : Line_Sequences.Sequence with Ghost => SPARKlib_Full;
   begin
      Data := Default_Scenario;
      OK := False;
      Lines_Read := Line_Sequences.Empty_Sequence;

      File_IO_Boundary.Open_Read (File, Path, Opened);
      if not Opened then
         return;
      end if;

      OK := True;
      loop
         pragma Loop_Invariant
           (Ada.Text_IO.Is_Open (File)
            and then Ada.Text_IO."="
              (Ada.Text_IO.Mode (File), Ada.Text_IO.In_File));
         pragma Loop_Invariant (OK);
         pragma Loop_Invariant
           (SPARKlib_Full =>
              Data =
                Apply_All (Lines_Read, Line_Sequences.Length (Lines_Read)));

         File_IO_Boundary.Read_File_Line (File, Buffer, Last, Has_Line);
         exit when not Has_Line;

         Parse_Line (Buffer (1 .. Last), Data, Line_OK);
         if not Line_OK then
            OK := False;
            exit;
         end if;

         Before := Lines_Read;
         Lines_Read :=
           Line_Sequences.Add (Lines_Read, Classify (Buffer (1 .. Last)));
         Lemma_Apply_All_Prefix
           (Before, Lines_Read, Line_Sequences.Length (Before));
      end loop;

      Ada.Text_IO.Close (File);
      pragma Assert (not Ada.Text_IO.Is_Open (File));
   end Read_File;

   function Scaled_Hardware
     (Data  : Scenario;
      Speed : Timing.Speed_Factor) return Timing.Hardware_Config
   is
      Scaled_Barrier : constant Natural :=
        Timing.Scale_Ms (Data.Barrier_Travel_Ms, Speed);
      Scaled_Span    : constant Natural :=
        Timing.Scale_Ms (Data.Span_Travel_Ms, Speed);
   begin
      return
        (Barrier_Travel_Ms      =>
           (if Scaled_Barrier >= 1 then Scaled_Barrier else 1),
         Span_Travel_Ms         =>
           (if Scaled_Span >= 1 then Scaled_Span else 1),
         Stuck_Barrier_Movement => Data.Stuck_Barrier_Movement,
         Stuck_Span_Movement    => Data.Stuck_Span_Movement);
   end Scaled_Hardware;

end Scenario_Reader;
