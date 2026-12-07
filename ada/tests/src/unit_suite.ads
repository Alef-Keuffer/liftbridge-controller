pragma Ada_2022;
with AUnit.Test_Suites;

--  Root AUnit test suite (zero heap allocation, never `with`s Bridge).
package Unit_Suite is

   function Suite return AUnit.Test_Suites.Access_Test_Suite;

end Unit_Suite;
