------------------------------ MODULE Pipeline ------------------------------
EXTENDS Naturals, FiniteSets

\* Bounded abstraction of delivery.take, compose, finish, stage, authorize and
\* observe. A member is an immutable reviewed head with its exact gate versions.
\* 1 and 2 are compatible, 3 fails verification, 4 conflicts during composition.
\* Four revisions imply at most three tested together, so failed groups halve to
\* singletons. No network assumptions, proof of cryptography or human fairness.
CONSTANT RequireFresh
All == 1..4
Good == {1, 2}
VARIABLES ready, split, conflicts, failed, green, measured,
          staged, proven, approved, atApproval, consent, live
vars == <<ready, split, conflicts, failed, green, measured,
          staged, proven, approved, atApproval, consent, live>>

Init ==
    /\ ready = All
    /\ split = {}
    /\ conflicts = {}
    /\ failed = {}
    /\ green = {}
    /\ measured = {}
    /\ staged = {}
    /\ proven = {}
    /\ approved = {}
    /\ atApproval = {}
    /\ consent = {}
    /\ live = {}

Finish ==
    \E batch \in SUBSET ready :
        LET tested == batch \ {4}
            red == 3 \in tested
            retry == red /\ Cardinality(tested) > 1
        IN  /\ batch # {}
            /\ batch \cap split = {} \/ Cardinality(batch) = 1
            /\ conflicts' = conflicts \cup (batch \cap {4})
            /\ ready' = (ready \ batch) \cup (IF retry THEN tested ELSE {})
            /\ split' = (split \ batch) \cup (IF retry THEN tested ELSE {})
            /\ failed' = IF red /\ ~retry THEN failed \cup tested ELSE failed
            /\ green' = IF red THEN green ELSE green \cup tested
            /\ measured' = measured \cup tested
            /\ UNCHANGED <<staged, proven, approved, atApproval, consent, live>>

\* Only the newest verified tip goes to next. Every release proven there stays on record.
Stage ==
    /\ approved = live
    /\ green # live
    /\ staged # green
    /\ staged' = green
    /\ proven' = proven \cup {green}
    /\ UNCHANGED <<ready, split, conflicts, failed, green, measured,
                   approved, atApproval, consent, live>>

\* I-467: the newest release proven on next can be signed, whatever was verified after it. One that
\* a newer proven release replaced cannot. Never a second one while a signed one is outstanding.
Authorize ==
    /\ approved = live
    /\ \E release \in proven :
        /\ release # live
        /\ live \subseteq release
        /\ ~RequireFresh \/ release = staged
        /\ approved' = release
        /\ consent' = live \cup (release \ live)
    /\ atApproval' = staged
    /\ UNCHANGED <<ready, split, conflicts, failed, green, measured,
                   staged, proven, live>>

Observe ==
    /\ approved # live
    /\ live' = approved
    /\ UNCHANGED <<ready, split, conflicts, failed, green, measured,
                   staged, proven, approved, atApproval, consent>>

Next == Finish \/ Stage \/ Authorize \/ Observe \/ (ready = {} /\ UNCHANGED vars)
Spec == Init /\ [][Next]_vars /\ WF_vars(Finish) /\ WF_vars(Stage) /\ WF_vars(Observe)

TypeOK ==
    /\ ready \cup conflicts \cup failed \cup green = All
    /\ ready \cap (conflicts \cup failed \cup green) = {}
    /\ split \subseteq ready
    /\ conflicts \subseteq {4}
    /\ failed \subseteq {3}
    /\ proven \subseteq SUBSET Good
OwnGatesMeasured == green \subseteq measured /\ 4 \notin measured
OnlyGreen == live \subseteq approved /\ approved \subseteq staged
             /\ staged \subseteq green /\ green \subseteq Good
\* The signature is for what was then the newest release proven on next, exactly as proven.
FreshConsent == approved = atApproval
OnlyProven == approved \in proven \cup {{}}
CumulativeConsent == approved = consent
NoRegression == [][live \subseteq live']_vars
PeersAdvance == <>(green = Good /\ conflicts = {4} /\ failed = {3})
StageCatchesUp == <>(staged = Good)
SignedProgress == \A revision \in Good : (revision \in approved) ~> (revision \in live)
=============================================================================
