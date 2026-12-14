-- Written by scripts/lean-access.ts from api/access's files (I-349). Do not edit by hand:
-- run `bun scripts/lean-access.ts`. gates/access-proved.test.ts holds it current.
import Ladder.AccessSpec
namespace Ladder.Access

/-- api/access's two files. -/
def spec : Spec where
  caps := [
    ⟨false, false, none⟩, -- 0 actor.flows
    ⟨false, false, none⟩, -- 1 actor.get
    ⟨false, false, none⟩, -- 2 actor.kinds
    ⟨false, false, none⟩, -- 3 actor.route
    ⟨false, false, none⟩, -- 4 actor.send
    ⟨false, false, none⟩, -- 5 agent.brake
    ⟨false, false, none⟩, -- 6 agent.list
    ⟨false, false, none⟩, -- 7 app.boot
    ⟨false, false, none⟩, -- 8 artifact.add
    ⟨false, false, none⟩, -- 9 artifact.author
    ⟨false, false, none⟩, -- 10 artifact.from_branch
    ⟨false, false, none⟩, -- 11 artifact.get
    ⟨false, false, none⟩, -- 12 artifact.ingest
    ⟨false, false, none⟩, -- 13 artifact.library
    ⟨false, false, none⟩, -- 14 artifact.list
    ⟨false, false, none⟩, -- 15 artifact.update
    ⟨false, false, none⟩, -- 16 billing.backfill
    ⟨false, false, none⟩, -- 17 billing.cancel
    ⟨false, false, none⟩, -- 18 billing.change_plan
    ⟨false, false, none⟩, -- 19 billing.checkout
    ⟨false, false, none⟩, -- 20 billing.invoice
    ⟨false, false, none⟩, -- 21 billing.membership
    ⟨false, false, none⟩, -- 22 billing.order.any
    ⟨false, false, none⟩, -- 23 billing.orders
    ⟨false, false, none⟩, -- 24 billing.reconcile
    ⟨false, false, none⟩, -- 25 billing.resume
    ⟨false, false, none⟩, -- 26 billing.sync
    ⟨false, false, none⟩, -- 27 blob.put
    ⟨false, false, none⟩, -- 28 blob.text
    ⟨false, false, none⟩, -- 29 blob.url
    ⟨false, false, none⟩, -- 30 board.live
    ⟨false, false, none⟩, -- 31 brain.belief_correct
    ⟨false, false, none⟩, -- 32 brain.believe
    ⟨false, false, none⟩, -- 33 brain.capture
    ⟨false, false, none⟩, -- 34 brain.checks
    ⟨false, false, none⟩, -- 35 brain.context
    ⟨false, false, none⟩, -- 36 brain.correct
    ⟨false, false, none⟩, -- 37 brain.cue
    ⟨false, false, some [0]⟩, -- 38 brain.dream_claim
    ⟨false, false, some [0]⟩, -- 39 brain.dream_done
    ⟨false, false, none⟩, -- 40 brain.dream_material
    ⟨false, false, none⟩, -- 41 brain.forget
    ⟨false, false, none⟩, -- 42 brain.get
    ⟨false, false, none⟩, -- 43 brain.graph
    ⟨false, false, none⟩, -- 44 brain.handoff
    ⟨false, false, none⟩, -- 45 brain.handoff_remove
    ⟨false, false, none⟩, -- 46 brain.health
    ⟨false, false, none⟩, -- 47 brain.introduce
    ⟨true, false, none⟩, -- 48 brain.job_set
    ⟨false, false, none⟩, -- 49 brain.jobs
    ⟨false, false, none⟩, -- 50 brain.journal
    ⟨false, false, none⟩, -- 51 brain.list
    ⟨false, false, none⟩, -- 52 brain.mail
    ⟨false, false, none⟩, -- 53 brain.maintain
    ⟨false, false, none⟩, -- 54 brain.page
    ⟨true, false, none⟩, -- 55 brain.person_rule
    ⟨false, false, none⟩, -- 56 brain.recall
    ⟨false, false, none⟩, -- 57 brain.reflect
    ⟨false, false, none⟩, -- 58 brain.shown
    ⟨false, false, none⟩, -- 59 brain.summary
    ⟨true, false, none⟩, -- 60 brain.unfenced
    ⟨false, false, none⟩, -- 61 brain.upkeep
    ⟨false, false, none⟩, -- 62 brain.wake
    ⟨false, false, none⟩, -- 63 dashboard.summary
    ⟨false, false, none⟩, -- 64 decision.list
    ⟨false, false, none⟩, -- 65 duplicates.list
    ⟨false, false, none⟩, -- 66 game.hello
    ⟨false, false, none⟩, -- 67 gate.audit
    ⟨false, false, none⟩, -- 68 gate.define
    ⟨false, false, none⟩, -- 69 gate.from_branch
    ⟨false, false, none⟩, -- 70 gate.get
    ⟨false, false, none⟩, -- 71 gate.library
    ⟨false, false, none⟩, -- 72 gate.list
    ⟨false, false, none⟩, -- 73 gate.preview
    ⟨false, false, none⟩, -- 74 gate.retire
    ⟨false, false, none⟩, -- 75 gate.skill
    ⟨false, false, none⟩, -- 76 gate.withdraw
    ⟨false, false, none⟩, -- 77 harness.metrics
    ⟨false, false, none⟩, -- 78 identity.create
    ⟨false, false, none⟩, -- 79 identity.get
    ⟨false, false, none⟩, -- 80 identity.link
    ⟨false, false, none⟩, -- 81 identity.list
    ⟨false, false, none⟩, -- 82 identity.merge
    ⟨false, false, none⟩, -- 83 identity.move
    ⟨false, false, none⟩, -- 84 identity.update
    ⟨false, false, none⟩, -- 85 intent.ask
    ⟨false, false, none⟩, -- 86 intent.changes
    ⟨false, false, none⟩, -- 87 intent.claim
    ⟨false, false, none⟩, -- 88 intent.create
    ⟨false, false, none⟩, -- 89 intent.decide
    ⟨false, false, none⟩, -- 90 intent.delegate
    ⟨false, false, none⟩, -- 91 intent.get
    ⟨false, false, none⟩, -- 92 intent.heartbeat
    ⟨false, false, none⟩, -- 93 intent.inbox
    ⟨false, false, none⟩, -- 94 intent.list
    ⟨false, false, none⟩, -- 95 intent.live
    ⟨false, false, none⟩, -- 96 intent.live_facts
    ⟨false, false, none⟩, -- 97 intent.live_page
    ⟨false, false, none⟩, -- 98 intent.message
    ⟨false, false, none⟩, -- 99 intent.move
    ⟨false, false, none⟩, -- 100 intent.needs
    ⟨false, false, none⟩, -- 101 intent.overlaps
    ⟨false, false, none⟩, -- 102 intent.review
    ⟨false, false, none⟩, -- 103 intent.submit
    ⟨false, false, none⟩, -- 104 intent.pr
    ⟨false, false, none⟩, -- 105 intent.pr_status
    ⟨false, false, none⟩, -- 106 intent.progress
    ⟨false, false, none⟩, -- 107 intent.queue
    ⟨false, false, none⟩, -- 108 intent.ready
    ⟨false, false, none⟩, -- 109 intent.release
    ⟨false, false, none⟩, -- 110 intent.require
    ⟨false, false, none⟩, -- 111 intent.update
    ⟨false, false, none⟩, -- 112 intent.waits
    ⟨false, false, none⟩, -- 113 job.actors
    ⟨false, false, none⟩, -- 114 job.advance
    ⟨false, false, none⟩, -- 115 job.pr_facts
    ⟨false, false, none⟩, -- 116 job.watch
    ⟨false, false, none⟩, -- 117 maia.chat
    ⟨false, false, none⟩, -- 118 maia.history
    ⟨false, false, none⟩, -- 119 mail.code
    ⟨false, false, none⟩, -- 120 mail.flows
    ⟨true, false, none⟩, -- 121 mail.get
    ⟨true, false, none⟩, -- 122 mail.list
    ⟨false, false, none⟩, -- 123 mcp.use
    ⟨false, false, none⟩, -- 124 members.list
    ⟨true, true, none⟩, -- 125 members.role_challenge
    ⟨true, true, none⟩, -- 126 members.set_role
    ⟨false, false, none⟩, -- 127 onboarding.invite
    ⟨false, false, none⟩, -- 128 onboarding.invite.self
    ⟨false, false, none⟩, -- 129 onboarding.invite.without_citizenship
    ⟨false, false, none⟩, -- 130 onboarding.status
    ⟨true, false, none⟩, -- 131 outside.unfenced
    ⟨false, false, none⟩, -- 132 pipeline.health
    ⟨false, false, none⟩, -- 133 pipeline.pr
    ⟨false, false, none⟩, -- 134 pipeline.steps
    ⟨true, false, none⟩, -- 135 policy.challenge
    ⟨false, false, none⟩, -- 136 policy.pending
    ⟨false, false, none⟩, -- 137 policy.request
    ⟨true, false, none⟩, -- 138 policy.sign
    ⟨false, false, none⟩, -- 139 ref.add
    ⟨false, false, none⟩, -- 140 ref.remove
    ⟨true, false, none⟩, -- 141 release.challenge
    ⟨false, false, none⟩, -- 142 release.pending
    ⟨true, false, none⟩, -- 143 release.sign
    ⟨false, false, none⟩, -- 144 release.status
    ⟨false, false, none⟩, -- 145 rules.get
    ⟨false, false, none⟩, -- 146 storage.test_upload
    ⟨true, false, none⟩, -- 147 stories.approve
    ⟨false, false, none⟩, -- 148 stories.cancel
    ⟨false, false, none⟩, -- 149 stories.create_story
    ⟨false, false, none⟩, -- 150 stories.destinations
    ⟨false, false, none⟩, -- 151 stories.draft
    ⟨false, false, none⟩, -- 152 stories.drop
    ⟨false, false, none⟩, -- 153 stories.edit
    ⟨false, false, none⟩, -- 154 stories.publish
    ⟨false, false, none⟩, -- 155 stories.reconcile
    ⟨false, false, none⟩, -- 156 stories.reschedule
    ⟨false, false, none⟩, -- 157 stories.stories
    ⟨false, false, none⟩, -- 158 stories.story
    ⟨false, false, none⟩, -- 159 stories.submit
    ⟨false, false, none⟩, -- 160 stories.update_story
    ⟨false, false, none⟩, -- 161 todo.add
    ⟨false, false, none⟩, -- 162 todo.remove
    ⟨false, false, none⟩, -- 163 todo.update
    ⟨false, false, none⟩, -- 164 trace.append
    ⟨false, false, none⟩, -- 165 trace.of
    ⟨false, false, none⟩, -- 166 village.join
    ⟨false, false, none⟩, -- 167 voice.use
    ⟨false, false, none⟩, -- 168 webhook.github
    ⟨false, false, none⟩, -- 169 webhook.polar
    ⟨false, false, none⟩, -- 170 webhook.postmark
    ⟨false, false, none⟩, -- 171 webhook.postmark_inbound
    ⟨false, false, none⟩ -- 172 webhook.zernio
  ]
  groups := [
    ⟨false, [], [7, 17, 18, 19, 20, 21, 23, 25, 66, 127, 130, 166]⟩, -- 0 traveler
    ⟨false, [0], [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 22, 24, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 117, 118, 120, 121, 122, 123, 124, 125, 126, 128, 129, 131, 132, 134, 135, 136, 137, 138, 139, 140, 141, 142, 143, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 167]⟩, -- 1 admin
    ⟨true, [], [5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 56, 57, 58, 59, 61, 62, 63, 70, 71, 72, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 145, 161, 162, 163, 164, 165]⟩, -- 2 avenmaia
    ⟨false, [], [16, 26]⟩, -- 3 billing-runner
    ⟨false, [], [168]⟩, -- 4 webhook-github
    ⟨false, [], [169]⟩, -- 5 webhook-polar
    ⟨false, [], [170, 171]⟩, -- 6 webhook-postmark
    ⟨false, [], [172]⟩, -- 7 webhook-zernio
    ⟨false, [], [113, 114, 115, 116]⟩, -- 8 system-schedule
    ⟨false, [], [119]⟩, -- 9 system-accounts
    ⟨false, [], [144]⟩, -- 10 system-release
    ⟨false, [], [133]⟩ -- 11 system-prs
  ]
  roles := [
    [1], -- 0 admin
    [0] -- 1 traveler
  ]
  clients := [
    none, -- 0 Claude
    some [2] -- 1 avenMAIA
  ]

/-- Each group's closure as a bit mask, by group index: Ladder.Access.masks_checked proves them. -/
def closureMasks : List Nat := [
    93536104790709057416180052379501085967717523914880, -- 0 traveler
    374144396845076092405146496306056885127320558305279, -- 1 admin
    90613146116006388374468459475551293811518009835360, -- 2 avenmaia
    67174400, -- 3 billing-runner
    374144419156711147060143317175368453031918731001856, -- 4 webhook-github
    748288838313422294120286634350736906063837462003712, -- 5 webhook-polar
    4489733029880533764721719806104421436383024772022272, -- 6 webhook-postmark
    5986310706507378352962293074805895248510699696029696, -- 7 webhook-zernio
    155768905756044828855914889876602880, -- 8 system-schedule
    664613997892457936451903530140172288, -- 9 system-accounts
    22300745198530623141535718272648361505980416, -- 10 system-release
    10889035741470030830827987437816582766592 -- 11 system-prs
]

/-- How many capabilities are declared: indexes below this one. -/
def declared : Nat := 173

/-- What the TypeScript authorize allowed each principal kind: bit i for capability i. -/
def allowedByTypescript : List (Principal × Nat) := [
    (⟨some 0, false, none⟩, 374144396845076092405146496306056885126495924584447), -- 157 allowed: admin, person
    (⟨some 0, true, some 0⟩, 374144204106285628194663221523934861362426246266879), -- 146 allowed: admin, agent Claude
    (⟨some 0, true, some 1⟩, 90613146116006388374468459475551293529218399403872), -- 82 allowed: admin, agent avenMAIA
    (⟨some 0, true, none⟩, 374144204106285628194663221523934861361601612546047), -- 144 allowed: admin, agent Some Other Agent
    (⟨some 0, true, none⟩, 374144204106285628194663221523934861361601612546047), -- 144 allowed: admin, agent with no client
    (⟨some 1, false, none⟩, 93536104790709057416180052379501085967717523914880), -- 12 allowed: traveler, person
    (⟨some 1, true, some 0⟩, 93536104790709057416180052379501085967717523914880), -- 12 allowed: traveler, agent Claude
    (⟨some 1, true, some 1⟩, 0), -- 0 allowed: traveler, agent avenMAIA
    (⟨some 1, true, none⟩, 93536104790709057416180052379501085967717523914880), -- 12 allowed: traveler, agent Some Other Agent
    (⟨some 1, true, none⟩, 93536104790709057416180052379501085967717523914880), -- 12 allowed: traveler, agent with no client
    (⟨none, false, none⟩, 0), -- 0 allowed: no role, person
    (⟨none, true, some 0⟩, 0), -- 0 allowed: no role, agent Claude
    (⟨none, true, some 1⟩, 0), -- 0 allowed: no role, agent avenMAIA
    (⟨none, true, none⟩, 0), -- 0 allowed: no role, agent Some Other Agent
    (⟨none, true, none⟩, 0), -- 0 allowed: no role, agent with no client
    (⟨none, false, none⟩, 0), -- 0 allowed: system, person
    (⟨none, true, some 0⟩, 0), -- 0 allowed: system, agent Claude
    (⟨none, true, some 1⟩, 0), -- 0 allowed: system, agent avenMAIA
    (⟨none, true, none⟩, 0), -- 0 allowed: system, agent Some Other Agent
    (⟨none, true, none⟩, 0), -- 0 allowed: system, agent with no client
    (⟨none, false, none⟩, 0), -- 0 allowed: no-such-role, person
    (⟨none, true, some 0⟩, 0), -- 0 allowed: no-such-role, agent Claude
    (⟨none, true, some 1⟩, 0), -- 0 allowed: no-such-role, agent avenMAIA
    (⟨none, true, none⟩, 0), -- 0 allowed: no-such-role, agent Some Other Agent
    (⟨none, true, none⟩, 0) -- 0 allowed: no-such-role, agent with no client
]

end Ladder.Access
