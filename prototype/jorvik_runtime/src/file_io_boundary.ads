pragma Ada_2022;
with Ada.Text_IO;

--  Boundary 2 of 3 (ADR-0014): opening/creating files via Ada.Text_IO.
--  Name_Error and Use_Error are not modelled in SPARK's Ada.Text_IO spec;
--  this boundary converts open/create failures into OK := False.
package File_IO_Boundary with SPARK_Mode is

   procedure Open_Read
     (File : in out Ada.Text_IO.File_Type;
      Path : String;
      OK   : out Boolean)
   with
     Global => (In_Out => Ada.Text_IO.File_System),
     Pre    => not Ada.Text_IO.Is_Open (File) and then Path'Length > 0,
     Post   => (if OK then
                   Ada.Text_IO.Is_Open (File)
                   and then Ada.Text_IO."=" (Ada.Text_IO.Mode (File), Ada.Text_IO.In_File)
                else
                   not Ada.Text_IO.Is_Open (File));

   procedure Create_Write
     (File : in out Ada.Text_IO.File_Type;
      Path : String;
      OK   : out Boolean)
   with
     Global => (In_Out => Ada.Text_IO.File_System),
     Pre    => not Ada.Text_IO.Is_Open (File) and then Path'Length > 0,
     Post   => (if OK then
                   Ada.Text_IO.Is_Open (File)
                   and then Ada.Text_IO."=" (Ada.Text_IO.Mode (File), Ada.Text_IO.Out_File)
                else
                   not Ada.Text_IO.Is_Open (File));

   procedure Read_Stdin_Line
     (Buffer   : out String;
      Last     : out Natural;
      Has_Line : out Boolean)
   with
     Global => (In_Out => Ada.Text_IO.File_System),
     Pre    => Buffer'Length > 0,
     Post   => (if Has_Line then
                   Last in Buffer'First - 1 .. Buffer'Last
                else
                   Last = 0);

end File_IO_Boundary;
