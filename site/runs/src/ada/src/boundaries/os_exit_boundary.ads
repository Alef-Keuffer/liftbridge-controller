pragma Ada_2022;
--  Boundary 1 of 3 (ADR-0014): ending the process via GNAT.OS_Lib.OS_Exit.
--  Implements: C3
package OS_Exit_Boundary with SPARK_Mode is

   procedure Halt (Status : Integer) with
     Global            => null,
     No_Return,
     Always_Terminates,
     Program_Exit      => True;

end OS_Exit_Boundary;
