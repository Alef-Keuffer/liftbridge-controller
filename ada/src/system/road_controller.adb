pragma Ada_2022;

package body Road_Controller with SPARK_Mode is

   function Step (S : State; Event : Input) return Decision is
      pragma Unreferenced (Event);
   begin
      return (Next => S, Actions => Empty_Actions);
   end Step;

end Road_Controller;
