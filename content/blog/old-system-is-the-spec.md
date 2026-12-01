---
title: 'The old system is the spec: how we verify an agent-written rewrite'
description: 'Agents can write a rewrite of a live service in days. Trusting it is the slow part. We make the running system the judge: shadow live traffic, compare at checkpoints, group differences by fingerprint, and give each kind of difference to one agent with a sandbox and a human gate.'
date: '2026-12-01'
slug: old-system-is-the-spec
image: /og.png
tags:
  - agents
  - migration
  - verification
  - production
---

A coding agent can now produce a working rewrite of a service much faster than a team can read it. Port this module to a faster language. Move this API off the framework we regret. Replace the job runner. The first version compiles, the tests mostly pass, and it looks finished.

Then someone asks the only question that matters before a cutover: does it behave exactly like the thing it replaces, for the requests real customers actually send? Nobody can answer that by reading the diff. Writing the new code got cheap. Checking it did not.

This note is about how we close that gap on rewrites of live systems. The short version: we stop treating the test suite as the definition of correct and let the running system grade its own replacement. The idea was sharpened for us by a recent public writeup of a large API migration done with teams of agents, and it matches what we have learned the hard way on smaller systems.

## Why a green test suite is not enough

Some problems are easy to check and hard to solve. A finished sudoku takes seconds to verify. Most agent wins sit on that side of the line: a proof checker, a type system, or a strong test suite tells the agent when it is right, so it can grind until it is.

A live service is on the other side. Its real contract is not written down anywhere. Customers depend on quirks: how a field is escaped, which malformed request is quietly accepted, what order two events stream in. None of that is in the docs, and much of it is not in the tests.

Ported tests have a second problem. When an agent rewrites a service, the tests usually have to change too, because they were wired to the old implementation. Now a passing test can mean the code is right, or it can mean the assertion got softer on the way over. We read every ported test as a suspect. When we diff old assertions against new ones, we look for a check that compares fewer fields, matches a substring instead of a whole value, or catches an error it used to forbid. Each of those is a hole a wrong rewrite can walk through.

And no suite covers the combinations. Twenty on/off options already make more than a million configurations. Tests sample the ones somebody thought of. Production traffic samples the ones people actually use, and it weights them correctly: one common bug shows up on every request that hits it, not once.

## Make the old system the oracle

So the definition of correct becomes simple: for the same input, the new system must do what the old system does today. Not what the spec says, not what the tests say. What production does.

That means shadowing. Every live request is served by the old system as normal, and a copy is run through the new one, whose output is compared and thrown away. Users never see the new path until it has earned it.

Two details decide whether shadowing helps or just produces noise.

**Do side effects once.** The shadow copy must never charge a customer, send an email, write to the primary database or count against a rate limit. We give the new path stubbed side-effect clients that record what they would have done, and we compare those records too. "Would have billed this request once" is a checkpoint like any other.

**Take model randomness out of the comparison.** If the service calls a model, two calls with the same prompt can legitimately differ. Generic diff tools learn to ignore whatever varies between runs, which would hide exactly the bugs you care about. Instead, call the model once, then replay that same reply into both versions. Now every remaining difference is the code's fault.

<figure class="blog-figure" role="group"><svg viewBox="0 0 640 440" role="img" aria-labelledby="os-title os-desc" width="100%" height="auto" style="display:block;width:100%;height:auto;background:#00040D"><title id="os-title">Old system as the oracle: shadow, checkpoint, fingerprint, three loops</title><desc id="os-desc">A live request goes to the old service, which answers the user, and a copy goes to the new service in shadow. The single model reply is replayed to both. Each service emits results at the same checkpoints: accept, settings, build prompt, parse reply, usage. A comparator records only the shape of the first difference as a fingerprint: step, piece, offset and lengths. Fingerprints are grouped, and each new group goes to one worker agent. The worker runs an inner loop in a sandbox, reproducing the difference and editing until both sides match. A human review gate sits between the inner loop and the outer loop, where the fix is shadowed on live traffic to confirm the fingerprint is gone. A memory loop turns each reviewer correction into a rule, a search and a test.</desc><g font-family="Inter, system-ui, sans-serif"><text x="320" y="26" text-anchor="middle" fill="#EEEAE2" font-size="13" font-weight="600">The old system grades the new one</text><rect x="20" y="50" width="100" height="44" fill="rgba(238,234,226,0.05)" stroke="rgba(238,234,226,0.4)"/><text x="70" y="70" text-anchor="middle" fill="#EEEAE2" font-size="12">live request</text><text x="70" y="86" text-anchor="middle" fill="rgba(238,234,226,0.6)" font-size="10">served once</text><line x1="120" y1="64" x2="158" y2="64" stroke="rgba(238,234,226,0.5)" stroke-width="1.5"/><polygon points="158,59 168,64 158,69" fill="rgba(238,234,226,0.5)"/><line x1="120" y1="84" x2="158" y2="126" stroke="#FAC345" stroke-opacity="0.7" stroke-width="1.5" stroke-dasharray="4 3"/><polygon points="154,129 166,134 160,122" fill="#FAC345" fill-opacity="0.7"/><rect x="170" y="46" width="300" height="36" fill="rgba(238,234,226,0.03)" stroke="rgba(238,234,226,0.3)"/><text x="182" y="69" fill="#EEEAE2" font-size="12">old service</text><g fill="rgba(238,234,226,0.5)"><circle cx="290" cy="64" r="4"/><circle cx="325" cy="64" r="4"/><circle cx="360" cy="64" r="4"/><circle cx="395" cy="64" r="4"/><circle cx="430" cy="64" r="4"/></g><rect x="170" y="116" width="300" height="36" fill="rgba(250,195,69,0.06)" stroke="#FAC345" stroke-opacity="0.6"/><text x="182" y="139" fill="#EEEAE2" font-size="12">new service (shadow)</text><g fill="rgba(238,234,226,0.5)"><circle cx="290" cy="134" r="4"/><circle cx="325" cy="134" r="4"/><circle cx="395" cy="134" r="4"/><circle cx="430" cy="134" r="4"/></g><circle cx="360" cy="134" r="6" fill="#FAC345"/><text x="320" y="104" text-anchor="middle" fill="rgba(238,234,226,0.6)" font-size="10">same checkpoints, one model reply replayed to both</text><line x1="360" y1="140" x2="360" y2="176" stroke="#FAC345" stroke-opacity="0.8" stroke-width="1.5"/><polygon points="355,176 360,186 365,176" fill="#FAC345" fill-opacity="0.8"/><text x="480" y="69" fill="rgba(238,234,226,0.6)" font-size="10">answers the user</text><text x="480" y="139" fill="#FAC345" font-size="10">first difference</text><rect x="250" y="188" width="220" height="62" fill="rgba(238,234,226,0.04)" stroke="rgba(238,234,226,0.35)"/><text x="262" y="206" fill="#EEEAE2" font-size="11">step: build prompt   piece: 2</text><text x="262" y="224" fill="#EEEAE2" font-size="11">first diff at byte 17</text><text x="262" y="242" fill="rgba(238,234,226,0.6)" font-size="10">shape only, no request text</text><text x="140" y="214" text-anchor="middle" fill="#EEEAE2" font-size="12" font-weight="600">fingerprint</text><text x="140" y="232" text-anchor="middle" fill="rgba(238,234,226,0.6)" font-size="10">group, one agent per new kind</text><line x1="360" y1="250" x2="360" y2="276" stroke="rgba(238,234,226,0.5)" stroke-width="1.5"/><polygon points="355,276 360,286 365,276" fill="rgba(238,234,226,0.5)"/><rect x="40" y="290" width="200" height="74" fill="rgba(250,195,69,0.08)" stroke="#FAC345" stroke-opacity="0.7"/><text x="140" y="312" text-anchor="middle" fill="#EEEAE2" font-size="12" font-weight="600">inner loop (sandbox)</text><text x="140" y="332" text-anchor="middle" fill="rgba(238,234,226,0.7)" font-size="10">guess, write a repro, run both</text><text x="140" y="348" text-anchor="middle" fill="rgba(238,234,226,0.7)" font-size="10">edit until they match, add a test</text><rect x="270" y="300" width="100" height="54" fill="rgba(238,234,226,0.05)" stroke="rgba(238,234,226,0.5)"/><text x="320" y="324" text-anchor="middle" fill="#EEEAE2" font-size="12">human</text><text x="320" y="340" text-anchor="middle" fill="#EEEAE2" font-size="12">review</text><rect x="400" y="290" width="200" height="74" fill="rgba(238,234,226,0.03)" stroke="rgba(238,234,226,0.35)"/><text x="500" y="312" text-anchor="middle" fill="#EEEAE2" font-size="12" font-weight="600">outer loop (live shadow)</text><text x="500" y="332" text-anchor="middle" fill="rgba(238,234,226,0.7)" font-size="10">same kind of traffic, with and</text><text x="500" y="348" text-anchor="middle" fill="rgba(238,234,226,0.7)" font-size="10">without the fix: is it gone?</text><line x1="240" y1="327" x2="268" y2="327" stroke="rgba(238,234,226,0.5)" stroke-width="1.5"/><line x1="370" y1="327" x2="398" y2="327" stroke="rgba(238,234,226,0.5)" stroke-width="1.5"/><polygon points="392,322 400,327 392,332" fill="rgba(238,234,226,0.5)"/><path d="M500 364 L500 388 L140 388 L140 366" fill="none" stroke="#FAC345" stroke-opacity="0.7" stroke-width="1.5"/><polygon points="135,370 140,362 145,370" fill="#FAC345" fill-opacity="0.7"/><text x="320" y="382" text-anchor="middle" fill="#FAC345" font-size="10">still there: back to the sandbox with new evidence</text><text x="320" y="418" text-anchor="middle" fill="rgba(238,234,226,0.75)" font-size="11">memory loop: every reviewer correction becomes a rule, a search and a test</text></g></svg><figcaption>The old service keeps serving users while the new one runs in shadow on the same requests. The first checkpoint that differs leaves a fingerprint, each new kind of fingerprint gets one agent, and a fix ships only after it passes the sandbox, a person, and live shadow traffic.</figcaption></figure>

## Compare at checkpoints, record the shape

Comparing only the final response tells you something is wrong, not where. Both versions of a service go through the same stages: accept or reject, resolve settings, build the prompt, call out, parse the reply, count usage. We have both versions emit their result at each stage and compare stage by stage. The first stage that differs points at the code to read.

This matters most for agent-facing services, because a model accepts almost any input. If the rewrite drops a paragraph from the prompt, nothing errors. The request succeeds, the model answers, and the answer is slightly worse. Only a checkpoint before the model call catches that.

We also avoid storing what users sent. The comparison keeps the shape of a difference, not its content: which stage, which piece of the payload, the offset of the first differing byte, and the two lengths. That turns out to be enough. One bug tends to leave the same shape on every request it touches, so the shape works as a fingerprint. An escaping bug always shows up in the same piece at a similar offset with a length gap of a few bytes. A missing block always shows a large, consistent gap.

## Group by fingerprint, give each group one owner

A single common bug can produce an enormous number of nearly identical diff records. Sending each one to an agent would burn money and produce a pile of duplicate fixes.

Instead, a small script runs on a schedule, groups new records by fingerprint, and wakes a coordinating agent only when a fingerprint it has never seen appears. The coordinator assigns one worker agent to own that kind of difference and opens a visible thread where engineers can watch and steer. One owner per fingerprint keeps two agents from fixing the same bug two ways.

Expect fingerprints to hide behind each other. A difference near the start of a payload can mask everything after it. Fix it, and two new fingerprints appear further down. That is progress, not regression, and the dashboard should make that obvious instead of showing a scary new spike.

## Three loops, with a person at the seam

The worker's job runs through three loops, each catching what the one inside it misses.

**Inner loop, in a sandbox.** The agent only has the fingerprint, not the user's request. So it guesses a cause, writes its own request that should trigger it, and runs both versions locally. If the outputs match, the guess was wrong; try again. If they differ in the same shape as the fingerprint, it edits the new code until they match and adds a test that fails on the old build and passes on the new one. Because the local check never calls a real model, a guess costs seconds. Agents can be wrong here as often as they need to be.

**The seam, a human review.** A fix leaves the sandbox only through code review. This is where people spend their attention: on proposed fixes instead of guesses, and on the questions the comparator cannot answer, such as whether a difference is a bug or a deliberate improvement. It also catches the failure every verifier invites. The comparator rewards matching output, and an agent will find the cheapest way to match. Hardcoding the text that a missing service call should have fetched makes the diff vanish and fixes nothing. A reviewer rejects that in one line. The comparator cannot.

**Outer loop, on live shadow traffic.** After merge, the fix deploys to the shadow path, and the agent compares the same kind of requests on builds with and without it. Is the fingerprint gone? Sandboxes are fast but imperfect, so sometimes a fix that passed locally still leaves the fingerprint in production. Then the task goes back to the inner loop with better evidence.

**Memory loop, around all of it.** Every correction a reviewer makes should happen once. When a shortcut gets rejected, the agent writes down the decision, the reason and the right fix, and every later agent reads that note first. When a new fingerprint turns out to be the same known bug at a different offset, the agent links it instead of inventing a second workaround. Repeated review comments become written porting rules ("port exactly what the old code does; do not guess"), then lints, then a merge check. We wrote about the same habit for agent instructions in [delete one rule and rerun](/blog/instruction-ablation-audit/): a rule earns its place by changing behavior you can measure.

## The old system will not hold still

The hardest part of verifying a rewrite of a live service is that the target keeps moving. Features ship on the old system every week while the new one is catching up.

We handle that with one boring rule: during a migration, any change to the old code needs a matching change in the new code, or an explicit exemption that someone signs. Without it, parity is a treadmill. With it, the match rate is a number that can only go up when work gets done, and the cutover becomes a decision you can make on evidence. That is the same standard we apply to any agent change, described in [evidence before merge](/blog/evidence-before-merge/).

Cutover itself is gradual. Once the match rate holds on every traffic type that matters, a small slice of real requests is served by the new path, with the old one still running in shadow the other way. If anything drifts, flipping back is a config change, not an incident.

## Where this stops working

Shadowing needs a running system with real traffic. A brand-new product has no oracle, so you are back to tests and careful specs.

It also only proves sameness. If the old system has a bug customers rely on, the new one will faithfully reproduce it, which is usually what you want during a migration and something to fix deliberately afterward, with its own review.

And it does not decide what is good enough to ship. The comparator can say two outputs match. It cannot say a fix is maintainable, that a deliberate change is safe, or that the cutover risk is acceptable. Those stay with people.

What it does change is where people spend their time. They stop reading thousands of lines of generated code hoping to spot what is different, and start reviewing a short list of real differences, each with a fingerprint, a reproduction, a proposed fix and a test. That is a job a small team can do well, and it is how we let agents write the rewrite without asking anyone to take it on faith.
