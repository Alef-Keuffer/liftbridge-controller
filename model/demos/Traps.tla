------------------------------- MODULE Traps -------------------------------
(*
 * Trap invariants over the unchanged model (ADR-0015, Showcase Q16).
 * Each trap claims that something the model allows never happens, so TLC's
 * counterexample is a witness trace: a shortest behaviour that does it.
 * One config per trap in this folder; tlc.yml asserts that each one fails.
 *)
EXTENDS LiftBridge

\* A boat passes under the raised span.
Trap_NoBoatPasses == channelBoats = 0

\* The span gets stuck moving, and the span controller latches Fault.
Trap_NoSpanFault == spanCtrl /= "Fault"
=============================================================================
