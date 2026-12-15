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
    ⟨false, false, none⟩, -- 8 artifact.get
    ⟨false, false, none⟩, -- 9 artifact.ingest
    ⟨false, false, none⟩, -- 10 artifact.library
    ⟨false, false, none⟩, -- 11 artifact.list
    ⟨false, false, none⟩, -- 12 artifact.update
    ⟨false, false, none⟩, -- 13 billing.cancel
    ⟨false, false, none⟩, -- 14 billing.change_plan
    ⟨false, false, none⟩, -- 15 billing.checkout
    ⟨false, false, none⟩, -- 16 billing.invoice
    ⟨false, false, none⟩, -- 17 billing.membership
    ⟨false, false, none⟩, -- 18 billing.order.any
    ⟨false, false, none⟩, -- 19 billing.orders
    ⟨false, false, none⟩, -- 20 billing.reconcile
    ⟨false, false, none⟩, -- 21 billing.resume
    ⟨false, false, none⟩, -- 22 blob.put
    ⟨false, false, none⟩, -- 23 blob.text
    ⟨false, false, none⟩, -- 24 blob.url
    ⟨false, false, none⟩, -- 25 brain.belief_correct
    ⟨false, false, none⟩, -- 26 brain.believe
    ⟨false, false, none⟩, -- 27 brain.capture
    ⟨false, false, none⟩, -- 28 brain.checks
    ⟨false, false, none⟩, -- 29 brain.context
    ⟨false, false, none⟩, -- 30 brain.correct
    ⟨false, false, none⟩, -- 31 brain.cue
    ⟨false, false, some [0]⟩, -- 32 brain.dream_claim
    ⟨false, false, some [0]⟩, -- 33 brain.dream_done
    ⟨false, false, none⟩, -- 34 brain.dream_material
    ⟨false, false, none⟩, -- 35 brain.forget
    ⟨false, false, none⟩, -- 36 brain.get
    ⟨false, false, none⟩, -- 37 brain.graph
    ⟨false, false, none⟩, -- 38 brain.handoff
    ⟨false, false, none⟩, -- 39 brain.handoff_remove
    ⟨false, false, none⟩, -- 40 brain.health
    ⟨false, false, none⟩, -- 41 brain.introduce
    ⟨true, false, none⟩, -- 42 brain.job_set
    ⟨false, false, none⟩, -- 43 brain.jobs
    ⟨false, false, none⟩, -- 44 brain.journal
    ⟨false, false, none⟩, -- 45 brain.list
    ⟨false, false, none⟩, -- 46 brain.mail
    ⟨false, false, none⟩, -- 47 brain.maintain
    ⟨false, false, none⟩, -- 48 brain.page
    ⟨true, false, none⟩, -- 49 brain.person_rule
    ⟨false, false, none⟩, -- 50 brain.recall
    ⟨false, false, none⟩, -- 51 brain.reflect
    ⟨false, false, none⟩, -- 52 brain.shown
    ⟨false, false, none⟩, -- 53 brain.summary
    ⟨true, false, none⟩, -- 54 brain.unfenced
    ⟨false, false, none⟩, -- 55 brain.upkeep
    ⟨false, false, none⟩, -- 56 brain.wake
    ⟨false, false, none⟩, -- 57 dashboard.summary
    ⟨false, false, none⟩, -- 58 game.hello
    ⟨false, false, none⟩, -- 59 identity.create
    ⟨false, false, none⟩, -- 60 identity.get
    ⟨false, false, none⟩, -- 61 identity.link
    ⟨false, false, none⟩, -- 62 identity.list
    ⟨false, false, none⟩, -- 63 identity.merge
    ⟨false, false, none⟩, -- 64 identity.move
    ⟨false, false, none⟩, -- 65 identity.update
    ⟨false, false, none⟩, -- 66 job.actors
    ⟨false, false, none⟩, -- 67 maia.chat
    ⟨false, false, none⟩, -- 68 maia.history
    ⟨false, false, none⟩, -- 69 mail.code
    ⟨false, false, none⟩, -- 70 mail.flows
    ⟨true, false, none⟩, -- 71 mail.get
    ⟨true, false, none⟩, -- 72 mail.list
    ⟨false, false, none⟩, -- 73 mcp.use
    ⟨false, false, none⟩, -- 74 members.list
    ⟨true, true, none⟩, -- 75 members.role_challenge
    ⟨true, true, none⟩, -- 76 members.set_role
    ⟨false, false, none⟩, -- 77 onboarding.invite
    ⟨false, false, none⟩, -- 78 onboarding.invite.self
    ⟨false, false, none⟩, -- 79 onboarding.invite.without_citizenship
    ⟨false, false, none⟩, -- 80 onboarding.status
    ⟨true, false, none⟩, -- 81 outside.unfenced
    ⟨false, false, none⟩, -- 82 storage.test_upload
    ⟨true, false, none⟩, -- 83 stories.approve
    ⟨false, false, none⟩, -- 84 stories.cancel
    ⟨false, false, none⟩, -- 85 stories.create_story
    ⟨false, false, none⟩, -- 86 stories.destinations
    ⟨false, false, none⟩, -- 87 stories.draft
    ⟨false, false, none⟩, -- 88 stories.drop
    ⟨false, false, none⟩, -- 89 stories.edit
    ⟨false, false, none⟩, -- 90 stories.publish
    ⟨false, false, none⟩, -- 91 stories.reconcile
    ⟨false, false, none⟩, -- 92 stories.reschedule
    ⟨false, false, none⟩, -- 93 stories.stories
    ⟨false, false, none⟩, -- 94 stories.story
    ⟨false, false, none⟩, -- 95 stories.submit
    ⟨false, false, none⟩, -- 96 stories.update_story
    ⟨false, false, none⟩, -- 97 village.join
    ⟨false, false, none⟩, -- 98 voice.use
    ⟨false, false, none⟩, -- 99 webhook.polar
    ⟨false, false, none⟩, -- 100 webhook.postmark
    ⟨false, false, none⟩, -- 101 webhook.postmark_inbound
    ⟨false, false, none⟩ -- 102 webhook.zernio
  ]
  groups := [
    ⟨false, [], [5, 13, 14, 15, 16, 17, 19, 21, 58, 77, 80, 97]⟩, -- 0 traveler
    ⟨false, [0], [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 18, 20, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 59, 60, 61, 62, 63, 64, 65, 67, 68, 70, 71, 72, 73, 74, 75, 76, 78, 79, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 98]⟩, -- 1 admin
    ⟨true, [], [6, 7, 8, 9, 10, 11, 12, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 50, 51, 52, 53, 55, 56, 57, 59, 60, 61, 62, 63, 64, 65]⟩, -- 2 avenmaia
    ⟨false, [], [99]⟩, -- 3 webhook-polar
    ⟨false, [], [100, 101]⟩, -- 4 webhook-postmark
    ⟨false, [], [102]⟩, -- 5 webhook-zernio
    ⟨false, [], [66]⟩, -- 6 system-schedule
    ⟨false, [], [69]⟩ -- 7 system-accounts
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
    158457685070363972021064032288, -- 0 traveler
    633825299450031914094807744511, -- 1 admin
    73480168570190045120, -- 2 avenmaia
    633825300114114700748351602688, -- 3 webhook-polar
    3802951800684688204490109616128, -- 4 webhook-postmark
    5070602400912917605986812821504, -- 5 webhook-zernio
    73786976294838206464, -- 6 system-schedule
    590295810358705651712 -- 7 system-accounts
]

/-- How many capabilities are declared: indexes below this one. -/
def declared : Nat := 103

/-- What the TypeScript authorize allowed each principal kind: bit i for capability i. -/
def allowedByTypescript : List (Principal × Nat) := [
    (⟨some 0, false, none⟩, 633825299450031914081922842623), -- 95 allowed: admin, person
    (⟨some 0, true, some 0⟩, 633813089771471872880598319103), -- 88 allowed: admin, agent Claude
    (⟨some 0, true, some 1⟩, 73480164159258632128), -- 42 allowed: admin, agent avenMAIA
    (⟨some 0, true, none⟩, 633813089771471872867713417215), -- 86 allowed: admin, agent Some Other Agent
    (⟨some 0, true, none⟩, 633813089771471872867713417215), -- 86 allowed: admin, agent with no client
    (⟨some 1, false, none⟩, 158457685070363972021064032288), -- 12 allowed: traveler, person
    (⟨some 1, true, some 0⟩, 158457685070363972021064032288), -- 12 allowed: traveler, agent Claude
    (⟨some 1, true, some 1⟩, 0), -- 0 allowed: traveler, agent avenMAIA
    (⟨some 1, true, none⟩, 158457685070363972021064032288), -- 12 allowed: traveler, agent Some Other Agent
    (⟨some 1, true, none⟩, 158457685070363972021064032288), -- 12 allowed: traveler, agent with no client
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
