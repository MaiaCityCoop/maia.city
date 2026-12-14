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
    ⟨false, false, none⟩, -- 61 dashboard.summary
    ⟨false, false, none⟩, -- 62 decision.list
    ⟨false, false, none⟩, -- 63 duplicates.list
    ⟨false, false, none⟩, -- 64 game.hello
    ⟨false, false, none⟩, -- 65 gate.audit
    ⟨false, false, none⟩, -- 66 gate.define
    ⟨false, false, none⟩, -- 67 gate.from_branch
    ⟨false, false, none⟩, -- 68 gate.get
    ⟨false, false, none⟩, -- 69 gate.library
    ⟨false, false, none⟩, -- 70 gate.list
    ⟨false, false, none⟩, -- 71 gate.preview
    ⟨false, false, none⟩, -- 72 gate.retire
    ⟨false, false, none⟩, -- 73 gate.skill
    ⟨false, false, none⟩, -- 74 gate.withdraw
    ⟨false, false, none⟩, -- 75 harness.metrics
    ⟨false, false, none⟩, -- 76 identity.create
    ⟨false, false, none⟩, -- 77 identity.get
    ⟨false, false, none⟩, -- 78 identity.link
    ⟨false, false, none⟩, -- 79 identity.list
    ⟨false, false, none⟩, -- 80 identity.merge
    ⟨false, false, none⟩, -- 81 identity.move
    ⟨false, false, none⟩, -- 82 identity.update
    ⟨false, false, none⟩, -- 83 intent.ask
    ⟨false, false, none⟩, -- 84 intent.changes
    ⟨false, false, none⟩, -- 85 intent.claim
    ⟨false, false, none⟩, -- 86 intent.create
    ⟨false, false, none⟩, -- 87 intent.decide
    ⟨false, false, none⟩, -- 88 intent.delegate
    ⟨false, false, none⟩, -- 89 intent.get
    ⟨false, false, none⟩, -- 90 intent.heartbeat
    ⟨false, false, none⟩, -- 91 intent.inbox
    ⟨false, false, none⟩, -- 92 intent.list
    ⟨false, false, none⟩, -- 93 intent.live
    ⟨false, false, none⟩, -- 94 intent.live_claims
    ⟨false, false, none⟩, -- 95 intent.live_prs
    ⟨false, false, none⟩, -- 96 intent.message
    ⟨false, false, none⟩, -- 97 intent.move
    ⟨false, false, none⟩, -- 98 intent.needs
    ⟨false, false, none⟩, -- 99 intent.overlaps
    ⟨false, false, none⟩, -- 100 intent.submit
    ⟨false, false, none⟩, -- 101 intent.pr
    ⟨false, false, none⟩, -- 102 intent.pr_status
    ⟨false, false, none⟩, -- 103 intent.progress
    ⟨false, false, none⟩, -- 104 intent.queue
    ⟨false, false, none⟩, -- 105 intent.release
    ⟨false, false, none⟩, -- 106 intent.require
    ⟨false, false, none⟩, -- 107 intent.update
    ⟨false, false, none⟩, -- 108 intent.waits
    ⟨false, false, none⟩, -- 109 job.actors
    ⟨false, false, none⟩, -- 110 job.pr_facts
    ⟨false, false, none⟩, -- 111 job.watch
    ⟨false, false, none⟩, -- 112 maia.chat
    ⟨false, false, none⟩, -- 113 maia.history
    ⟨false, false, none⟩, -- 114 mail.code
    ⟨false, false, none⟩, -- 115 mail.flows
    ⟨true, false, none⟩, -- 116 mail.get
    ⟨true, false, none⟩, -- 117 mail.list
    ⟨false, false, none⟩, -- 118 mcp.use
    ⟨false, false, none⟩, -- 119 members.list
    ⟨true, true, none⟩, -- 120 members.role_challenge
    ⟨true, true, none⟩, -- 121 members.set_role
    ⟨false, false, none⟩, -- 122 onboarding.invite
    ⟨false, false, none⟩, -- 123 onboarding.invite.self
    ⟨false, false, none⟩, -- 124 onboarding.invite.without_citizenship
    ⟨false, false, none⟩, -- 125 onboarding.status
    ⟨true, false, none⟩, -- 126 outside.unfenced
    ⟨false, false, none⟩, -- 127 pipeline.health
    ⟨false, false, none⟩, -- 128 pipeline.pr
    ⟨false, false, none⟩, -- 129 pipeline.steps
    ⟨true, false, none⟩, -- 130 policy.challenge
    ⟨false, false, none⟩, -- 131 policy.pending
    ⟨false, false, none⟩, -- 132 policy.request
    ⟨true, false, none⟩, -- 133 policy.sign
    ⟨false, false, none⟩, -- 134 ref.add
    ⟨false, false, none⟩, -- 135 ref.remove
    ⟨true, false, none⟩, -- 136 release.challenge
    ⟨false, false, none⟩, -- 137 release.pending
    ⟨true, false, none⟩, -- 138 release.sign
    ⟨false, false, none⟩, -- 139 release.status
    ⟨false, false, none⟩, -- 140 rules.get
    ⟨false, false, none⟩, -- 141 storage.test_upload
    ⟨true, false, none⟩, -- 142 stories.approve
    ⟨false, false, none⟩, -- 143 stories.cancel
    ⟨false, false, none⟩, -- 144 stories.create_story
    ⟨false, false, none⟩, -- 145 stories.destinations
    ⟨false, false, none⟩, -- 146 stories.draft
    ⟨false, false, none⟩, -- 147 stories.drop
    ⟨false, false, none⟩, -- 148 stories.edit
    ⟨false, false, none⟩, -- 149 stories.publish
    ⟨false, false, none⟩, -- 150 stories.reconcile
    ⟨false, false, none⟩, -- 151 stories.reschedule
    ⟨false, false, none⟩, -- 152 stories.stories
    ⟨false, false, none⟩, -- 153 stories.story
    ⟨false, false, none⟩, -- 154 stories.submit
    ⟨false, false, none⟩, -- 155 stories.update_story
    ⟨false, false, none⟩, -- 156 todo.add
    ⟨false, false, none⟩, -- 157 todo.remove
    ⟨false, false, none⟩, -- 158 todo.update
    ⟨false, false, none⟩, -- 159 trace.append
    ⟨false, false, none⟩, -- 160 trace.of
    ⟨false, false, none⟩, -- 161 village.join
    ⟨false, false, none⟩, -- 162 voice.use
    ⟨false, false, none⟩, -- 163 webhook.github
    ⟨false, false, none⟩, -- 164 webhook.polar
    ⟨false, false, none⟩, -- 165 webhook.postmark
    ⟨false, false, none⟩, -- 166 webhook.postmark_inbound
    ⟨false, false, none⟩ -- 167 webhook.zernio
  ]
  groups := [
    ⟨false, [], [5, 15, 16, 17, 18, 19, 21, 23, 64, 122, 125, 161]⟩, -- 0 traveler
    ⟨false, [0], [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 20, 22, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 112, 113, 115, 116, 117, 118, 119, 120, 121, 123, 124, 126, 127, 129, 130, 131, 132, 133, 134, 135, 136, 137, 138, 140, 141, 142, 143, 144, 145, 146, 147, 148, 149, 150, 151, 152, 153, 154, 155, 156, 157, 158, 159, 160, 162]⟩, -- 1 admin
    ⟨true, [], [6, 7, 8, 9, 10, 11, 12, 13, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 54, 55, 56, 57, 59, 60, 61, 68, 69, 70, 76, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 98, 99, 100, 101, 102, 103, 104, 105, 106, 107, 108, 140, 156, 157, 158, 159, 160]⟩, -- 2 avenmaia
    ⟨false, [], [14, 24]⟩, -- 3 billing-runner
    ⟨false, [], [163]⟩, -- 4 webhook-github
    ⟨false, [], [164]⟩, -- 5 webhook-polar
    ⟨false, [], [165, 166]⟩, -- 6 webhook-postmark
    ⟨false, [], [167]⟩, -- 7 webhook-zernio
    ⟨false, [], [109, 110, 111]⟩, -- 8 system-schedule
    ⟨false, [], [114]⟩, -- 9 system-accounts
    ⟨false, [], [139]⟩, -- 10 system-release
    ⟨false, [], [128]⟩ -- 11 system-prs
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
    2923003274709658044255626636875549837555678543904, -- 0 traveler
    11692012401408628212179381667991004443384773328895, -- 1 admin
    2831660816125199961220692952736130016201635020736, -- 2 avenmaia
    16793600, -- 3 billing-runner
    11692013098647223345629478661730264157247460343808, -- 4 webhook-github
    23384026197294446691258957323460528314494920687616, -- 5 webhook-polar
    140304157183766680147553743940763169886969524125696, -- 6 webhook-postmark
    187072209578355573530071658587684226515959365500928, -- 7 webhook-zernio
    4543259751217974174964184288067584, -- 8 system-schedule
    20769187434139310514121985316880384, -- 9 system-accounts
    696898287454081973172991196020261297061888, -- 10 system-release
    340282366920938463463374607431768211456 -- 11 system-prs
]

/-- How many capabilities are declared: indexes below this one. -/
def declared : Nat := 168

/-- What the TypeScript authorize allowed each principal kind: bit i for capability i. -/
def allowedByTypescript : List (Principal × Nat) := [
    (⟨some 0, false, none⟩, 11692012401408628212179381667991004443178614898687), -- 153 allowed: admin, person
    (⟨some 0, true, some 0⟩, 11692006378321426205601779331049431056280694276095), -- 142 allowed: admin, agent Claude
    (⟨some 0, true, some 1⟩, 2831660816125199961220692952736129945626732412864), -- 78 allowed: admin, agent avenMAIA
    (⟨some 0, true, none⟩, 11692006378321426205601779331049431056074535845887), -- 140 allowed: admin, agent Some Other Agent
    (⟨some 0, true, none⟩, 11692006378321426205601779331049431056074535845887), -- 140 allowed: admin, agent with no client
    (⟨some 1, false, none⟩, 2923003274709658044255626636875549837555678543904), -- 12 allowed: traveler, person
    (⟨some 1, true, some 0⟩, 2923003274709658044255626636875549837555678543904), -- 12 allowed: traveler, agent Claude
    (⟨some 1, true, some 1⟩, 0), -- 0 allowed: traveler, agent avenMAIA
    (⟨some 1, true, none⟩, 2923003274709658044255626636875549837555678543904), -- 12 allowed: traveler, agent Some Other Agent
    (⟨some 1, true, none⟩, 2923003274709658044255626636875549837555678543904), -- 12 allowed: traveler, agent with no client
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
