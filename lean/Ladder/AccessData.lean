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
    ⟨false, false, none⟩, -- 7 agent.live_brake
    ⟨false, false, none⟩, -- 8 app.boot
    ⟨false, false, none⟩, -- 9 artifact.add
    ⟨false, false, none⟩, -- 10 artifact.author
    ⟨false, false, none⟩, -- 11 artifact.from_branch
    ⟨false, false, none⟩, -- 12 artifact.get
    ⟨false, false, none⟩, -- 13 artifact.ingest
    ⟨false, false, none⟩, -- 14 artifact.library
    ⟨false, false, none⟩, -- 15 artifact.list
    ⟨false, false, none⟩, -- 16 artifact.update
    ⟨false, false, none⟩, -- 17 billing.backfill
    ⟨false, false, none⟩, -- 18 billing.cancel
    ⟨false, false, none⟩, -- 19 billing.change_plan
    ⟨false, false, none⟩, -- 20 billing.checkout
    ⟨false, false, none⟩, -- 21 billing.invoice
    ⟨false, false, none⟩, -- 22 billing.membership
    ⟨false, false, none⟩, -- 23 billing.order.any
    ⟨false, false, none⟩, -- 24 billing.orders
    ⟨false, false, none⟩, -- 25 billing.reconcile
    ⟨false, false, none⟩, -- 26 billing.resume
    ⟨false, false, none⟩, -- 27 billing.sync
    ⟨false, false, none⟩, -- 28 blob.put
    ⟨false, false, none⟩, -- 29 blob.text
    ⟨false, false, none⟩, -- 30 blob.url
    ⟨false, false, none⟩, -- 31 board.live
    ⟨false, false, none⟩, -- 32 brain.belief_correct
    ⟨false, false, none⟩, -- 33 brain.believe
    ⟨false, false, none⟩, -- 34 brain.capture
    ⟨false, false, none⟩, -- 35 brain.checks
    ⟨false, false, none⟩, -- 36 brain.context
    ⟨false, false, none⟩, -- 37 brain.correct
    ⟨false, false, none⟩, -- 38 brain.cue
    ⟨false, false, some [0]⟩, -- 39 brain.dream_claim
    ⟨false, false, some [0]⟩, -- 40 brain.dream_done
    ⟨false, false, none⟩, -- 41 brain.dream_material
    ⟨false, false, none⟩, -- 42 brain.forget
    ⟨false, false, none⟩, -- 43 brain.get
    ⟨false, false, none⟩, -- 44 brain.graph
    ⟨false, false, none⟩, -- 45 brain.handoff
    ⟨false, false, none⟩, -- 46 brain.handoff_remove
    ⟨false, false, none⟩, -- 47 brain.health
    ⟨false, false, none⟩, -- 48 brain.introduce
    ⟨true, false, none⟩, -- 49 brain.job_set
    ⟨false, false, none⟩, -- 50 brain.jobs
    ⟨false, false, none⟩, -- 51 brain.journal
    ⟨false, false, none⟩, -- 52 brain.list
    ⟨false, false, none⟩, -- 53 brain.mail
    ⟨false, false, none⟩, -- 54 brain.maintain
    ⟨false, false, none⟩, -- 55 brain.page
    ⟨true, false, none⟩, -- 56 brain.person_rule
    ⟨false, false, none⟩, -- 57 brain.recall
    ⟨false, false, none⟩, -- 58 brain.reflect
    ⟨false, false, none⟩, -- 59 brain.shown
    ⟨false, false, none⟩, -- 60 brain.summary
    ⟨true, false, none⟩, -- 61 brain.unfenced
    ⟨false, false, none⟩, -- 62 brain.upkeep
    ⟨false, false, none⟩, -- 63 brain.wake
    ⟨false, false, none⟩, -- 64 dashboard.summary
    ⟨false, false, none⟩, -- 65 decision.list
    ⟨false, false, none⟩, -- 66 duplicates.list
    ⟨false, false, none⟩, -- 67 game.hello
    ⟨false, false, none⟩, -- 68 gate.audit
    ⟨false, false, none⟩, -- 69 gate.define
    ⟨false, false, none⟩, -- 70 gate.from_branch
    ⟨false, false, none⟩, -- 71 gate.get
    ⟨false, false, none⟩, -- 72 gate.library
    ⟨false, false, none⟩, -- 73 gate.list
    ⟨false, false, none⟩, -- 74 gate.preview
    ⟨false, false, none⟩, -- 75 gate.retire
    ⟨false, false, none⟩, -- 76 gate.skill
    ⟨false, false, none⟩, -- 77 gate.withdraw
    ⟨false, false, none⟩, -- 78 harness.metrics
    ⟨false, false, none⟩, -- 79 identity.create
    ⟨false, false, none⟩, -- 80 identity.get
    ⟨false, false, none⟩, -- 81 identity.link
    ⟨false, false, none⟩, -- 82 identity.list
    ⟨false, false, none⟩, -- 83 identity.merge
    ⟨false, false, none⟩, -- 84 identity.move
    ⟨false, false, none⟩, -- 85 identity.update
    ⟨false, false, none⟩, -- 86 intent.ask
    ⟨false, false, none⟩, -- 87 intent.changes
    ⟨false, false, none⟩, -- 88 intent.claim
    ⟨false, false, none⟩, -- 89 intent.create
    ⟨false, false, none⟩, -- 90 intent.decide
    ⟨false, false, none⟩, -- 91 intent.delegate
    ⟨false, false, none⟩, -- 92 intent.get
    ⟨false, false, none⟩, -- 93 intent.heartbeat
    ⟨false, false, none⟩, -- 94 intent.inbox
    ⟨false, false, none⟩, -- 95 intent.list
    ⟨false, false, none⟩, -- 96 intent.live
    ⟨false, false, none⟩, -- 97 intent.live_claims
    ⟨false, false, none⟩, -- 98 intent.live_prs
    ⟨false, false, none⟩, -- 99 intent.live_page
    ⟨false, false, none⟩, -- 100 intent.live_questions
    ⟨false, false, none⟩, -- 101 intent.live_tasks
    ⟨false, false, none⟩, -- 102 intent.message
    ⟨false, false, none⟩, -- 103 intent.move
    ⟨false, false, none⟩, -- 104 intent.needs
    ⟨false, false, none⟩, -- 105 intent.overlaps
    ⟨false, false, none⟩, -- 106 intent.submit
    ⟨false, false, none⟩, -- 107 intent.pr
    ⟨false, false, none⟩, -- 108 intent.pr_status
    ⟨false, false, none⟩, -- 109 intent.progress
    ⟨false, false, none⟩, -- 110 intent.queue
    ⟨false, false, none⟩, -- 111 intent.release
    ⟨false, false, none⟩, -- 112 intent.require
    ⟨false, false, none⟩, -- 113 intent.update
    ⟨false, false, none⟩, -- 114 intent.waits
    ⟨false, false, none⟩, -- 115 job.actors
    ⟨false, false, none⟩, -- 116 job.advance
    ⟨false, false, none⟩, -- 117 job.pr_facts
    ⟨false, false, none⟩, -- 118 job.watch
    ⟨false, false, none⟩, -- 119 maia.chat
    ⟨false, false, none⟩, -- 120 maia.history
    ⟨false, false, none⟩, -- 121 mail.code
    ⟨false, false, none⟩, -- 122 mail.flows
    ⟨true, false, none⟩, -- 123 mail.get
    ⟨true, false, none⟩, -- 124 mail.list
    ⟨false, false, none⟩, -- 125 mcp.use
    ⟨false, false, none⟩, -- 126 members.list
    ⟨true, true, none⟩, -- 127 members.role_challenge
    ⟨true, true, none⟩, -- 128 members.set_role
    ⟨false, false, none⟩, -- 129 onboarding.invite
    ⟨false, false, none⟩, -- 130 onboarding.invite.self
    ⟨false, false, none⟩, -- 131 onboarding.invite.without_citizenship
    ⟨false, false, none⟩, -- 132 onboarding.status
    ⟨true, false, none⟩, -- 133 outside.unfenced
    ⟨false, false, none⟩, -- 134 pipeline.health
    ⟨false, false, none⟩, -- 135 pipeline.pr
    ⟨false, false, none⟩, -- 136 pipeline.steps
    ⟨true, false, none⟩, -- 137 policy.challenge
    ⟨false, false, none⟩, -- 138 policy.pending
    ⟨false, false, none⟩, -- 139 policy.request
    ⟨true, false, none⟩, -- 140 policy.sign
    ⟨false, false, none⟩, -- 141 ref.add
    ⟨false, false, none⟩, -- 142 ref.remove
    ⟨true, false, none⟩, -- 143 release.challenge
    ⟨false, false, none⟩, -- 144 release.pending
    ⟨true, false, none⟩, -- 145 release.sign
    ⟨false, false, none⟩, -- 146 release.status
    ⟨false, false, none⟩, -- 147 rules.get
    ⟨false, false, none⟩, -- 148 storage.test_upload
    ⟨true, false, none⟩, -- 149 stories.approve
    ⟨false, false, none⟩, -- 150 stories.cancel
    ⟨false, false, none⟩, -- 151 stories.create_story
    ⟨false, false, none⟩, -- 152 stories.destinations
    ⟨false, false, none⟩, -- 153 stories.draft
    ⟨false, false, none⟩, -- 154 stories.drop
    ⟨false, false, none⟩, -- 155 stories.edit
    ⟨false, false, none⟩, -- 156 stories.publish
    ⟨false, false, none⟩, -- 157 stories.reconcile
    ⟨false, false, none⟩, -- 158 stories.reschedule
    ⟨false, false, none⟩, -- 159 stories.stories
    ⟨false, false, none⟩, -- 160 stories.story
    ⟨false, false, none⟩, -- 161 stories.submit
    ⟨false, false, none⟩, -- 162 stories.update_story
    ⟨false, false, none⟩, -- 163 todo.add
    ⟨false, false, none⟩, -- 164 todo.remove
    ⟨false, false, none⟩, -- 165 todo.update
    ⟨false, false, none⟩, -- 166 trace.append
    ⟨false, false, none⟩, -- 167 trace.of
    ⟨false, false, none⟩, -- 168 village.join
    ⟨false, false, none⟩, -- 169 voice.use
    ⟨false, false, none⟩, -- 170 webhook.github
    ⟨false, false, none⟩, -- 171 webhook.polar
    ⟨false, false, none⟩, -- 172 webhook.postmark
    ⟨false, false, none⟩, -- 173 webhook.postmark_inbound
    ⟨false, false, none⟩ -- 174 webhook.zernio
  ]
  groups := [
    ⟨false, [], [8, 18, 19, 20, 21, 22, 24, 26, 67, 129, 132, 168]⟩, -- 0 traveler
    ⟨false, [0], [0, 1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16, 23, 25, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 119, 120, 122, 123, 124, 125, 126, 127, 128, 130, 131, 133, 134, 136, 137, 138, 139, 140, 141, 142, 143, 144, 145, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 161, 162, 163, 164, 165, 166, 167, 169]⟩, -- 1 admin
    ⟨true, [], [5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 57, 58, 59, 60, 62, 63, 64, 71, 72, 73, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114, 147, 163, 164, 165, 166, 167]⟩, -- 2 avenmaia
    ⟨false, [], [17, 27]⟩, -- 3 billing-runner
    ⟨false, [], [170]⟩, -- 4 webhook-github
    ⟨false, [], [171]⟩, -- 5 webhook-polar
    ⟨false, [], [172, 173]⟩, -- 6 webhook-postmark
    ⟨false, [], [174]⟩, -- 7 webhook-zernio
    ⟨false, [], [115, 116, 117, 118]⟩, -- 8 system-schedule
    ⟨false, [], [121]⟩, -- 9 system-accounts
    ⟨false, [], [146]⟩, -- 10 system-release
    ⟨false, [], [135]⟩ -- 11 system-prs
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
    374144419162836229664720209517856769918280327233792, -- 0 traveler
    1496577587380304369620585985224227540509282367569919, -- 1 admin
    362452584464025553497873838490105286775802995801824, -- 2 avenmaia
    134348800, -- 3 billing-runner
    1496577676626844588240573268701473812127674924007424, -- 4 webhook-github
    2993155353253689176481146537402947624255349848014848, -- 5 webhook-polar
    17958932119522135058886879224417685745532099088089088, -- 6 webhook-postmark
    23945242826029513411849172299223580994042798784118784, -- 7 webhook-zernio
    623075623024179315423659559506411520, -- 8 system-schedule
    2658455991569831745807614120560689152, -- 9 system-accounts
    89202980794122492566142873090593446023921664, -- 10 system-release
    43556142965880123323311949751266331066368 -- 11 system-prs
]

/-- How many capabilities are declared: indexes below this one. -/
def declared : Nat := 175

/-- What the TypeScript authorize allowed each principal kind: bit i for capability i. -/
def allowedByTypescript : List (Principal × Nat) := [
    (⟨some 0, false, none⟩, 1496577587380304369620585985224227540507633100128255), -- 159 allowed: admin, person
    (⟨some 0, true, some 0⟩, 1496576816425142512778652886095741823913258324459519), -- 148 allowed: admin, agent Claude
    (⟨some 0, true, some 1⟩, 362452584464025553497873838490105286211203774938848), -- 84 allowed: admin, agent avenMAIA
    (⟨some 0, true, none⟩, 1496576816425142512778652886095741823911609057017855), -- 146 allowed: admin, agent Some Other Agent
    (⟨some 0, true, none⟩, 1496576816425142512778652886095741823911609057017855), -- 146 allowed: admin, agent with no client
    (⟨some 1, false, none⟩, 374144419162836229664720209517856769918280327233792), -- 12 allowed: traveler, person
    (⟨some 1, true, some 0⟩, 374144419162836229664720209517856769918280327233792), -- 12 allowed: traveler, agent Claude
    (⟨some 1, true, some 1⟩, 0), -- 0 allowed: traveler, agent avenMAIA
    (⟨some 1, true, none⟩, 374144419162836229664720209517856769918280327233792), -- 12 allowed: traveler, agent Some Other Agent
    (⟨some 1, true, none⟩, 374144419162836229664720209517856769918280327233792), -- 12 allowed: traveler, agent with no client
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
