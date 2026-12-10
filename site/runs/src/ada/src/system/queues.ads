pragma Ada_2022;
with Bounded_Queue;
with Messages;
with Run_Context;
with Timing;

--  The eight bounded FIFO queues (six inboxes and two hardware reply queues),
--  each of capacity QUEUE = 16 >= 16 at Run_Context.Protected_Ceiling.
--  Implements: C1, AS10, AS11, AS12, D1
package Queues with SPARK_Mode is

   package Road_Queues is new Bounded_Queue
     (Element_Type    => Messages.Road_Msg,
      Default_Element => Messages.Span_Occupied,
      Capacity        => Timing.QUEUE,
      Ceiling         => Run_Context.Protected_Ceiling);

   package River_Queues is new Bounded_Queue
     (Element_Type    => Messages.River_Msg,
      Default_Element => Messages.Approach_Occupied,
      Capacity        => Timing.QUEUE,
      Ceiling         => Run_Context.Protected_Ceiling);

   package Span_Queues is new Bounded_Queue
     (Element_Type    => Messages.Span_Msg,
      Default_Element => Messages.Request,
      Capacity        => Timing.QUEUE,
      Ceiling         => Run_Context.Protected_Ceiling);

   package Road_HW_Queues is new Bounded_Queue
     (Element_Type    => Messages.Road_HW_Msg,
      Default_Element => Messages.Enter,
      Capacity        => Timing.QUEUE,
      Ceiling         => Run_Context.Protected_Ceiling);

   package River_HW_Queues is new Bounded_Queue
     (Element_Type    => Messages.River_HW_Msg,
      Default_Element => Messages.Arrive,
      Capacity        => Timing.QUEUE,
      Ceiling         => Run_Context.Protected_Ceiling);

   package Span_HW_Queues is new Bounded_Queue
     (Element_Type    => Messages.Span_HW_Msg,
      Default_Element => Messages.Motor_Raise,
      Capacity        => Timing.QUEUE,
      Ceiling         => Run_Context.Protected_Ceiling);

   package Road_Reply_Queues is new Bounded_Queue
     (Element_Type    => Messages.Road_Reply,
      Default_Element => Messages.Green,
      Capacity        => Timing.QUEUE,
      Ceiling         => Run_Context.Protected_Ceiling);

   package River_Reply_Queues is new Bounded_Queue
     (Element_Type    => Messages.River_Reply,
      Default_Element => Messages.Green,
      Capacity        => Timing.QUEUE,
      Ceiling         => Run_Context.Protected_Ceiling);

   Road_Inbox        : Road_Queues.Queue;
   River_Inbox       : River_Queues.Queue;
   Span_Inbox        : Span_Queues.Queue;
   Road_HW_Inbox     : Road_HW_Queues.Queue;
   River_HW_Inbox    : River_HW_Queues.Queue;
   Span_HW_Inbox     : Span_HW_Queues.Queue;
   Road_Reply_Queue  : Road_Reply_Queues.Queue;
   River_Reply_Queue : River_Reply_Queues.Queue;

end Queues;
