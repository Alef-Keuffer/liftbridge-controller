pragma Ada_2022;
with GNAT.OS_Lib;

package body OS_Exit_Boundary with SPARK_Mode => Off is

   procedure Halt (Status : Integer) is
   begin
      GNAT.OS_Lib.OS_Exit (Status);
   end Halt;

end OS_Exit_Boundary;
