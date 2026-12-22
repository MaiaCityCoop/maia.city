import Ladder.AccessData
/-
I-349: who may do what (api/access/index.ts, `authorize`), modelled in Lean and proved.

The model reads the real api/access/capabilities.json and groups.json through
gates/proofs/lean/Ladder/AccessData.lean, which scripts/lean-access.ts writes from them. Names become numbers
there: a capability, a group, a role and an agent client are each an index into one list.

Proved for every access spec, whatever the files say:
- deny_undeclared, deny_by_default: a capability nobody declared is refused, and anything allowed
  is granted by a group the principal is in. Nothing is granted by default.
- agent_within_person: an agent is allowed only what its person's own groups grant, and never a
  human-only capability (G-207, G-216). person_within_role says the same of a person.
- people_only_never_agent: human-only and access-granting capabilities (I-305's grantsAccess) are
  never an agent's, whoever it acts for. no_role_nothing: a principal with no known role (a
  system principal, role 'system', in no group: api/principal.ts) is allowed nothing.
- client_restricted: a capability narrowed to named clients is only for an agent of one of them.

Proved of the real files (by the kernel, `decide +kernel`):
- includes_ordered: every group includes only groups listed before it, so the includes graph
  has no cycle, and fuel_enough: the closure (effective) is complete at its fuel.
- agrees_with_typescript: for every principal kind and every capability, the model's decision
  equals what the TypeScript authorize answered when the data file was written. A change to
  either side that breaks agreement breaks this proof; gates/access-proved.test.ts holds the data
  file equal to what the TypeScript answers now.
- client_groups_are_agent_groups: a group an agent client is given is marked agent, and no role
  puts a person in one.

Hash-locked (I-363): a proof gate (runner proof, spec.path this file) holds these bytes. The judge
writes the locked copy over the workspace and builds module Ladder.Access, so a PR cannot weaken a
statement; changing this file needs a new version of that gate. AccessSpec.lean holds only the
shapes, and AccessData.lean is generated and held by gates/access-proved.test.ts.

Left out on purpose: clientIs matches a client name as a case-insensitive prefix ('Claude Code'
also matches 'Claude Code (dev)'). Here a client is one of the names the files mention, or none.
-/
namespace Ladder.Access

/-- Membership by Nat.beq, which the kernel computes directly on numerals. -/
def mem (c : Nat) : List Nat → Bool
  | [] => false
  | x :: xs => Nat.beq x c || mem c xs

/-- The n-th element, structurally, so the kernel reduces it quickly. -/
def nth? {α : Type} : List α → Nat → Option α
  | [], _ => none
  | a :: _, 0 => some a
  | _ :: as, n + 1 => nth? as n

/-- Never for an agent: human-only, or it grants access (I-305). -/
def peopleOnly (c : Cap) : Bool := c.humanOnly || c.grantsAccess

/-- effective: what a group holds, its includes' too, with `fuel` levels of includes. -/
def effective (s : Spec) : Nat → Nat → List Nat
  | 0, _ => []
  | f + 1, g =>
    match nth? s.groups g with
    | none => []
    | some gr => gr.grants ++ (gr.includes.map (effective s f)).flatten

/-- One level per group is enough fuel when includes only point back (includes_ordered). -/
def closure (s : Spec) (g : Nat) : List Nat := effective s s.groups.length g

/-- Some group in `gs` holds `c`, where `has g c` says whether group `g` holds `c`. -/
def holdsBy (has : Nat → Nat → Bool) (gs : List Nat) (c : Nat) : Bool :=
  gs.any (fun g => has g c)

/-- What a group holds: its closure. -/
def has (s : Spec) (g c : Nat) : Bool := mem c (closure s g)

def holds (s : Spec) : List Nat → Nat → Bool := holdsBy (has s)

def roleGroups (s : Spec) : Option Nat → List Nat
  | none => []
  | some r => (nth? s.roles r).getD []

/-- An agent client named in groups.json has its own groups; any other principal its role's. -/
def groupsOf (s : Spec) (p : Principal) : List Nat :=
  match p.agent, p.client with
  | true, some k =>
    match nth? s.clients k with
    | some (some gs) => gs
    | _ => roleGroups s p.role
  | _, _ => roleGroups s p.role

def clientOk (p : Principal) : Option (List Nat) → Bool
  | none => true
  | some cs => p.agent && (match p.client with
    | some k => mem k cs
    | none => false)

/-- authorize over a given `has`; `authorize` uses the real one. -/
def authorizeBy (has : Nat → Nat → Bool) (s : Spec) (p : Principal) (c : Nat) : Bool :=
  match nth? s.caps c with
  | none => false
  | some spec =>
    !(p.agent && peopleOnly spec) && clientOk p spec.clients &&
      holdsBy has (groupsOf s p) c && (!p.agent || holdsBy has (roleGroups s p.role) c)

/-- authorize, as a yes or no. -/
def authorize (s : Spec) : Principal → Nat → Bool := authorizeBy (has s) s

/-! ## For every spec -/

theorem deny_undeclared (s : Spec) (p : Principal) (c : Nat) (h : nth? s.caps c = none) :
    authorize s p c = false := by
  simp [authorize, authorizeBy, h]

theorem deny_by_default (s : Spec) (p : Principal) (c : Nat) (h : authorize s p c = true) :
    (∃ spec, nth? s.caps c = some spec) ∧ holds s (groupsOf s p) c = true := by
  unfold authorize authorizeBy at h
  split at h
  · contradiction
  · rename_i spec hs
    simp only [Bool.and_eq_true] at h
    exact ⟨⟨spec, hs⟩, h.1.2⟩

theorem agent_within_person (s : Spec) (p : Principal) (c : Nat) (ha : p.agent = true)
    (h : authorize s p c = true) :
    holds s (roleGroups s p.role) c = true ∧
      ∃ spec, nth? s.caps c = some spec ∧ peopleOnly spec = false := by
  unfold authorize authorizeBy at h
  split at h
  · contradiction
  · rename_i spec hs
    simp only [Bool.and_eq_true, ha, Bool.true_and, Bool.not_eq_true', Bool.not_true,
      Bool.false_or] at h
    exact ⟨h.2, spec, hs, h.1.1.1⟩

theorem person_within_role (s : Spec) (p : Principal) (c : Nat) (ha : p.agent = false)
    (h : authorize s p c = true) : holds s (roleGroups s p.role) c = true := by
  have := (deny_by_default s p c h).2
  simpa [groupsOf, ha] using this

theorem people_only_never_agent (s : Spec) (p : Principal) (c : Nat) (spec : Cap)
    (ha : p.agent = true) (hs : nth? s.caps c = some spec)
    (hp : spec.humanOnly = true ∨ spec.grantsAccess = true) : authorize s p c = false := by
  have hpo : peopleOnly spec = true := by
    cases hp <;> simp [peopleOnly, *]
  simp [authorize, authorizeBy, hs, ha, hpo]

theorem no_role_nothing (s : Spec) (p : Principal) (c : Nat) (hr : p.role = none) :
    authorize s p c = false := by
  cases ha : p.agent
  · cases h : authorize s p c
    · rfl
    · have := person_within_role s p c ha h
      simp [hr, roleGroups, holds, holdsBy, has] at this
  · cases h : authorize s p c
    · rfl
    · have := (agent_within_person s p c ha h).1
      simp [hr, roleGroups, holds, holdsBy, has] at this

theorem client_restricted (s : Spec) (p : Principal) (c : Nat) (spec : Cap) (cs : List Nat)
    (hs : nth? s.caps c = some spec) (hc : spec.clients = some cs)
    (h : authorize s p c = true) : p.agent = true ∧ ∃ k, p.client = some k ∧ mem k cs = true := by
  simp only [authorize, authorizeBy, hs, hc, clientOk, Bool.and_eq_true] at h
  have hk := h.1.1.2
  refine ⟨hk.1, ?_⟩
  revert hk
  cases p.client with
  | none => simp
  | some k => intro hk; exact ⟨k, rfl, hk.2⟩

/-! ## Of the real files -/

/-- Every group's includes point only to groups listed before it: no cycle. -/
def ordered (s : Spec) : Bool :=
  (List.range s.groups.length).all fun i =>
    match nth? s.groups i with
    | none => false
    | some g => g.includes.all (· < i)

theorem includes_ordered : ordered spec = true := by decide +kernel

theorem fuel_enough :
    (List.range spec.groups.length).all
      (fun g => effective spec spec.groups.length g == effective spec (spec.groups.length + 1) g)
      = true := by
  decide +kernel

def agentGroups (s : Spec) (gs : List Nat) : Bool :=
  gs.all fun g => match nth? s.groups g with
    | some gr => gr.agent
    | none => false

theorem client_groups_are_agent_groups :
    spec.clients.all (fun o => match o with
      | some gs => agentGroups spec gs
      | none => true) = true ∧
    spec.roles.all (fun gs => gs.all fun g => match nth? spec.groups g with
      | some gr => !gr.agent
      | none => false) = true := by
  decide +kernel

theorem nth?_none {α : Type} (l : List α) (n : Nat) (h : l.length ≤ n) : nth? l n = none := by
  induction l generalizing n with
  | nil => rfl
  | cons a as ih =>
    cases n with
    | zero => simp at h
    | succ n => exact ih n (by simp at h; omega)

/-- What AccessData.lean says a group holds, as a bit mask; masks_checked proves it. -/
def written (g c : Nat) : Bool := ((nth? closureMasks g).getD 0).testBit c

theorem masks_checked :
    closureMasks.length = spec.groups.length ∧
      (List.range spec.groups.length).all (fun g =>
        (List.range declared).all fun c => has spec g c == written g c) = true := by
  decide +kernel

theorem has_written (g c : Nat) (hc : c < declared) : has spec g c = written g c := by
  have ⟨hl, ha⟩ := masks_checked
  by_cases hg : g < spec.groups.length
  · have := List.all_eq_true.mp (List.all_eq_true.mp ha g (List.mem_range.mpr hg)) c
      (List.mem_range.mpr hc)
    simpa using this
  · have hn := Nat.le_of_not_lt hg
    have h1 : nth? spec.groups g = none := nth?_none _ _ hn
    have h2 : nth? closureMasks g = none := nth?_none _ _ (hl ▸ hn)
    simp only [written, h2, Option.getD_none, Nat.zero_testBit, has, closure]
    cases h : spec.groups.length with
    | zero => rfl
    | succ m => simp [effective, h1, mem]

theorem authorizeBy_congr (h1 h2 : Nat → Nat → Bool) (s : Spec) (p : Principal) (c : Nat)
    (h : ∀ g, h1 g c = h2 g c) : authorizeBy h1 s p c = authorizeBy h2 s p c := by
  simp [authorizeBy, holdsBy, h]

/-- The kernel checks every decision on the masks, each a few numeral operations. -/
theorem agrees_on_masks :
    allowedByTypescript.all (fun r =>
      (List.range declared).all fun c => authorizeBy written spec r.1 c == r.2.testBit c) = true := by
  decide +kernel

/-- For every principal kind and declared capability, the model decides as the TypeScript did. -/
theorem agrees_with_typescript (r : Principal × Nat) (hr : r ∈ allowedByTypescript) (c : Nat)
    (hc : c < declared) : authorize spec r.1 c = r.2.testBit c := by
  have := List.all_eq_true.mp (List.all_eq_true.mp agrees_on_masks r hr) c (List.mem_range.mpr hc)
  rw [authorize, authorizeBy_congr _ written _ _ _ (fun g => has_written g c hc)]
  simpa using this

end Ladder.Access
