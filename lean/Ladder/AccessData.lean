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
    ⟨false, false, none⟩, -- 5 app.boot
    ⟨false, false, none⟩, -- 6 artifact.add
    ⟨false, false, none⟩, -- 7 artifact.author
    ⟨false, false, none⟩, -- 8 artifact.from_branch
    ⟨false, false, none⟩, -- 9 artifact.get
    ⟨false, false, none⟩, -- 10 artifact.ingest
    ⟨false, false, none⟩, -- 11 artifact.library
    ⟨false, false, none⟩, -- 12 artifact.list
    ⟨false, false, none⟩, -- 13 artifact.update
    ⟨false, false, none⟩, -- 14 billing.backfill
    ⟨false, false, none⟩, -- 15 billing.cancel
    ⟨false, false, none⟩, -- 16 billing.change_plan
    ⟨false, false, none⟩, -- 17 billing.checkout
    ⟨false, false, none⟩, -- 18 billing.invoice
    ⟨false, false, none⟩, -- 19 billing.membership
    ⟨false, false, none⟩, -- 20 billing.order.any
    ⟨false, false, none⟩, -- 21 billing.orders
    ⟨false, false, none⟩, -- 22 billing.reconcile
    ⟨false, false, none⟩, -- 23 billing.resume
    ⟨false, false, none⟩, -- 24 billing.sync
    ⟨false, false, none⟩, -- 25 blob.put
    ⟨false, false, none⟩, -- 26 blob.text
    ⟨false, false, none⟩, -- 27 blob.url
    ⟨false, false, none⟩, -- 28 board.live
    ⟨false, false, none⟩, -- 29 brain.belief_correct
    ⟨false, false, none⟩, -- 30 brain.believe
    ⟨false, false, none⟩, -- 31 brain.capture
    ⟨false, false, none⟩, -- 32 brain.checks
    ⟨false, false, none⟩, -- 33 brain.context
    ⟨false, false, none⟩, -- 34 brain.correct
    ⟨false, false, none⟩, -- 35 brain.cue
    ⟨false, false, some [0]⟩, -- 36 brain.dream_claim
    ⟨false, false, some [0]⟩, -- 37 brain.dream_done
    ⟨false, false, none⟩, -- 38 brain.dream_material
    ⟨false, false, none⟩, -- 39 brain.forget
    ⟨false, false, none⟩, -- 40 brain.get
    ⟨false, false, none⟩, -- 41 brain.graph
    ⟨false, false, none⟩, -- 42 brain.handoff
    ⟨false, false, none⟩, -- 43 brain.handoff_remove
    ⟨false, false, none⟩, -- 44 brain.health
    ⟨false, false, none⟩, -- 45 brain.introduce
    ⟨true, false, none⟩, -- 46 brain.job_set
    ⟨false, false, none⟩, -- 47 brain.jobs
    ⟨false, false, none⟩, -- 48 brain.journal
    ⟨false, false, none⟩, -- 49 brain.list
    ⟨false, false, none⟩, -- 50 brain.mail
    ⟨false, false, none⟩, -- 51 brain.maintain
    ⟨false, false, none⟩, -- 52 brain.page
    ⟨true, false, none⟩, -- 53 brain.person_rule
    ⟨false, false, none⟩, -- 54 brain.recall
    ⟨false, false, none⟩, -- 55 brain.reflect
    ⟨false, false, none⟩, -- 56 brain.shown
    ⟨false, false, none⟩, -- 57 brain.summary
    ⟨true, false, none⟩, -- 58 brain.unfenced
    ⟨false, false, none⟩, -- 59 brain.upkeep
    ⟨false, false, none⟩, -- 60 brain.wake
    ⟨false, false, none⟩, -- 61 ci.carry
    ⟨false, false, none⟩, -- 62 ci.passed
    ⟨false, false, none⟩, -- 63 dashboard.summary
    ⟨false, false, none⟩, -- 64 decision.list
    ⟨false, false, none⟩, -- 65 duplicates.list
    ⟨false, false, none⟩, -- 66 game.hello
    ⟨false, false, none⟩, -- 67 gate.apply
    ⟨false, false, none⟩, -- 68 gate.audit
    ⟨false, false, none⟩, -- 69 gate.define
    ⟨false, false, none⟩, -- 70 gate.divergence
    ⟨false, false, none⟩, -- 71 gate.finish
    ⟨false, false, none⟩, -- 72 gate.from_branch
    ⟨false, false, none⟩, -- 73 gate.get
    ⟨false, false, none⟩, -- 74 gate.library
    ⟨false, false, none⟩, -- 75 gate.list
    ⟨false, false, none⟩, -- 76 gate.plan
    ⟨false, false, none⟩, -- 77 gate.preview
    ⟨false, false, none⟩, -- 78 gate.report
    ⟨false, false, none⟩, -- 79 gate.reports
    ⟨false, false, none⟩, -- 80 gate.retire
    ⟨false, false, none⟩, -- 81 gate.revert
    ⟨false, false, none⟩, -- 82 gate.reuse
    ⟨false, false, none⟩, -- 83 gate.skill
    ⟨false, false, none⟩, -- 84 gate.source
    ⟨false, false, none⟩, -- 85 gate.sources
    ⟨false, false, none⟩, -- 86 gate.withdraw
    ⟨false, false, none⟩, -- 87 harness.metrics
    ⟨false, false, none⟩, -- 88 identity.create
    ⟨false, false, none⟩, -- 89 identity.get
    ⟨false, false, none⟩, -- 90 identity.link
    ⟨false, false, none⟩, -- 91 identity.list
    ⟨false, false, none⟩, -- 92 identity.merge
    ⟨false, false, none⟩, -- 93 identity.move
    ⟨false, false, none⟩, -- 94 identity.update
    ⟨false, false, none⟩, -- 95 intent.ask
    ⟨false, false, none⟩, -- 96 intent.changes
    ⟨false, false, none⟩, -- 97 intent.claim
    ⟨false, false, none⟩, -- 98 intent.create
    ⟨false, false, none⟩, -- 99 intent.decide
    ⟨false, false, none⟩, -- 100 intent.delegate
    ⟨false, false, none⟩, -- 101 intent.get
    ⟨false, false, none⟩, -- 102 intent.heartbeat
    ⟨false, false, none⟩, -- 103 intent.inbox
    ⟨false, false, none⟩, -- 104 intent.list
    ⟨false, false, none⟩, -- 105 intent.live
    ⟨false, false, none⟩, -- 106 intent.live_claims
    ⟨false, false, none⟩, -- 107 intent.live_gates
    ⟨false, false, none⟩, -- 108 intent.live_prs
    ⟨false, false, none⟩, -- 109 intent.message
    ⟨false, false, none⟩, -- 110 intent.move
    ⟨false, false, none⟩, -- 111 intent.needs
    ⟨false, false, none⟩, -- 112 intent.overlaps
    ⟨false, false, none⟩, -- 113 intent.submit
    ⟨false, false, none⟩, -- 114 intent.pr
    ⟨false, false, none⟩, -- 115 intent.pr_status
    ⟨false, false, none⟩, -- 116 intent.progress
    ⟨false, false, none⟩, -- 117 intent.queue
    ⟨false, false, none⟩, -- 118 intent.release
    ⟨false, false, none⟩, -- 119 intent.require
    ⟨false, false, none⟩, -- 120 intent.update
    ⟨false, false, none⟩, -- 121 intent.waits
    ⟨false, false, none⟩, -- 122 job.actors
    ⟨false, false, none⟩, -- 123 job.pr_facts
    ⟨false, false, none⟩, -- 124 job.watch
    ⟨false, false, none⟩, -- 125 maia.chat
    ⟨false, false, none⟩, -- 126 maia.history
    ⟨false, false, none⟩, -- 127 mail.code
    ⟨false, false, none⟩, -- 128 mail.flows
    ⟨true, false, none⟩, -- 129 mail.get
    ⟨true, false, none⟩, -- 130 mail.list
    ⟨false, false, none⟩, -- 131 mcp.use
    ⟨false, false, none⟩, -- 132 members.list
    ⟨true, true, none⟩, -- 133 members.role_challenge
    ⟨true, true, none⟩, -- 134 members.set_role
    ⟨false, false, none⟩, -- 135 onboarding.invite
    ⟨false, false, none⟩, -- 136 onboarding.invite.self
    ⟨false, false, none⟩, -- 137 onboarding.invite.without_citizenship
    ⟨false, false, none⟩, -- 138 onboarding.status
    ⟨true, false, none⟩, -- 139 outside.unfenced
    ⟨false, false, none⟩, -- 140 pipeline.health
    ⟨false, false, none⟩, -- 141 pipeline.pr
    ⟨false, false, none⟩, -- 142 ref.add
    ⟨false, false, none⟩, -- 143 ref.remove
    ⟨true, false, none⟩, -- 144 release.challenge
    ⟨false, false, none⟩, -- 145 release.pending
    ⟨false, false, none⟩, -- 146 release.recheck
    ⟨true, false, none⟩, -- 147 release.sign
    ⟨false, false, none⟩, -- 148 release.status
    ⟨false, false, none⟩, -- 149 rules.get
    ⟨false, false, none⟩, -- 150 runtime.report
    ⟨false, false, none⟩, -- 151 stage.report
    ⟨false, false, none⟩, -- 152 state.advance
    ⟨false, false, none⟩, -- 153 state.candidates
    ⟨false, false, none⟩, -- 154 state.last_green
    ⟨false, false, none⟩, -- 155 state.merged
    ⟨false, false, none⟩, -- 156 state.propose
    ⟨false, false, none⟩, -- 157 state.queue
    ⟨false, false, none⟩, -- 158 state.red
    ⟨false, false, none⟩, -- 159 state.red_train
    ⟨false, false, none⟩, -- 160 state.sync
    ⟨false, false, none⟩, -- 161 storage.test_upload
    ⟨true, false, none⟩, -- 162 stories.approve
    ⟨false, false, none⟩, -- 163 stories.cancel
    ⟨false, false, none⟩, -- 164 stories.create_story
    ⟨false, false, none⟩, -- 165 stories.destinations
    ⟨false, false, none⟩, -- 166 stories.draft
    ⟨false, false, none⟩, -- 167 stories.drop
    ⟨false, false, none⟩, -- 168 stories.edit
    ⟨false, false, none⟩, -- 169 stories.publish
    ⟨false, false, none⟩, -- 170 stories.reconcile
    ⟨false, false, none⟩, -- 171 stories.reschedule
    ⟨false, false, none⟩, -- 172 stories.stories
    ⟨false, false, none⟩, -- 173 stories.story
    ⟨false, false, none⟩, -- 174 stories.submit
    ⟨false, false, none⟩, -- 175 stories.update_story
    ⟨false, false, none⟩, -- 176 todo.add
    ⟨false, false, none⟩, -- 177 todo.remove
    ⟨false, false, none⟩, -- 178 todo.update
    ⟨false, false, none⟩, -- 179 trace.append
    ⟨false, false, none⟩, -- 180 trace.of
    ⟨false, false, none⟩, -- 181 village.join
    ⟨false, false, none⟩, -- 182 voice.use
    ⟨false, false, none⟩, -- 183 webhook.github
    ⟨false, false, none⟩, -- 184 webhook.polar
    ⟨false, false, none⟩, -- 185 webhook.postmark
    ⟨false, false, none⟩, -- 186 webhook.postmark_inbound
    ⟨false, false, none⟩ -- 187 webhook.zernio
  ]
  groups := [
    ⟨false, [], [5, 15, 16, 17, 18, 19, 21, 23, 66, 135, 138, 181]⟩, -- 0 traveler
    ⟨false, [0], [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 20, 22, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 63, 64, 65, 68, 69, 72, 73, 74, 75, 77, 80, 83, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 125, 126, 128, 129, 130, 131, 132, 133, 134, 136, 137, 139, 140, 142, 143, 144, 145, 146, 147, 149, 161, 162, 163, 164, 165, 166, 167, 168, 169, 170, 171, 172, 173, 174, 175, 176, 177, 178, 179, 180, 182]⟩, -- 1 admin
    ⟨true, [], [6, 7, 8, 9, 10, 11, 12, 13, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 54, 55, 56, 57, 59, 60, 63, 73, 74, 75, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 115, 116, 117, 118, 119, 120, 121, 149, 176, 177, 178, 179, 180]⟩, -- 2 avenmaia
    ⟨false, [], [61, 67, 70, 71, 76, 78, 79, 81, 82, 84, 85, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160]⟩, -- 3 ci-gates
    ⟨false, [], [62]⟩, -- 4 ci-workflow
    ⟨false, [], [14, 24]⟩, -- 5 billing-runner
    ⟨false, [], [183]⟩, -- 6 webhook-github
    ⟨false, [], [184]⟩, -- 7 webhook-polar
    ⟨false, [], [185, 186]⟩, -- 8 webhook-postmark
    ⟨false, [], [187]⟩, -- 9 webhook-zernio
    ⟨false, [], [122, 123, 124]⟩, -- 10 system-schedule
    ⟨false, [], [127]⟩, -- 11 system-accounts
    ⟨false, [], [148]⟩, -- 12 system-release
    ⟨false, [], [141]⟩ -- 13 system-prs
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
    3064991081732169722003386975410528248572215936196509728, -- 0 traveler
    12259961404991484174081026050220686432939041937762009087, -- 1 admin
    2969210111141283514739189288463111634142675434976853952, -- 2 avenmaia
    2921576026969099876526377647401258828788244938752, -- 3 ci-gates
    4611686018427387904, -- 4 ci-workflow
    16793600, -- 5 billing-runner
    12259964326927110866866776217202473468949912977468817408, -- 6 webhook-github
    24519928653854221733733552434404946937899825954937634816, -- 7 webhook-polar
    147119571923125330402401314606429681627398955729625808896, -- 8 webhook-postmark
    196159429230833773869868419475239575503198607639501078528, -- 9 webhook-zernio
    37218383881977644441306597687849648128, -- 10 system-schedule
    170141183460469231731687303715884105728, -- 11 system-accounts
    356811923176489970264571492362373784095686656, -- 12 system-release
    2787593149816327892691964784081045188247552 -- 13 system-prs
]

/-- How many capabilities are declared: indexes below this one. -/
def declared : Nat := 188

/-- What the TypeScript authorize allowed each principal kind: bit i for capability i. -/
def allowedByTypescript : List (Principal × Nat) := [
    (⟨some 0, false, none⟩, 12259961404991484174081026050220686432939041731603578879), -- 150 allowed: admin, person
    (⟨some 0, true, some 0⟩, 12259955558783496536593697609511087847649841814672752639), -- 141 allowed: admin, agent Claude
    (⟨some 0, true, some 1⟩, 2969210111141283514739189288463111634142604860074246080), -- 79 allowed: admin, agent avenMAIA
    (⟨some 0, true, none⟩, 12259955558783496536593697609511087847649841608514322431), -- 139 allowed: admin, agent Some Other Agent
    (⟨some 0, true, none⟩, 12259955558783496536593697609511087847649841608514322431), -- 139 allowed: admin, agent with no client
    (⟨some 1, false, none⟩, 3064991081732169722003386975410528248572215936196509728), -- 12 allowed: traveler, person
    (⟨some 1, true, some 0⟩, 3064991081732169722003386975410528248572215936196509728), -- 12 allowed: traveler, agent Claude
    (⟨some 1, true, some 1⟩, 0), -- 0 allowed: traveler, agent avenMAIA
    (⟨some 1, true, none⟩, 3064991081732169722003386975410528248572215936196509728), -- 12 allowed: traveler, agent Some Other Agent
    (⟨some 1, true, none⟩, 3064991081732169722003386975410528248572215936196509728), -- 12 allowed: traveler, agent with no client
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
