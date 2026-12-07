pragma Ada_2022;
with Ada.IO_Exceptions;

--  Boundary 2 of 3 (ADR-0014): sole SPARK_Mode => Off body for file I/O.
package body File_IO_Boundary with SPARK_Mode => Off is

   procedure Open_Read
     (File : in out Ada.Text_IO.File_Type;
      Path : String;
      OK   : out Boolean)
   is
   begin
      Ada.Text_IO.Open
        (File => File,
         Mode => Ada.Text_IO.In_File,
         Name => Path);
      OK := True;
   exception
      when Ada.IO_Exceptions.Name_Error
         | Ada.IO_Exceptions.Use_Error
         | Ada.IO_Exceptions.Status_Error =>
         OK := False;
   end Open_Read;

   procedure Create_Write
     (File : in out Ada.Text_IO.File_Type;
      Path : String;
      OK   : out Boolean)
   is
   begin
      Ada.Text_IO.Create
        (File => File,
         Mode => Ada.Text_IO.Out_File,
         Name => Path);
      OK := True;
   exception
      when Ada.IO_Exceptions.Name_Error
         | Ada.IO_Exceptions.Use_Error
         | Ada.IO_Exceptions.Status_Error =>
         OK := False;
   end Create_Write;

   procedure Read_Stdin_Line
     (Buffer   : out String;
      Last     : out Natural;
      Has_Line : out Boolean)
   is
   begin
      Buffer := [others => ' '];
      if Ada.Text_IO.End_Of_File then
         Last := 0;
         Has_Line := False;
      else
         Ada.Text_IO.Get_Line (Buffer, Last);
         Has_Line := True;
      end if;
   exception
      when Ada.IO_Exceptions.End_Error
         | Ada.IO_Exceptions.Device_Error =>
         Buffer := [others => ' '];
         Last := 0;
         Has_Line := False;
   end Read_Stdin_Line;

   procedure Read_File_Line
     (File     : Ada.Text_IO.File_Type;
      Buffer   : out String;
      Last     : out Natural;
      Has_Line : out Boolean)
   is
   begin
      Buffer := [others => ' '];
      if Ada.Text_IO.End_Of_File (File) then
         Last := 0;
         Has_Line := False;
      else
         Ada.Text_IO.Get_Line (File, Buffer, Last);
         Has_Line := True;
      end if;
   exception
      when Ada.IO_Exceptions.End_Error
         | Ada.IO_Exceptions.Device_Error
         | Ada.IO_Exceptions.Status_Error =>
         Buffer := [others => ' '];
         Last := 0;
         Has_Line := False;
   end Read_File_Line;

end File_IO_Boundary;
