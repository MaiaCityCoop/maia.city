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
    ⟨false, false, none⟩, -- 25 dashboard.summary
    ⟨false, false, none⟩, -- 26 engine.branch
    ⟨false, false, none⟩, -- 27 engine.build
    ⟨false, false, none⟩, -- 28 engine.create
    ⟨false, false, none⟩, -- 29 engine.diff
    ⟨false, false, none⟩, -- 30 engine.docs
    ⟨false, false, none⟩, -- 31 engine.edit
    ⟨false, false, none⟩, -- 32 engine.history
    ⟨false, false, none⟩, -- 33 engine.load
    ⟨false, false, none⟩, -- 34 engine.merge
    ⟨false, false, none⟩, -- 35 engine.read
    ⟨false, false, none⟩, -- 36 engine.rename
    ⟨false, false, none⟩, -- 37 engine.report
    ⟨false, false, none⟩, -- 38 engine.revert
    ⟨false, false, none⟩, -- 39 engine.runs
    ⟨false, false, none⟩, -- 40 game.hello
    ⟨false, false, none⟩, -- 41 identity.create
    ⟨false, false, none⟩, -- 42 identity.get
    ⟨false, false, none⟩, -- 43 identity.link
    ⟨false, false, none⟩, -- 44 identity.list
    ⟨false, false, none⟩, -- 45 identity.merge
    ⟨false, false, none⟩, -- 46 identity.move
    ⟨false, false, none⟩, -- 47 identity.update
    ⟨false, false, none⟩, -- 48 job.actors
    ⟨false, false, none⟩, -- 49 maia.chat
    ⟨false, false, none⟩, -- 50 maia.history
    ⟨false, false, none⟩, -- 51 mail.code
    ⟨false, false, none⟩, -- 52 mail.flows
    ⟨true, false, none⟩, -- 53 mail.get
    ⟨true, false, none⟩, -- 54 mail.list
    ⟨false, false, none⟩, -- 55 mcp.use
    ⟨false, false, none⟩, -- 56 members.list
    ⟨true, true, none⟩, -- 57 members.role_challenge
    ⟨true, true, none⟩, -- 58 members.set_role
    ⟨false, false, none⟩, -- 59 onboarding.invite
    ⟨false, false, none⟩, -- 60 onboarding.invite.self
    ⟨false, false, none⟩, -- 61 onboarding.invite.without_citizenship
    ⟨false, false, none⟩, -- 62 onboarding.status
    ⟨true, false, none⟩, -- 63 outside.unfenced
    ⟨false, false, none⟩, -- 64 storage.test_upload
    ⟨true, false, none⟩, -- 65 stories.approve
    ⟨false, false, none⟩, -- 66 stories.cancel
    ⟨false, false, none⟩, -- 67 stories.create_story
    ⟨false, false, none⟩, -- 68 stories.destinations
    ⟨false, false, none⟩, -- 69 stories.draft
    ⟨false, false, none⟩, -- 70 stories.drop
    ⟨false, false, none⟩, -- 71 stories.edit
    ⟨false, false, none⟩, -- 72 stories.publish
    ⟨false, false, none⟩, -- 73 stories.reconcile
    ⟨false, false, none⟩, -- 74 stories.reschedule
    ⟨false, false, none⟩, -- 75 stories.stories
    ⟨false, false, none⟩, -- 76 stories.story
    ⟨false, false, none⟩, -- 77 stories.submit
    ⟨false, false, none⟩, -- 78 stories.update_story
    ⟨false, false, none⟩, -- 79 village.join
    ⟨false, false, none⟩, -- 80 webhook.polar
    ⟨false, false, none⟩, -- 81 webhook.postmark
    ⟨false, false, none⟩, -- 82 webhook.postmark_inbound
    ⟨false, false, none⟩ -- 83 webhook.zernio
  ]
  groups := [
    ⟨false, [], [5, 13, 14, 15, 16, 17, 19, 21, 40, 59, 62, 79]⟩, -- 0 traveler
    ⟨false, [0], [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 18, 20, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 41, 42, 43, 44, 45, 46, 47, 49, 50, 52, 53, 54, 55, 56, 57, 58, 60, 61, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78]⟩, -- 1 admin
    ⟨true, [], [6, 7, 8, 9, 10, 11, 12, 25, 41, 42, 43, 44, 45, 46, 47]⟩, -- 2 avenmaia
    ⟨false, [], [80]⟩, -- 3 webhook-polar
    ⟨false, [], [81, 82]⟩, -- 4 webhook-postmark
    ⟨false, [], [83]⟩, -- 5 webhook-zernio
    ⟨false, [], [48]⟩, -- 6 system-schedule
    ⟨false, [], [51]⟩ -- 7 system-accounts
  ]
  roles := [
    [1], -- 0 admin
    [0] -- 1 traveler
  ]
  clients := [
    some [2] -- 0 avenMAIA
  ]

/-- Each group's closure as a bit mask, by group index: Ladder.Access.masks_checked proves them. -/
def closureMasks : List Nat := [
    604468097955184832667680, -- 0 traveler
    1208925817081354384310271, -- 1 admin
    279275987017664, -- 2 avenmaia
    1208925819614629174706176, -- 3 webhook-polar
    7253554917687775048237056, -- 4 webhook-postmark
    9671406556917033397649408, -- 5 webhook-zernio
    281474976710656, -- 6 system-schedule
    2251799813685248 -- 7 system-accounts
]

/-- How many capabilities are declared: indexes below this one. -/
def declared : Nat := 84

/-- What the TypeScript authorize allowed each principal kind: bit i for capability i. -/
def allowedByTypescript : List (Principal × Nat) := [
    (⟨some 0, false, none⟩, 1208925817081354384310271), -- 78 allowed: admin, person
    (⟨some 0, true, some 0⟩, 279275987017664), -- 15 allowed: admin, agent avenMAIA
    (⟨some 0, true, none⟩, 1208879240854008118640639), -- 72 allowed: admin, agent Some Other Agent
    (⟨some 0, true, none⟩, 1208879240854008118640639), -- 72 allowed: admin, agent with no client
    (⟨some 1, false, none⟩, 604468097955184832667680), -- 12 allowed: traveler, person
    (⟨some 1, true, some 0⟩, 0), -- 0 allowed: traveler, agent avenMAIA
    (⟨some 1, true, none⟩, 604468097955184832667680), -- 12 allowed: traveler, agent Some Other Agent
    (⟨some 1, true, none⟩, 604468097955184832667680), -- 12 allowed: traveler, agent with no client
    (⟨none, false, none⟩, 0), -- 0 allowed: no role, person
    (⟨none, true, some 0⟩, 0), -- 0 allowed: no role, agent avenMAIA
    (⟨none, true, none⟩, 0), -- 0 allowed: no role, agent Some Other Agent
    (⟨none, true, none⟩, 0), -- 0 allowed: no role, agent with no client
    (⟨none, false, none⟩, 0), -- 0 allowed: system, person
    (⟨none, true, some 0⟩, 0), -- 0 allowed: system, agent avenMAIA
    (⟨none, true, none⟩, 0), -- 0 allowed: system, agent Some Other Agent
    (⟨none, true, none⟩, 0), -- 0 allowed: system, agent with no client
    (⟨none, false, none⟩, 0), -- 0 allowed: no-such-role, person
    (⟨none, true, some 0⟩, 0), -- 0 allowed: no-such-role, agent avenMAIA
    (⟨none, true, none⟩, 0), -- 0 allowed: no-such-role, agent Some Other Agent
    (⟨none, true, none⟩, 0) -- 0 allowed: no-such-role, agent with no client
]

end Ladder.Access
