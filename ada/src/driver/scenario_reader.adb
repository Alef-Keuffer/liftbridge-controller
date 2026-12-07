pragma Ada_2022;
with File_IO_Boundary;

package body Scenario_Reader with SPARK_Mode is

   Max_Line_Length : constant Positive := 512;
   Max_Tokens      : constant Positive := 9;

   type Token_Span is record
      First : Positive := 1;
      Last  : Natural  := 0;
   end record;

   subtype Token_Index is Positive range 1 .. Max_Tokens;
   subtype Token_Count is Natural range 0 .. Max_Tokens;
   type Token_Array is array (Token_Index) of Token_Span;

   function Is_Space (C : Character) return Boolean is
     (C = ' ' or else C = ASCII.HT or else C = ASCII.CR)
   with Global => null;

   procedure Trim_Bounds
     (S         : String;
      First     : out Positive;
      Last      : out Natural;
      Non_Empty : out Boolean)
   with
     Global => null,
     Post   => (if Non_Empty then
                   First in S'Range
                   and then Last in First .. S'Last
                else
                   First = 1 and then Last = 0)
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
         exit when not Is_Space (S (F));
         if F = S'Last then
            return;
         end if;
         F := F + 1;
      end loop;

      L := S'Last;
      loop
         pragma Loop_Invariant (L in F .. S'Last);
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
     Global => null,
     Pre    => Max_V >= 9 and then Max_V <= Max_Scenario_Ms,
     Post   => (if OK then Value <= Max_V else Value = 0)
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
         if S (I) not in '0' .. '9' then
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

   procedure Tokenize
     (S      : String;
      Tokens : out Token_Array;
      Count  : out Token_Count;
      OK     : out Boolean)
   with
     Global => null,
     Post   => (for all K in 1 .. Count =>
                  Tokens (K).First in S'Range
                  and then Tokens (K).Last in Tokens (K).First .. S'Last)
   is
      I     : Positive;
      Start : Positive;
      Stop  : Positive;
   begin
      Tokens := [others => (First => 1, Last => 0)];
      Count := 0;
      OK := True;

      if S'Length = 0 then
         return;
      end if;

      I := S'First;
      loop
         pragma Loop_Invariant (I in S'Range);
         pragma Loop_Invariant
           (for all K in 1 .. Count =>
              Tokens (K).First in S'Range
              and then Tokens (K).Last in Tokens (K).First .. S'Last);

         while Is_Space (S (I)) loop
            pragma Loop_Invariant (I in S'Range);
            if I = S'Last then
               return;
            end if;
            I := I + 1;
         end loop;

         Start := I;
         Stop := I;
         loop
            pragma Loop_Invariant (Stop in Start .. S'Last);
            if Stop = S'Last then
               exit;
            elsif Is_Space (S (Stop + 1)) then
               exit;
            end if;
            Stop := Stop + 1;
         end loop;

         if Count = Max_Tokens then
            OK := False;
            return;
         end if;

         Count := Count + 1;
         Tokens (Count) := (First => Start, Last => Stop);

         if Stop = S'Last then
            return;
         end if;
         I := Stop + 1;
      end loop;
   end Tokenize;

   procedure Parse_Parameter
     (Content : String;
      Eq_Pos  : Positive;
      Data    : in out Scenario;
      OK      : out Boolean)
   with
     Global => null,
     Pre    => Content'Length > 0 and then Eq_Pos in Content'Range
   is
      Key_First : Positive;
      Key_Last  : Natural;
      Key_OK    : Boolean;
      Val_First : Positive;
      Val_Last  : Natural;
      Val_OK    : Boolean;
      Parsed    : Natural;
      Num_OK    : Boolean;
      Tokens    : Token_Array;
      T_Count   : Token_Count;
      Tok_OK    : Boolean;
   begin
      OK := False;
      if Eq_Pos = Content'First or else Eq_Pos = Content'Last then
         return;
      end if;

      Trim_Bounds
        (Content (Content'First .. Eq_Pos - 1), Key_First, Key_Last, Key_OK);
      Trim_Bounds
        (Content (Eq_Pos + 1 .. Content'Last), Val_First, Val_Last, Val_OK);
      if not Key_OK or else not Val_OK then
         return;
      end if;

      declare
         Key : constant String := Content (Key_First .. Key_Last);
         Val : constant String := Content (Val_First .. Val_Last);
      begin
         if Key = "car_cross" then
            Parse_Natural_Bounded (Val, Max_Scenario_Ms, Parsed, Num_OK);
            if Num_OK then
               Data.Car_Cross_Ms := Parsed;
               OK := True;
            end if;
         elsif Key = "boat_enter" then
            Parse_Natural_Bounded (Val, Max_Scenario_Ms, Parsed, Num_OK);
            if Num_OK then
               Data.Boat_Enter_Ms := Parsed;
               OK := True;
            end if;
         elsif Key = "boat_pass" then
            Parse_Natural_Bounded (Val, Max_Scenario_Ms, Parsed, Num_OK);
            if Num_OK then
               Data.Boat_Pass_Ms := Parsed;
               OK := True;
            end if;
         elsif Key = "barrier_travel" then
            Parse_Natural_Bounded (Val, Max_Scenario_Ms, Parsed, Num_OK);
            if Num_OK and then Parsed >= 1 then
               Data.Barrier_Travel_Ms := Parsed;
               OK := True;
            end if;
         elsif Key = "span_travel" then
            Parse_Natural_Bounded (Val, Max_Scenario_Ms, Parsed, Num_OK);
            if Num_OK and then Parsed >= 1 then
               Data.Span_Travel_Ms := Parsed;
               OK := True;
            end if;
         elsif Key = "stuck" then
            Tokenize (Val, Tokens, T_Count, Tok_OK);
            if Tok_OK and then T_Count = 2 then
               declare
                  Target : constant String :=
                    Val (Tokens (1).First .. Tokens (1).Last);
                  Num_S  : constant String :=
                    Val (Tokens (2).First .. Tokens (2).Last);
               begin
                  Parse_Natural_Bounded
                    (Num_S, Max_Scenario_Ms, Parsed, Num_OK);
                  if Num_OK and then Parsed >= 1 then
                     if Target = "barriers" then
                        Data.Stuck_Barrier_Movement := Parsed;
                        Data.Stuck_Span_Movement := 0;
                        OK := True;
                     elsif Target = "span" then
                        Data.Stuck_Barrier_Movement := 0;
                        Data.Stuck_Span_Movement := Parsed;
                        OK := True;
                     end if;
                  end if;
               end;
            end if;
         end if;
      end;
   end Parse_Parameter;

   procedure Parse_Traffic
     (Content : String;
      Data    : in out Scenario;
      OK      : out Boolean)
   with
     Global => null,
     Pre    => Content'Length > 0
   is
      Tokens  : Token_Array;
      T_Count : Token_Count;
      Tok_OK  : Boolean;
      Id_Val  : Natural;
      Id_OK   : Boolean;
      At_Val  : Natural;
      At_OK   : Boolean;
      TB_Val  : Natural;
      TB_OK   : Boolean;
   begin
      OK := False;
      Tokenize (Content, Tokens, T_Count, Tok_OK);
      if not Tok_OK then
         return;
      end if;

      if T_Count = 4 then
         declare
            Kind_S : constant String :=
              Content (Tokens (1).First .. Tokens (1).Last);
            Id_S   : constant String :=
              Content (Tokens (2).First .. Tokens (2).Last);
            At_Kw  : constant String :=
              Content (Tokens (3).First .. Tokens (3).Last);
            Time_S : constant String :=
              Content (Tokens (4).First .. Tokens (4).Last);
         begin
            if At_Kw /= "at" then
               return;
            end if;
            Parse_Natural_Bounded (Id_S, Max_Id, Id_Val, Id_OK);
            Parse_Natural_Bounded (Time_S, Max_Scenario_Ms, At_Val, At_OK);
            if not Id_OK or else Id_Val = 0 or else not At_OK then
               return;
            end if;

            if Kind_S = "car" then
               if Data.Num_Cars < Max_Cars
                 and then Data.Item_Count < Max_Order
               then
                  Data.Num_Cars := Data.Num_Cars + 1;
                  Data.Item_Count := Data.Item_Count + 1;
                  Data.Cars (Data.Num_Cars) :=
                    (Id         => Id_Val,
                     Arrive_Ms  => At_Val,
                     File_Order => Data.Item_Count);
                  if At_Val > Data.Last_Timestamp_Ms then
                     Data.Last_Timestamp_Ms := At_Val;
                  end if;
                  OK := True;
               end if;
            elsif Kind_S = "boat" then
               if Data.Num_Boats < Max_Boats
                 and then Data.Item_Count < Max_Order
               then
                  Data.Num_Boats := Data.Num_Boats + 1;
                  Data.Item_Count := Data.Item_Count + 1;
                  Data.Boats (Data.Num_Boats) :=
                    (Id            => Id_Val,
                     Arrive_Ms     => At_Val,
                     Has_Turn_Back => False,
                     Turn_Back_Ms  => 0,
                     File_Order    => Data.Item_Count);
                  if At_Val > Data.Last_Timestamp_Ms then
                     Data.Last_Timestamp_Ms := At_Val;
                  end if;
                  OK := True;
               end if;
            end if;
         end;
      elsif T_Count = 8 then
         declare
            Kind_S  : constant String :=
              Content (Tokens (1).First .. Tokens (1).Last);
            Id_S    : constant String :=
              Content (Tokens (2).First .. Tokens (2).Last);
            At1_Kw  : constant String :=
              Content (Tokens (3).First .. Tokens (3).Last);
            Time1_S : constant String :=
              Content (Tokens (4).First .. Tokens (4).Last);
            Turns_S : constant String :=
              Content (Tokens (5).First .. Tokens (5).Last);
            Back_S  : constant String :=
              Content (Tokens (6).First .. Tokens (6).Last);
            At2_Kw  : constant String :=
              Content (Tokens (7).First .. Tokens (7).Last);
            Time2_S : constant String :=
              Content (Tokens (8).First .. Tokens (8).Last);
         begin
            if Kind_S /= "boat"
              or else At1_Kw /= "at"
              or else Turns_S /= "turns"
              or else Back_S /= "back"
              or else At2_Kw /= "at"
            then
               return;
            end if;

            Parse_Natural_Bounded (Id_S, Max_Id, Id_Val, Id_OK);
            Parse_Natural_Bounded (Time1_S, Max_Scenario_Ms, At_Val, At_OK);
            Parse_Natural_Bounded (Time2_S, Max_Scenario_Ms, TB_Val, TB_OK);
            if not Id_OK
              or else Id_Val = 0
              or else not At_OK
              or else not TB_OK
              or else TB_Val < At_Val
            then
               return;
            end if;

            if Data.Num_Boats < Max_Boats
              and then Data.Item_Count < Max_Order
            then
               Data.Num_Boats := Data.Num_Boats + 1;
               Data.Item_Count := Data.Item_Count + 1;
               Data.Boats (Data.Num_Boats) :=
                 (Id            => Id_Val,
                  Arrive_Ms     => At_Val,
                  Has_Turn_Back => True,
                  Turn_Back_Ms  => TB_Val,
                  File_Order    => Data.Item_Count);
               if TB_Val > Data.Last_Timestamp_Ms then
                  Data.Last_Timestamp_Ms := TB_Val;
               end if;
               OK := True;
            end if;
         end;
      end if;
   end Parse_Traffic;

   procedure Parse_Line
     (Line : String;
      Data : in out Scenario;
      OK   : out Boolean)
   is
      End_Pos   : Natural := 0;
      Has_Code  : Boolean := False;
      First     : Positive;
      Last      : Natural;
      Non_Empty : Boolean;
      Has_Eq    : Boolean := False;
      Eq_Pos    : Positive := 1;
   begin
      if Line'Length = 0 then
         OK := True;
         return;
      end if;

      --  Strip any comment beginning with '#'.
      for I in Line'Range loop
         pragma Loop_Invariant
           (if Has_Code then End_Pos in Line'First .. Line'Last);
         if Line (I) = '#' then
            exit;
         end if;
         End_Pos := I;
         Has_Code := True;
      end loop;

      if not Has_Code then
         OK := True;
         return;
      end if;

      Trim_Bounds (Line (Line'First .. End_Pos), First, Last, Non_Empty);
      if not Non_Empty then
         OK := True;
         return;
      end if;

      for I in First .. Last loop
         pragma Loop_Invariant
           (if Has_Eq then Eq_Pos in First .. Last);
         if Line (I) = '=' then
            Has_Eq := True;
            Eq_Pos := I;
            exit;
         end if;
      end loop;

      if Has_Eq then
         Parse_Parameter (Line (First .. Last), Eq_Pos, Data, OK);
      else
         Parse_Traffic (Line (First .. Last), Data, OK);
      end if;
   end Parse_Line;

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
   begin
      Data := Default_Scenario;
      OK := False;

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

         File_IO_Boundary.Read_File_Line (File, Buffer, Last, Has_Line);
         exit when not Has_Line;

         Parse_Line (Buffer (1 .. Last), Data, Line_OK);
         if not Line_OK then
            OK := False;
            exit;
         end if;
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
