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
    ⟨false, false, none⟩, -- 5 agent.list
    ⟨false, false, none⟩, -- 6 app.boot
    ⟨false, false, none⟩, -- 7 artifact.add
    ⟨false, false, none⟩, -- 8 artifact.author
    ⟨false, false, none⟩, -- 9 artifact.from_branch
    ⟨false, false, none⟩, -- 10 artifact.get
    ⟨false, false, none⟩, -- 11 artifact.ingest
    ⟨false, false, none⟩, -- 12 artifact.library
    ⟨false, false, none⟩, -- 13 artifact.list
    ⟨false, false, none⟩, -- 14 artifact.update
    ⟨false, false, none⟩, -- 15 billing.backfill
    ⟨false, false, none⟩, -- 16 billing.cancel
    ⟨false, false, none⟩, -- 17 billing.change_plan
    ⟨false, false, none⟩, -- 18 billing.checkout
    ⟨false, false, none⟩, -- 19 billing.invoice
    ⟨false, false, none⟩, -- 20 billing.membership
    ⟨false, false, none⟩, -- 21 billing.order.any
    ⟨false, false, none⟩, -- 22 billing.orders
    ⟨false, false, none⟩, -- 23 billing.reconcile
    ⟨false, false, none⟩, -- 24 billing.resume
    ⟨false, false, none⟩, -- 25 billing.sync
    ⟨false, false, none⟩, -- 26 blob.put
    ⟨false, false, none⟩, -- 27 blob.text
    ⟨false, false, none⟩, -- 28 blob.url
    ⟨false, false, none⟩, -- 29 board.live
    ⟨false, false, none⟩, -- 30 brain.belief_correct
    ⟨false, false, none⟩, -- 31 brain.believe
    ⟨false, false, none⟩, -- 32 brain.capture
    ⟨false, false, none⟩, -- 33 brain.checks
    ⟨false, false, none⟩, -- 34 brain.context
    ⟨false, false, none⟩, -- 35 brain.correct
    ⟨false, false, none⟩, -- 36 brain.cue
    ⟨false, false, some [0]⟩, -- 37 brain.dream_claim
    ⟨false, false, some [0]⟩, -- 38 brain.dream_done
    ⟨false, false, none⟩, -- 39 brain.dream_material
    ⟨false, false, none⟩, -- 40 brain.forget
    ⟨false, false, none⟩, -- 41 brain.get
    ⟨false, false, none⟩, -- 42 brain.graph
    ⟨false, false, none⟩, -- 43 brain.handoff
    ⟨false, false, none⟩, -- 44 brain.handoff_remove
    ⟨false, false, none⟩, -- 45 brain.health
    ⟨false, false, none⟩, -- 46 brain.introduce
    ⟨true, false, none⟩, -- 47 brain.job_set
    ⟨false, false, none⟩, -- 48 brain.jobs
    ⟨false, false, none⟩, -- 49 brain.journal
    ⟨false, false, none⟩, -- 50 brain.list
    ⟨false, false, none⟩, -- 51 brain.mail
    ⟨false, false, none⟩, -- 52 brain.maintain
    ⟨false, false, none⟩, -- 53 brain.page
    ⟨true, false, none⟩, -- 54 brain.person_rule
    ⟨false, false, none⟩, -- 55 brain.recall
    ⟨false, false, none⟩, -- 56 brain.reflect
    ⟨false, false, none⟩, -- 57 brain.shown
    ⟨false, false, none⟩, -- 58 brain.summary
    ⟨true, false, none⟩, -- 59 brain.unfenced
    ⟨false, false, none⟩, -- 60 brain.upkeep
    ⟨false, false, none⟩, -- 61 brain.wake
    ⟨false, false, none⟩, -- 62 dashboard.summary
    ⟨false, false, none⟩, -- 63 decision.list
    ⟨false, false, none⟩, -- 64 duplicates.list
    ⟨false, false, none⟩, -- 65 game.hello
    ⟨false, false, none⟩, -- 66 gate.audit
    ⟨false, false, none⟩, -- 67 gate.define
    ⟨false, false, none⟩, -- 68 gate.from_branch
    ⟨false, false, none⟩, -- 69 gate.get
    ⟨false, false, none⟩, -- 70 gate.library
    ⟨false, false, none⟩, -- 71 gate.list
    ⟨false, false, none⟩, -- 72 gate.preview
    ⟨false, false, none⟩, -- 73 gate.retire
    ⟨false, false, none⟩, -- 74 gate.skill
    ⟨false, false, none⟩, -- 75 gate.withdraw
    ⟨false, false, none⟩, -- 76 harness.metrics
    ⟨false, false, none⟩, -- 77 identity.create
    ⟨false, false, none⟩, -- 78 identity.get
    ⟨false, false, none⟩, -- 79 identity.link
    ⟨false, false, none⟩, -- 80 identity.list
    ⟨false, false, none⟩, -- 81 identity.merge
    ⟨false, false, none⟩, -- 82 identity.move
    ⟨false, false, none⟩, -- 83 identity.update
    ⟨false, false, none⟩, -- 84 intent.ask
    ⟨false, false, none⟩, -- 85 intent.changes
    ⟨false, false, none⟩, -- 86 intent.claim
    ⟨false, false, none⟩, -- 87 intent.create
    ⟨false, false, none⟩, -- 88 intent.decide
    ⟨false, false, none⟩, -- 89 intent.delegate
    ⟨false, false, none⟩, -- 90 intent.get
    ⟨false, false, none⟩, -- 91 intent.heartbeat
    ⟨false, false, none⟩, -- 92 intent.inbox
    ⟨false, false, none⟩, -- 93 intent.list
    ⟨false, false, none⟩, -- 94 intent.live
    ⟨false, false, none⟩, -- 95 intent.live_claims
    ⟨false, false, none⟩, -- 96 intent.live_prs
    ⟨false, false, none⟩, -- 97 intent.live_page
    ⟨false, false, none⟩, -- 98 intent.live_tasks
    ⟨false, false, none⟩, -- 99 intent.message
    ⟨false, false, none⟩, -- 100 intent.move
    ⟨false, false, none⟩, -- 101 intent.needs
    ⟨false, false, none⟩, -- 102 intent.overlaps
    ⟨false, false, none⟩, -- 103 intent.submit
    ⟨false, false, none⟩, -- 104 intent.pr
    ⟨false, false, none⟩, -- 105 intent.pr_status
    ⟨false, false, none⟩, -- 106 intent.progress
    ⟨false, false, none⟩, -- 107 intent.queue
    ⟨false, false, none⟩, -- 108 intent.release
    ⟨false, false, none⟩, -- 109 intent.require
    ⟨false, false, none⟩, -- 110 intent.update
    ⟨false, false, none⟩, -- 111 intent.waits
    ⟨false, false, none⟩, -- 112 job.actors
    ⟨false, false, none⟩, -- 113 job.advance
    ⟨false, false, none⟩, -- 114 job.pr_facts
    ⟨false, false, none⟩, -- 115 job.watch
    ⟨false, false, none⟩, -- 116 maia.chat
    ⟨false, false, none⟩, -- 117 maia.history
    ⟨false, false, none⟩, -- 118 mail.code
    ⟨false, false, none⟩, -- 119 mail.flows
    ⟨true, false, none⟩, -- 120 mail.get
    ⟨true, false, none⟩, -- 121 mail.list
    ⟨false, false, none⟩, -- 122 mcp.use
    ⟨false, false, none⟩, -- 123 members.list
    ⟨true, true, none⟩, -- 124 members.role_challenge
    ⟨true, true, none⟩, -- 125 members.set_role
    ⟨false, false, none⟩, -- 126 onboarding.invite
    ⟨false, false, none⟩, -- 127 onboarding.invite.self
    ⟨false, false, none⟩, -- 128 onboarding.invite.without_citizenship
    ⟨false, false, none⟩, -- 129 onboarding.status
    ⟨true, false, none⟩, -- 130 outside.unfenced
    ⟨false, false, none⟩, -- 131 pipeline.health
    ⟨false, false, none⟩, -- 132 pipeline.pr
    ⟨false, false, none⟩, -- 133 pipeline.steps
    ⟨true, false, none⟩, -- 134 policy.challenge
    ⟨false, false, none⟩, -- 135 policy.pending
    ⟨false, false, none⟩, -- 136 policy.request
    ⟨true, false, none⟩, -- 137 policy.sign
    ⟨false, false, none⟩, -- 138 ref.add
    ⟨false, false, none⟩, -- 139 ref.remove
    ⟨true, false, none⟩, -- 140 release.challenge
    ⟨false, false, none⟩, -- 141 release.pending
    ⟨true, false, none⟩, -- 142 release.sign
    ⟨false, false, none⟩, -- 143 release.status
    ⟨false, false, none⟩, -- 144 rules.get
    ⟨false, false, none⟩, -- 145 storage.test_upload
    ⟨true, false, none⟩, -- 146 stories.approve
    ⟨false, false, none⟩, -- 147 stories.cancel
    ⟨false, false, none⟩, -- 148 stories.create_story
    ⟨false, false, none⟩, -- 149 stories.destinations
    ⟨false, false, none⟩, -- 150 stories.draft
    ⟨false, false, none⟩, -- 151 stories.drop
    ⟨false, false, none⟩, -- 152 stories.edit
    ⟨false, false, none⟩, -- 153 stories.publish
    ⟨false, false, none⟩, -- 154 stories.reconcile
    ⟨false, false, none⟩, -- 155 stories.reschedule
    ⟨false, false, none⟩, -- 156 stories.stories
    ⟨false, false, none⟩, -- 157 stories.story
    ⟨false, false, none⟩, -- 158 stories.submit
    ⟨false, false, none⟩, -- 159 stories.update_story
    ⟨false, false, none⟩, -- 160 todo.add
    ⟨false, false, none⟩, -- 161 todo.remove
    ⟨false, false, none⟩, -- 162 todo.update
    ⟨false, false, none⟩, -- 163 trace.append
    ⟨false, false, none⟩, -- 164 trace.of
    ⟨false, false, none⟩, -- 165 village.join
    ⟨false, false, none⟩, -- 166 voice.use
    ⟨false, false, none⟩, -- 167 webhook.github
    ⟨false, false, none⟩, -- 168 webhook.polar
    ⟨false, false, none⟩, -- 169 webhook.postmark
    ⟨false, false, none⟩, -- 170 webhook.postmark_inbound
    ⟨false, false, none⟩ -- 171 webhook.zernio
  ]
  groups := [
    ⟨false, [], [6, 16, 17, 18, 19, 20, 22, 24, 65, 126, 129, 165]⟩, -- 0 traveler
    ⟨false, [0], [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 21, 23, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 116, 117, 119, 120, 121, 122, 123, 124, 125, 127, 128, 130, 131, 133, 134, 135, 136, 137, 138, 139, 140, 141, 142, 144, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 161, 162, 163, 164, 166]⟩, -- 1 admin
    ⟨true, [], [5, 7, 8, 9, 10, 11, 12, 13, 14, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 55, 56, 57, 58, 60, 61, 62, 69, 70, 71, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 144, 160, 161, 162, 163, 164]⟩, -- 2 avenmaia
    ⟨false, [], [15, 25]⟩, -- 3 billing-runner
    ⟨false, [], [167]⟩, -- 4 webhook-github
    ⟨false, [], [168]⟩, -- 5 webhook-polar
    ⟨false, [], [169, 170]⟩, -- 6 webhook-postmark
    ⟨false, [], [171]⟩, -- 7 webhook-zernio
    ⟨false, [], [112, 113, 114, 115]⟩, -- 8 system-schedule
    ⟨false, [], [118]⟩, -- 9 system-accounts
    ⟨false, [], [143]⟩, -- 10 system-release
    ⟨false, [], [132]⟩ -- 11 system-prs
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
    46768052395354528708090026189750542983858761957440, -- 0 traveler
    187072198422538046202573248153028442563660279152639, -- 1 admin
    45306573058003194187234229737775646905759004917664, -- 2 avenmaia
    33587200, -- 3 billing-runner
    187072209578355573530071658587684226515959365500928, -- 4 webhook-github
    374144419156711147060143317175368453031918731001856, -- 5 webhook-polar
    2244866514940266882360859903052210718191512386011136, -- 6 webhook-postmark
    2993155353253689176481146537402947624255349848014848, -- 7 webhook-zernio
    77884452878022414427957444938301440, -- 8 system-schedule
    332306998946228968225951765070086144, -- 9 system-accounts
    11150372599265311570767859136324180752990208, -- 10 system-release
    5444517870735015415413993718908291383296 -- 11 system-prs
]

/-- How many capabilities are declared: indexes below this one. -/
def declared : Nat := 172

/-- What the TypeScript authorize allowed each principal kind: bit i for capability i. -/
def allowedByTypescript : List (Principal × Nat) := [
    (⟨some 0, false, none⟩, 187072198422538046202573248153028442563247962292223), -- 156 allowed: admin, person
    (⟨some 0, true, some 0⟩, 187072102053142814097331610761967430681213123133439), -- 145 allowed: admin, agent Claude
    (⟨some 0, true, some 1⟩, 45306573058003194187234229737775646764609199701920), -- 81 allowed: admin, agent avenMAIA
    (⟨some 0, true, none⟩, 187072102053142814097331610761967430680800806273023), -- 143 allowed: admin, agent Some Other Agent
    (⟨some 0, true, none⟩, 187072102053142814097331610761967430680800806273023), -- 143 allowed: admin, agent with no client
    (⟨some 1, false, none⟩, 46768052395354528708090026189750542983858761957440), -- 12 allowed: traveler, person
    (⟨some 1, true, some 0⟩, 46768052395354528708090026189750542983858761957440), -- 12 allowed: traveler, agent Claude
    (⟨some 1, true, some 1⟩, 0), -- 0 allowed: traveler, agent avenMAIA
    (⟨some 1, true, none⟩, 46768052395354528708090026189750542983858761957440), -- 12 allowed: traveler, agent Some Other Agent
    (⟨some 1, true, none⟩, 46768052395354528708090026189750542983858761957440), -- 12 allowed: traveler, agent with no client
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
