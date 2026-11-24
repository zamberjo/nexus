# Heligrafics PR Review Checklist

A checklist of the correction patterns that come up most often in code review across heligrafics projects, organized by how consistently they show up and how much impact they have. Use it as the standard to hold any new PR against, regardless of which repo it's in.

## Tier 1 — Blocking

### 1. Respect layer boundaries (hexagonal / DDD / clean architecture)
Why it matters: layered architecture is a non-negotiable pillar in these codebases; breaking it creates debt that's hard to unwind later.
What to look for: domain entities returning a `QuerySet`/persistence object instead of a pure entity; controllers containing business logic or direct HTTP calls; DTOs mixed with entities or presenters; frontend hooks calling APIs directly instead of going through use-cases/repositories; services taking on controller responsibilities (request parsing, infra orchestration); domain → infrastructure imports; a port depending on a repository (another port); infrastructure concerns (a lock built on a runtime primitive, a filesystem path, an HTTP client) placed inside `domain/`; a domain-format transformer for one bounded context leaking into another context's repository instead of living in its own infrastructure layer.
Also watch for the OOP counterpart of this: business rules or multi-step behavior with real state/lifecycle (a controller for a map, a reconnect/retry loop, anything with mount/unmount semantics) implemented as scattered functions, closures, or a hook doing too much, instead of encapsulated in a class or service with a clear name. The same logic duplicated near-verbatim in two "sibling" places (two policies, two controls, two adapters) is a layer-boundary smell too — it means the shared rule was never actually extracted.
Typical phrasing: "This shouldn't live in X, it belongs in Y." / "A port depending on a Repository, which is itself a port, isn't allowed." / "Why is this a function and not a class?"

### 2. Justify every abstraction, dependency, or config before it's accepted
Why it matters: this is the counterweight to #1 — encapsulation is good until it's used to justify complexity nobody needs. Every new field, cache, wrapper, type, or config option is a maintenance surface; it should exist because something concrete requires it, not "in case." This is the single highest-frequency finding in the source data by a wide margin, and also the easiest one to skip past — it rarely "jumps out" the way a bug does, because the code in question usually works fine. It has to be actively asked, function by function and class by class, not left to surface on its own.
What to look for: a private helper or wrapper function that isn't clearly earning its own existence; a cache, deep copy, or extra field that isn't tied to an observable need; two near-identical config objects/classes with no explained reason to be separate; new tooling/config/dependencies added without a stated reason; documentation that duplicates detail already maintained elsewhere instead of linking to it; a function extracted to "be clean" that's now the only caller of a one-line private method.
Typical phrasing: "Do we actually need this?" / "Is this function/cache/config actually necessary?" / "Careful with one-line abstractions — that's how you end up with a team of buttons, another of spinners, and another of navs."

### 3. Specific, narrow-scoped exceptions — never a bare `Exception`, and know which errors should propagate
Why it matters: catching/re-raising broad exceptions hides real bugs and makes production debugging harder. But narrowing the catch isn't enough on its own — the team draws an explicit line between errors that are part of the domain (should become a typed `Failure`/`Result`) and errors that mean the environment itself is broken (bad config, no filesystem permissions, a dependency unreachable) which should be allowed to propagate and crash loudly rather than get swallowed as a "business" failure.
What to look for: `except Exception` (or equivalent catch-all), a `try` wrapping an entire method/block instead of just the line that can fail, `unwrap()` with no handling of the failure case, no logging on catch, a runtime/environment error (permissions, disk, network config) caught and converted into a domain error as if it were an expected, recoverable outcome.
Typical phrasing: "Exception is too generic — if something unexpected happens, how will you know?" / "A permissions error isn't a business error, it's a runtime error — let it propagate so it gets noticed, don't convert it into a domain failure as if it were expected."

### 4. Semantic naming — the name should communicate intent without needing a comment
Why it matters: naming is treated as part of the design contract; if a reviewer can't infer the purpose from the name, that blocks the PR until it's renamed. A misleading name — one that survived a refactor and no longer matches what the code does — is treated as a bug, not a nitpick.
What to look for: generic names (`Card`, `Item`, `Full`, `data`, `Impl`), numeric variables without a unit (`length_in_km`, not `length`), a name whose implementation clearly does more (or something different) than the name promises, a name that's technically accurate but doesn't reflect the domain concept it represents.

### 5. Self-explanatory code, no redundant comments; comments (when present) in English
Why it matters: a comment is treated as a symptom of poor naming/design, not as valid documentation on its own — the standing rule is that if you feel the need to explain what the code does, the code should change instead. The one exception the team consistently makes is a comment that captures a non-obvious *why*: a concurrency invariant, a workaround, a constraint that isn't visible from reading the code itself.
What to look for: comments that just repeat what the method/variable name already says; docstrings on private/self-evident methods; comments written in a language other than English inside the code. Conversely, don't flag a comment that explains a genuinely non-obvious reason (a lock's purpose, why an order of operations matters) — that kind is explicitly welcome.

## Tier 2 — Recurring, with clear impact

### 6. Favor typed structures (Value Objects, dataclasses, Enums) over loose primitives and tuples
Why it matters: a `tuple`, raw `dict`, or bare `str`/`bool` that's actually carrying a business concept lets invalid states exist that a real type would rule out at construction time, and it pushes business logic out into whoever's holding the primitive instead of keeping it on the concept itself.
What to look for: a function returning a `tuple` of two related values instead of a small dataclass/named tuple; a boolean or string flag standing in for what's really a closed set of states (should be an `Enum`/`Literal`); a chain of primitive parameters to a constructor/use-case that could be one Value Object; business rules that should attach to an entity's own class instead of a bag of primitives passed around. In Python specifically: a class whose `__init__` only assigns attributes (no logic) that isn't a `@dataclass(slots=True, frozen=True)`; an interface/duck-typed contract implemented as an ABC with `@abstractmethod` where a `typing.Protocol` would do (and doesn't need `@abstractmethod` at all); a value computed once and reused that isn't a `@cached_property`; a chain of `if`/`isinstance` branching on a type or enum that reads more clearly as `match`/`case`.

### 7. Factories/Builders as the single point of construction and validation
Why it matters: when an entity or Value Object has real construction rules (required combinations of fields, derived values, format conversion), a factory or builder is what prevents every call site from re-deriving those rules — and re-getting them slightly wrong — on its own.
What to look for: entity construction repeated inline in multiple places instead of going through one factory/builder; a use-case or controller doing validation that belongs to the entity's own construction step; growing "create" logic with more and more parameters that would be cleaner as `Builder.from(x).with_y().build()`.

### 8. Multi-tenant isolation / ownership scoping
Why it matters: in multi-client software, a missed scoping check leaks data between clients or accounts that should never see each other's data.
What to look for: any query/mutation on a resource without an explicit filter by the authenticated actor's tenant/company/contract; endpoints that let a resource be reassigned to a different owner without an access check on the destination; a credential or token passed between layers instead of the already-resolved user/principal; authorization logic that defaults to "allow" when a state is unknown instead of failing closed.

### 9. N+1 queries and redundant work in loops/renders
Why it matters: this stops scaling the moment data volume grows — a batch query replaced by a per-item loop, or a constant recomputed on every render/iteration, works fine in a demo and falls over in production.
What to look for: API/DB calls inside loops over collections; constants or objects defined inside a component/function body (or recomputed every loop tick) that should live at module scope or be precomputed once; inconsistent cache invalidation (e.g. a "Refresh" action that invalidates one query but leaves a related one stale).

### 10. Consistent Result/Option pattern (map vs. bind, avoid unwrap, Null Object instead of exceptions)
Why it matters: predictable error composition depends on using the pattern correctly and consistently everywhere.
What to look for: `.map()` used where the operation can fail (should be `.bind()`/chaining or equivalent); `unwrap()`/direct value access without checking success/failure first; repositories that raise exceptions for "not found" instead of returning a Null Object or empty Option; a function's declared return type (`X | None`) that doesn't match what it actually returns (a sentinel/Null Object instead of a real `None`); `==`/`!=` used to compare against a sentinel or singleton instead of `is`; a falsy-coalescing idiom (`x or []`) used where the real intent is "if this specific thing is unset," which silently also matches legitimate empty/zero/false values — prefer an explicit `if x is None`.

### 11. PR scope — one thing at a time
Why it matters: mixed-scope PRs slow down review and hide risk; a good finding that's out of scope for this PR is still worth deferring rather than blocking on — but "defer" means it gets a tracked issue/task, not just a comment that quietly disappears.
What to look for: PRs that touch unrelated concerns at once (e.g. tooling/config changes bundled with a feature, an unrelated rewrite hidden inside a small fix); a PR title/description that doesn't match what the diff actually does; a deferred finding with no follow-up task created for it.

### 12. Tests that verify the real effect, not just a status code
Why it matters: a test that only checks a success response won't catch that the underlying write, side effect, or state change never actually happened.
What to look for: end-to-end tests that don't verify the resulting state; mocking in end-to-end tests (defeats their purpose); tests that fabricate new data instead of reusing existing fixtures; a bug fix with no test covering the exact scenario it fixes; for anything with two directions/states (a toggle, a transition), a test that only exercises one direction.

### 13. Project-alias imports, not relative paths
Why it matters: maintainability when files get moved during refactors.
What to look for: long relative imports (`../../../`) where a configured alias or path mapping already exists.

## Tier 3 — Occasional, but backed by an explicit rule (worth flagging when it appears)

- **Debug leftovers**: stray `console.log`/`console.debug`/print statements left in before merge.
- **Secrets/config via environment variables**, never hardcoded or committed in a root-level `.env`; access/permission grants (service accounts, IAM roles) go through the team responsible for them, not created ad-hoc from application code.
- **Functional parity when copying/forking a base component** — don't create a trimmed-down copy that silently drifts from the original over time.
- **Resolve every review comment before merging** — don't let unresolved feedback slip through; check what an automated reviewer (bot) already flagged before adding redundant human feedback on the same lines.
- **Consistency with the pattern already established elsewhere in the codebase** — if a bug in a shared pattern was found and fixed once, check it wasn't left unfixed in other places using the same pattern; reuse a convention already established in a reference repo/service instead of reinventing it.
- **Magic numbers** should be named constants.
- **Exact dependency versions** — avoid unpinned ranges (`^`/`~`) and unexplained lockfile diffs.
- **`async`/coroutines only where there's real I/O to await** — an `async def` with no actual asynchronous work inside is a smell, not a default.
- **Module-level side effects hurt testability** — code that runs (settings instantiated, a client constructed) as soon as a file is imported is hard to substitute in tests; prefer lazy/constructor-time instantiation.
- **No open-ended TODOs** — a deferred piece of work should become a tracked task, not a comment that lingers indefinitely.
- **Don't hand-edit database migrations** that have already been created/applied elsewhere.
- **Dockerfile layer ordering for cache efficiency**: copy the dependency manifest (`pyproject.toml`/`package.json`/lockfile) and install dependencies *before* copying the rest of the source, so code-only changes don't invalidate the dependency-install layer; don't copy a local virtualenv/`node_modules` into the image, let the package manager build it fresh inside; prefer a multi-stage build (a slim runtime stage copying only build artifacts from a build stage) over one fat image.
- **Flag operations with real-world cost or irreversibility implications explicitly** (e.g. cloud storage tier transitions with early-access penalties, anything with a billing surprise attached) — this warrants a blocking comment with the concrete number/consequence, not a passing mention.

## Reviewing tone

- Direct and concrete. Point at the exact line and state the problem plainly, not vaguely.
- Favor a short Socratic question when it clarifies the concern faster than a statement: "What happens if the data is incomplete?", "Why is this a function and not a class?", "Do we actually need this?"
- When proposing a fix for anything non-trivial, sketch the concrete replacement (a short code snippet, a renamed signature) rather than only describing the problem in prose — the goal is to leave the author with something directly actionable.
- Justify a rule by pointing to a past incident or an established convention ("we found a bug in this exact pattern before — check whether other places using it have the same issue") rather than personal preference.
- If a finding is valid but out of scope for this PR, say so and suggest deferring it (as a tracked follow-up, not a comment that gets lost) instead of blocking the merge on it.
- Calibrate strictness to the code's blast radius: be exhaustive on new/core/from-scratch code and on anything touching security, money, or cross-tenant data; be visibly more lenient on legacy code that's already known to be imperfect, and say so explicitly when approving despite a lingering concern rather than silently letting it through.
- Acknowledge good decisions specifically when you see them, not just problems — a short, genuine "this is a clean way to do this" is part of the standard, not filler.
- If approving under time pressure despite an open concern, say that explicitly rather than silently approving — flag the trade-off, don't hide it.
