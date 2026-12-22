---------------------------- MODULE ActorEngine ----------------------------
(***************************************************************************)
(* I-210: the actor engine of I-261 (api/ops/actors.ts, api/ops/forge-    *)
(* outbox.ts) as TLC sees it. Every message is a row first; a pass takes   *)
(* one instance's row lock (FOR UPDATE SKIP LOCKED), handles its oldest    *)
(* due message and commits state, sent messages and effects in one         *)
(* transaction, or crashes and commits nothing. A failed handler waits a   *)
(* retry and holds the instance's later messages back; after MaxAttempts   *)
(* it is dead and the instance moves on. Effects are outbox rows keyed so  *)
(* that unsent duplicates merge; a drain takes a row under a short lease,  *)
(* sends it, then records it (and its reply). A drain that dies between    *)
(* send and record, or overruns its lease, lets the row be sent again:     *)
(* the outbox is at least once, and exactly once only without that.        *)
(***************************************************************************)
EXTENDS Naturals, Sequences, FiniteSets

CONSTANTS
    Instances,   \* actor instances, e.g. {a, b}
    Passes,      \* scheduler passes running at once (Neon jobs, actor.send)
    Drains,      \* outbox drains running at once
    Keys,        \* effect keys a handler may write (merge by key while unsent)
    MaxMsgs,     \* messages sent into the system, in all
    MaxAttempts, \* MAX_ATTEMPTS: a failing handler is dead after this many
    MaxCrashes   \* crashes and refusals in a behaviour (so every behaviour can end)

None == "none"
NoKey == "nokey"

VARIABLES
    msgs,      \* id -> [inst, seq, key, fails, reply]: what was sent
    status,    \* id -> "due" | "waits" (retry) | "done" | "dead"
    attempts,  \* id -> handler attempts so far
    handled,   \* inst -> ids in the order their steps committed (done or dead)
    lock,      \* inst -> the pass holding its row lock, or None
    pc,        \* pass -> "idle" | "locked"
    cur,       \* pass -> the message id it is handling (0 when idle)
    rows,      \* outbox: row id -> [key, st: "unsent"|"taken"|"sent", by, reply]
    sends,     \* row id -> how many times the service received it
    again,     \* row ids that a dead or late drain let go before it was recorded
    dpc,       \* drain -> "idle" | "took" | "sent"
    drow,      \* drain -> the row id it holds (0 when idle)
    crashes

vars == <<msgs, status, attempts, handled, lock, pc, cur, rows, sends, again, dpc, drow, crashes>>

Ids == 1..MaxMsgs
RowIds == 1..MaxMsgs
sent == DOMAIN msgs

Init ==
    /\ msgs = [i \in {} |-> 0]
    /\ status = [i \in {} |-> "due"]
    /\ attempts = [i \in {} |-> 0]
    /\ handled = [i \in Instances |-> <<>>]
    /\ lock = [i \in Instances |-> None]
    /\ pc = [p \in Passes |-> "idle"]
    /\ cur = [p \in Passes |-> 0]
    /\ rows = [r \in {} |-> 0]
    /\ sends = [r \in {} |-> 0]
    /\ again = {}
    /\ dpc = [d \in Drains |-> "idle"]
    /\ drow = [d \in Drains |-> 0]
    /\ crashes = 0

Extend(f, x, v) == [y \in DOMAIN f \cup {x} |-> IF y = x THEN v ELSE f[y]]

\* actor.send, a timer coming due, or a webhook: a new row in an instance's inbox. Its handler fails
\* its first `fails` attempts (MaxAttempts of them: dead), and it may write an effect (key).
NewMsg(inst, key, fails, reply) ==
    LET id == Cardinality(sent) + 1 IN
    /\ msgs' = Extend(msgs, id, [inst |-> inst, seq |-> id, key |-> key, fails |-> fails, reply |-> reply])
    /\ status' = Extend(status, id, "due")
    /\ attempts' = Extend(attempts, id, 0)

Send(inst, key, fails) ==
    /\ Cardinality(sent) < MaxMsgs
    /\ NewMsg(inst, key, fails, FALSE)
    /\ UNCHANGED <<handled, lock, pc, cur, rows, sends, again, dpc, drow, crashes>>

\* The instance's head: its oldest message not yet done or dead (waiting a retry holds it back).
Open(inst) == {m \in sent : msgs[m].inst = inst /\ status[m] \in {"due", "waits"}}
HeadOf(inst) == CHOOSE m \in Open(inst) : \A n \in Open(inst) : msgs[m].seq <= msgs[n].seq

\* step(): the row lock is taken with SKIP LOCKED; the head is read; a head waiting out a retry
\* means there is nothing to do here.
Lock(p, inst) ==
    /\ pc[p] = "idle"
    /\ lock[inst] = None
    /\ Open(inst) # {}
    /\ status[HeadOf(inst)] = "due"
    /\ lock' = [lock EXCEPT ![inst] = p]
    /\ pc' = [pc EXCEPT ![p] = "locked"]
    /\ cur' = [cur EXCEPT ![p] = HeadOf(inst)]
    /\ UNCHANGED <<msgs, status, attempts, handled, rows, sends, again, dpc, drow, crashes>>

\* enqueue(): an unsent row with the same key takes the write (merge); else a new row.
Unsent(k) == {r \in DOMAIN rows : rows[r].key = k /\ rows[r].st # "sent"}
Enqueue(k, reply) ==
    IF k = NoKey THEN UNCHANGED <<rows, sends>>
    ELSE IF \E r \in DOMAIN rows : rows[r].key = k /\ rows[r].st = "unsent"
         THEN LET r == CHOOSE r \in DOMAIN rows : rows[r].key = k /\ rows[r].st = "unsent" IN
              /\ rows' = [rows EXCEPT ![r].reply = rows[r].reply \/ reply]
              /\ UNCHANGED sends
         ELSE LET r == Cardinality(DOMAIN rows) + 1 IN
              /\ rows' = Extend(rows, r, [key |-> k, st |-> "unsent", by |-> None, reply |-> reply])
              /\ sends' = Extend(sends, r, 0)

\* The step's one transaction: the handler passes (state, effects, sent messages, step record)
\* or fails (attempts + 1, retry_at set, or dead at MaxAttempts). Either way the lock goes.
Commit(p) ==
    LET m == cur[p]
        inst == msgs[m].inst
        n == attempts[m] + 1 IN
    /\ pc[p] = "locked"
    /\ attempts' = [attempts EXCEPT ![m] = n]
    /\ IF n > msgs[m].fails
       THEN /\ status' = [status EXCEPT ![m] = "done"]
            /\ handled' = [handled EXCEPT ![inst] = Append(@, m)]
            /\ Enqueue(msgs[m].key, TRUE)
       ELSE IF n >= MaxAttempts
       THEN /\ status' = [status EXCEPT ![m] = "dead"]
            /\ handled' = [handled EXCEPT ![inst] = Append(@, m)]
            /\ UNCHANGED <<rows, sends>>
       ELSE /\ status' = [status EXCEPT ![m] = "waits"]
            /\ UNCHANGED <<handled, rows, sends>>
    /\ lock' = [lock EXCEPT ![inst] = None]
    /\ pc' = [pc EXCEPT ![p] = "idle"]
    /\ cur' = [cur EXCEPT ![p] = 0]
    /\ UNCHANGED <<msgs, again, dpc, drow, crashes>>

\* The pass dies inside its transaction: ROLLBACK, nothing of the step stays, the lock goes.
CrashStep(p) ==
    /\ pc[p] = "locked"
    /\ crashes < MaxCrashes
    /\ crashes' = crashes + 1
    /\ lock' = [lock EXCEPT ![msgs[cur[p]].inst] = None]
    /\ pc' = [pc EXCEPT ![p] = "idle"]
    /\ cur' = [cur EXCEPT ![p] = 0]
    /\ UNCHANGED <<msgs, status, attempts, handled, rows, sends, again, dpc, drow>>

\* Time passes: a message waiting out its backoff is due again.
RetryDue(m) ==
    /\ status[m] = "waits"
    /\ status' = [status EXCEPT ![m] = "due"]
    /\ UNCHANGED <<msgs, attempts, handled, lock, pc, cur, rows, sends, again, dpc, drow, crashes>>

\* drainService(): takes a due row under a lease (FOR UPDATE SKIP LOCKED, not_before pushed).
Take(d, r) ==
    /\ dpc[d] = "idle"
    /\ rows[r].st = "unsent"
    /\ rows' = [rows EXCEPT ![r].st = "taken", ![r].by = d]
    /\ dpc' = [dpc EXCEPT ![d] = "took"]
    /\ drow' = [drow EXCEPT ![d] = r]
    /\ UNCHANGED <<msgs, status, attempts, handled, lock, pc, cur, sends, again, crashes>>

\* deliver(): the service receives the write.
Deliver(d) ==
    /\ dpc[d] = "took"
    /\ sends' = [sends EXCEPT ![drow[d]] = @ + 1]
    /\ dpc' = [dpc EXCEPT ![d] = "sent"]
    /\ UNCHANGED <<msgs, status, attempts, handled, lock, pc, cur, rows, again, drow, crashes>>

\* The service refuses (403, 429, network): the row waits its backoff and is sent again later.
Refuse(d) ==
    /\ dpc[d] = "took"
    /\ rows[drow[d]].by = d
    /\ crashes < MaxCrashes
    /\ crashes' = crashes + 1
    /\ rows' = [rows EXCEPT ![drow[d]].st = "unsent", ![drow[d]].by = None]
    /\ dpc' = [dpc EXCEPT ![d] = "idle"]
    /\ drow' = [drow EXCEPT ![d] = 0]
    /\ UNCHANGED <<msgs, status, attempts, handled, lock, pc, cur, sends, again>>

\* record(): the row is sent; its reply comes back to the actor as a message. If another drain
\* took the row after this one's lease ran out, the row is still marked sent once.
Record(d) ==
    LET r == drow[d] IN
    /\ dpc[d] = "sent"
    /\ rows' = [rows EXCEPT ![r].st = "sent", ![r].by = None]
    /\ IF rows[r].st # "sent" /\ rows[r].reply /\ Cardinality(sent) < MaxMsgs
       THEN NewMsg(CHOOSE i \in Instances : TRUE, NoKey, 0, TRUE)
       ELSE UNCHANGED <<msgs, status, attempts>>
    /\ dpc' = [dpc EXCEPT ![d] = "idle"]
    /\ drow' = [drow EXCEPT ![d] = 0]
    /\ UNCHANGED <<handled, lock, pc, cur, sends, again, crashes>>

\* The drain dies after the service has the write, before record(); or its lease (60 s) runs out
\* while it waits on the service. Either way the row is free to be taken again.
LetGo(d) ==
    LET r == drow[d] IN
    /\ dpc[d] = "sent"
    /\ crashes < MaxCrashes
    /\ crashes' = crashes + 1
    /\ rows[r].st = "taken"
    /\ rows' = [rows EXCEPT ![r].st = "unsent", ![r].by = None]
    /\ again' = again \cup {r}
    /\ dpc' = [dpc EXCEPT ![d] = "idle"]
    /\ drow' = [drow EXCEPT ![d] = 0]
    /\ UNCHANGED <<msgs, status, attempts, handled, lock, pc, cur, sends>>

\* Nothing left to do: every message sent ended, every row sent, every pass and drain idle.
Quiet ==
    /\ Cardinality(sent) = MaxMsgs
    /\ \A m \in sent : status[m] \in {"done", "dead"}
    /\ \A r \in DOMAIN rows : rows[r].st = "sent"
    /\ \A p \in Passes : pc[p] = "idle"
    /\ \A d \in Drains : dpc[d] = "idle"
    /\ UNCHANGED vars

Next ==
    \/ \E i \in Instances, k \in Keys \cup {NoKey}, f \in 0..MaxAttempts : Send(i, k, f)
    \/ \E p \in Passes, i \in Instances : Lock(p, i)
    \/ \E p \in Passes : Commit(p) \/ CrashStep(p)
    \/ \E m \in sent : RetryDue(m)
    \/ \E d \in Drains, r \in DOMAIN rows : Take(d, r)
    \/ \E d \in Drains : Deliver(d) \/ Refuse(d) \/ Record(d) \/ LetGo(d)
    \/ Quiet

Fairness ==
    /\ \A p \in Passes : WF_vars(Commit(p))
    /\ \A p \in Passes, i \in Instances : WF_vars(Lock(p, i))
    /\ \A d \in Drains : WF_vars(Deliver(d)) /\ WF_vars(Record(d))
    /\ \A d \in Drains, r \in RowIds : WF_vars(r \in DOMAIN rows /\ Take(d, r))
    /\ \A m \in Ids : WF_vars(m \in sent /\ RetryDue(m))

Spec == Init /\ [][Next]_vars /\ Fairness

---------------------------------------------------------------------------
\* Invariants: what the engine promises in every reachable state.

TypeOK ==
    /\ \A m \in sent : status[m] \in {"due", "waits", "done", "dead"}
    /\ \A p \in Passes : pc[p] \in {"idle", "locked"}
    /\ \A d \in Drains : dpc[d] \in {"idle", "took", "sent"}

\* An instance never runs two steps at once: two passes never hold the same instance.
OneStepAtATime ==
    \A p, q \in Passes : p # q /\ pc[p] = "locked" /\ pc[q] = "locked" =>
        msgs[cur[p]].inst # msgs[cur[q]].inst

\* Each message reaches its end (done or dead) once: no message handled twice to effect.
HandledOnce ==
    \A i \in Instances : \A x, y \in 1..Len(handled[i]) : x # y => handled[i][x] # handled[i][y]

\* An instance handles its messages in the order they were sent.
InOrder ==
    \A i \in Instances : \A x, y \in 1..Len(handled[i]) : x < y =>
        msgs[handled[i][x]].seq < msgs[handled[i][y]].seq

\* A handled message's effect is in the outbox: the step and its effects commit together.
EffectCommitted ==
    \A i \in Instances : \A x \in 1..Len(handled[i]) :
        LET m == handled[i][x] IN
        (status[m] = "done" /\ msgs[m].key # NoKey) =>
            \E r \in DOMAIN rows : rows[r].key = msgs[m].key

\* No message is lost: everything sent is waiting, being handled, or ended.
NothingLost ==
    \A m \in sent : status[m] \in {"due", "waits"} \/ \E x \in 1..Len(handled[msgs[m].inst]) : handled[msgs[m].inst][x] = m

\* The service receives a row once, unless a drain let it go after sending (at least once).
SentOnceUnlessLetGo ==
    \A r \in DOMAIN rows : sends[r] > 1 => r \in again

\* The strict promise the outbox does NOT keep: the cfg of the bad model checks it and TLC must
\* find the counterexample (a drain dies between deliver and record).
SentOnce == \A r \in DOMAIN rows : sends[r] <= 1

\* Liveness: every message ends, every row is sent.
AllHandled == <>[](\A m \in sent : status[m] \in {"done", "dead"})
AllSent == <>[](\A r \in DOMAIN rows : rows[r].st = "sent")
=============================================================================
