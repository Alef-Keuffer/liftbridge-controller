pragma Ada_2022;
package body Run_Context with SPARK_Mode is

   protected body Coordinator is

      entry Wait_Start (Cfg : out Run_Config) when Started is
      begin
         Cfg := Config;
      end Wait_Start;

      procedure Publish_Start (Cfg : Run_Config) is
      begin
         Config := Cfg;
         Started := True;
      end Publish_Start;

      function Stop_Requested return Boolean is
      begin
         return Stopping;
      end Stop_Requested;

      procedure Request_Stop is
      begin
         Stopping := True;
      end Request_Stop;

      procedure Acknowledge_Stop (Id : Worker_Id) is
      begin
         Acked_Map (Id) := True;
         All_Acked := (for all W in Worker_Id => Acked_Map (W));
      end Acknowledge_Stop;

      entry Wait_All_Stopped (Acked : out Ack_Range) when All_Acked is
      begin
         Acked := Worker_Count;
      end Wait_All_Stopped;

   end Coordinator;

   protected body Event_Log is

      procedure Set_Start_Time (T0 : Ada.Real_Time.Time) is
      begin
         Start_Time := T0;
         Last_Us := 0;
         Overflowed := False;
         Count := 0;
      end Set_Start_Time;

      procedure Append
        (Dir      : Messages.Direction;
         Source   : Messages.Controller_Id;
         Kind     : Messages.Log_Msg_Kind;
         Timer_Ms : Natural := 0)
      is
         Now    : constant Ada.Real_Time.Time := Ada.Real_Time.Clock;
         Raw_Us : Timing.Elapsed_Us_Type :=
           Timing.Elapsed_Microseconds (Start_Time, Now);
      begin
         if Raw_Us < Last_Us then
            Raw_Us := Last_Us;
         end if;
         Last_Us := Raw_Us;

         if Count < Max_Log_Entries then
            Count := Count + 1;
            Entries (Count) :=
              (Elapsed_Us => Raw_Us,
               Dir        => Dir,
               Source     => Source,
               Kind       => Kind,
               Timer_Ms   => Timer_Ms);
         else
            Overflowed := True;
         end if;
      end Append;

      function Last_Log_Us return Timing.Elapsed_Us_Type is
      begin
         return Last_Us;
      end Last_Log_Us;

      function Entry_Count return Log_Count is
      begin
         return Count;
      end Entry_Count;

      function Has_Overflowed return Boolean is
      begin
         return Overflowed;
      end Has_Overflowed;

      procedure Read_Entry
        (Index : Log_Index;
         Item  : out Messages.Log_Entry;
         Found : out Boolean)
      is
      begin
         if Index <= Count then
            Item := Entries (Index);
            Found := True;
         else
            Item :=
              (Elapsed_Us => 0,
               Dir        => Messages.Dir_Out,
               Source     => Messages.Road,
               Kind       => Messages.Msg_Span_Occupied,
               Timer_Ms   => 0);
            Found := False;
         end if;
      end Read_Entry;

   end Event_Log;

end Run_Context;
