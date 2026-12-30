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
    ⟨false, false, none⟩, -- 26 engine.archive
    ⟨false, false, none⟩, -- 27 engine.branch
    ⟨false, false, none⟩, -- 28 engine.build
    ⟨false, false, none⟩, -- 29 engine.create
    ⟨false, false, none⟩, -- 30 engine.diff
    ⟨false, false, none⟩, -- 31 engine.docs
    ⟨false, false, none⟩, -- 32 engine.edit
    ⟨false, false, none⟩, -- 33 engine.history
    ⟨false, false, none⟩, -- 34 engine.load
    ⟨false, false, none⟩, -- 35 engine.merge
    ⟨false, false, none⟩, -- 36 engine.pack
    ⟨false, false, none⟩, -- 37 engine.read
    ⟨false, false, none⟩, -- 38 engine.rename
    ⟨false, false, none⟩, -- 39 engine.report
    ⟨false, false, none⟩, -- 40 engine.revert
    ⟨false, false, none⟩, -- 41 engine.runs
    ⟨false, false, none⟩, -- 42 engine.sound
    ⟨false, false, none⟩, -- 43 engine.unpack
    ⟨false, false, none⟩, -- 44 fal.make
    ⟨false, false, none⟩, -- 45 fal.models
    ⟨false, false, none⟩, -- 46 fal.quote
    ⟨false, false, none⟩, -- 47 fal.result
    ⟨false, false, none⟩, -- 48 fal.runs
    ⟨false, false, none⟩, -- 49 game.hello
    ⟨false, false, none⟩, -- 50 identity.create
    ⟨false, false, none⟩, -- 51 identity.get
    ⟨false, false, none⟩, -- 52 identity.link
    ⟨false, false, none⟩, -- 53 identity.list
    ⟨false, false, none⟩, -- 54 identity.merge
    ⟨false, false, none⟩, -- 55 identity.move
    ⟨false, false, none⟩, -- 56 identity.update
    ⟨false, false, none⟩, -- 57 job.actors
    ⟨false, false, none⟩, -- 58 league.nominate
    ⟨false, false, none⟩, -- 59 league.nominations
    ⟨false, false, none⟩, -- 60 league.add
    ⟨false, false, none⟩, -- 61 league.edit
    ⟨false, false, none⟩, -- 62 league.remove
    ⟨false, false, none⟩, -- 63 maia.chat
    ⟨false, false, none⟩, -- 64 maia.history
    ⟨false, false, none⟩, -- 65 mail.code
    ⟨false, false, none⟩, -- 66 mail.flows
    ⟨true, false, none⟩, -- 67 mail.get
    ⟨true, false, none⟩, -- 68 mail.list
    ⟨false, false, none⟩, -- 69 mcp.use
    ⟨false, false, none⟩, -- 70 members.list
    ⟨true, true, none⟩, -- 71 members.role_challenge
    ⟨true, true, none⟩, -- 72 members.set_role
    ⟨false, false, none⟩, -- 73 onboarding.invite
    ⟨false, false, none⟩, -- 74 onboarding.invite.self
    ⟨false, false, none⟩, -- 75 onboarding.invite.without_citizenship
    ⟨false, false, none⟩, -- 76 onboarding.status
    ⟨true, false, none⟩, -- 77 outside.unfenced
    ⟨false, false, none⟩, -- 78 storage.test_upload
    ⟨true, false, none⟩, -- 79 stories.approve
    ⟨false, false, none⟩, -- 80 stories.cancel
    ⟨false, false, none⟩, -- 81 stories.create_story
    ⟨false, false, none⟩, -- 82 stories.destinations
    ⟨false, false, none⟩, -- 83 stories.draft
    ⟨false, false, none⟩, -- 84 stories.drop
    ⟨false, false, none⟩, -- 85 stories.edit
    ⟨false, false, none⟩, -- 86 stories.publish
    ⟨false, false, none⟩, -- 87 stories.reconcile
    ⟨false, false, none⟩, -- 88 stories.reschedule
    ⟨false, false, none⟩, -- 89 stories.stories
    ⟨false, false, none⟩, -- 90 stories.story
    ⟨false, false, none⟩, -- 91 stories.submit
    ⟨false, false, none⟩, -- 92 stories.update_story
    ⟨false, false, none⟩, -- 93 village.join
    ⟨false, false, none⟩, -- 94 webhook.polar
    ⟨false, false, none⟩, -- 95 webhook.postmark
    ⟨false, false, none⟩, -- 96 webhook.postmark_inbound
    ⟨false, false, none⟩ -- 97 webhook.zernio
  ]
  groups := [
    ⟨false, [], [5, 13, 14, 15, 16, 17, 19, 21, 49, 58, 73, 76, 93]⟩, -- 0 traveler
    ⟨false, [0], [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 18, 20, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 50, 51, 52, 53, 54, 55, 56, 59, 60, 61, 62, 63, 64, 66, 67, 68, 69, 70, 71, 72, 74, 75, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92]⟩, -- 1 admin
    ⟨true, [], [6, 7, 8, 9, 10, 11, 12, 25, 50, 51, 52, 53, 54, 55, 56]⟩, -- 2 avenmaia
    ⟨false, [], [94]⟩, -- 3 webhook-polar
    ⟨false, [], [95, 96]⟩, -- 4 webhook-postmark
    ⟨false, [], [97]⟩, -- 5 webhook-zernio
    ⟨false, [], [57]⟩, -- 6 system-schedule
    ⟨false, [], [65]⟩ -- 7 system-accounts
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
    9903605317168527178914848800, -- 0 traveler
    19807040591528481062891028479, -- 1 admin
    142989288202575808, -- 2 avenmaia
    19807040628566084398385987584, -- 3 webhook-polar
    118842243771396506390315925504, -- 4 webhook-postmark
    158456325028528675187087900672, -- 5 webhook-zernio
    144115188075855872, -- 6 system-schedule
    36893488147419103232 -- 7 system-accounts
]

/-- How many capabilities are declared: indexes below this one. -/
def declared : Nat := 98

/-- What the TypeScript authorize allowed each principal kind: bit i for capability i. -/
def allowedByTypescript : List (Principal × Nat) := [
    (⟨some 0, false, none⟩, 19807040591528481062891028479), -- 92 allowed: admin, person
    (⟨some 0, true, some 0⟩, 142989288202575808), -- 15 allowed: admin, agent avenMAIA
    (⟨some 0, true, none⟩, 19806277486619639846159777791), -- 86 allowed: admin, agent Some Other Agent
    (⟨some 0, true, none⟩, 19806277486619639846159777791), -- 86 allowed: admin, agent with no client
    (⟨some 1, false, none⟩, 9903605317168527178914848800), -- 13 allowed: traveler, person
    (⟨some 1, true, some 0⟩, 0), -- 0 allowed: traveler, agent avenMAIA
    (⟨some 1, true, none⟩, 9903605317168527178914848800), -- 13 allowed: traveler, agent Some Other Agent
    (⟨some 1, true, none⟩, 9903605317168527178914848800), -- 13 allowed: traveler, agent with no client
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
