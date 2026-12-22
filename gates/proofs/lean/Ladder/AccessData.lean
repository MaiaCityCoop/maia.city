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
    ⟨false, false, none⟩, -- 26 game.hello
    ⟨false, false, none⟩, -- 27 identity.create
    ⟨false, false, none⟩, -- 28 identity.get
    ⟨false, false, none⟩, -- 29 identity.link
    ⟨false, false, none⟩, -- 30 identity.list
    ⟨false, false, none⟩, -- 31 identity.merge
    ⟨false, false, none⟩, -- 32 identity.move
    ⟨false, false, none⟩, -- 33 identity.update
    ⟨false, false, none⟩, -- 34 job.actors
    ⟨false, false, none⟩, -- 35 maia.chat
    ⟨false, false, none⟩, -- 36 maia.history
    ⟨false, false, none⟩, -- 37 mail.code
    ⟨false, false, none⟩, -- 38 mail.flows
    ⟨true, false, none⟩, -- 39 mail.get
    ⟨true, false, none⟩, -- 40 mail.list
    ⟨false, false, none⟩, -- 41 mcp.use
    ⟨false, false, none⟩, -- 42 members.list
    ⟨true, true, none⟩, -- 43 members.role_challenge
    ⟨true, true, none⟩, -- 44 members.set_role
    ⟨false, false, none⟩, -- 45 onboarding.invite
    ⟨false, false, none⟩, -- 46 onboarding.invite.self
    ⟨false, false, none⟩, -- 47 onboarding.invite.without_citizenship
    ⟨false, false, none⟩, -- 48 onboarding.status
    ⟨true, false, none⟩, -- 49 outside.unfenced
    ⟨false, false, none⟩, -- 50 storage.test_upload
    ⟨true, false, none⟩, -- 51 stories.approve
    ⟨false, false, none⟩, -- 52 stories.cancel
    ⟨false, false, none⟩, -- 53 stories.create_story
    ⟨false, false, none⟩, -- 54 stories.destinations
    ⟨false, false, none⟩, -- 55 stories.draft
    ⟨false, false, none⟩, -- 56 stories.drop
    ⟨false, false, none⟩, -- 57 stories.edit
    ⟨false, false, none⟩, -- 58 stories.publish
    ⟨false, false, none⟩, -- 59 stories.reconcile
    ⟨false, false, none⟩, -- 60 stories.reschedule
    ⟨false, false, none⟩, -- 61 stories.stories
    ⟨false, false, none⟩, -- 62 stories.story
    ⟨false, false, none⟩, -- 63 stories.submit
    ⟨false, false, none⟩, -- 64 stories.update_story
    ⟨false, false, none⟩, -- 65 village.join
    ⟨false, false, none⟩, -- 66 webhook.polar
    ⟨false, false, none⟩, -- 67 webhook.postmark
    ⟨false, false, none⟩, -- 68 webhook.postmark_inbound
    ⟨false, false, none⟩ -- 69 webhook.zernio
  ]
  groups := [
    ⟨false, [], [5, 13, 14, 15, 16, 17, 19, 21, 26, 45, 48, 65]⟩, -- 0 traveler
    ⟨false, [0], [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 18, 20, 22, 23, 24, 25, 27, 28, 29, 30, 31, 32, 33, 35, 36, 38, 39, 40, 41, 42, 43, 44, 46, 47, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64]⟩, -- 1 admin
    ⟨true, [], [6, 7, 8, 9, 10, 11, 12, 25, 27, 28, 29, 30, 31, 32, 33]⟩, -- 2 avenmaia
    ⟨false, [], [66]⟩, -- 3 webhook-polar
    ⟨false, [], [67, 68]⟩, -- 4 webhook-postmark
    ⟨false, [], [69]⟩, -- 5 webhook-zernio
    ⟨false, [], [34]⟩, -- 6 system-schedule
    ⟨false, [], [37]⟩ -- 7 system-accounts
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
    36893804806837887008, -- 0 traveler
    73786976140219383807, -- 1 admin
    17079214016, -- 2 avenmaia
    73786976294838206464, -- 3 webhook-polar
    442721857769029238784, -- 4 webhook-postmark
    590295810358705651712, -- 5 webhook-zernio
    17179869184, -- 6 system-schedule
    137438953472 -- 7 system-accounts
]

/-- How many capabilities are declared: indexes below this one. -/
def declared : Nat := 70

/-- What the TypeScript authorize allowed each principal kind: bit i for capability i. -/
def allowedByTypescript : List (Principal × Nat) := [
    (⟨some 0, false, none⟩, 73786976140219383807), -- 64 allowed: admin, person
    (⟨some 0, true, some 0⟩, 17079214016), -- 15 allowed: admin, agent avenMAIA
    (⟨some 0, true, none⟩, 73784133352905768959), -- 58 allowed: admin, agent Some Other Agent
    (⟨some 0, true, none⟩, 73784133352905768959), -- 58 allowed: admin, agent with no client
    (⟨some 1, false, none⟩, 36893804806837887008), -- 12 allowed: traveler, person
    (⟨some 1, true, some 0⟩, 0), -- 0 allowed: traveler, agent avenMAIA
    (⟨some 1, true, none⟩, 36893804806837887008), -- 12 allowed: traveler, agent Some Other Agent
    (⟨some 1, true, none⟩, 36893804806837887008), -- 12 allowed: traveler, agent with no client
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
