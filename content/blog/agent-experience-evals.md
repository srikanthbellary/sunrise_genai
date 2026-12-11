---
title: 'Your newest user is a coding agent: how we test whether it can use what we ship'
description: 'More and more of the people calling our APIs and reading our docs are coding agents working for someone. Unit tests do not tell you whether an agent reaches for the right call. Here is how we run agent experience evals at Sunrise: one real task, a pinned agent profile, repeated runs, a chained grade, and one change at a time.'
date: '2026-12-11'
slug: agent-experience-evals
image: /og.png
tags:
  - agents
  - evals
  - developer-experience
  - production
---

A developer asks their coding agent to add a feature that uses your API. The agent skims your docs, finds a sample from two versions ago, copies the old call, and gets an error. It tries a second guess. Then a third. The developer sees a red build and a long transcript, and the conclusion they draw is about your product, not about the agent.

That is a support ticket nobody files. It just quietly costs you a customer.

Anything a coding agent touches is now part of the product: the README, the SDK samples, the tool descriptions on an MCP server, the rules file in the repo, and the exact wording of every error message. Most teams test the code behind those surfaces carefully. Very few test whether an agent that has never seen them can find the right path through them.

We started doing that on purpose this year, and the tooling around it is getting serious. Microsoft recently open-sourced Scope, a research-preview harness that drives existing coding agents through the same task again and again and grades each run. You do not need that exact tool to adopt the method. This note is how we run these evals at Sunrise, what we grade, and what we have learned not to trust.

## Why ordinary tests miss it

A unit test answers one question: given the right call, does the code do the right thing? It says nothing about whether a newcomer will make the right call.

People used to cover that gap with usability sessions. You watched someone new try the API, noted where they got lost, and fixed the docs. Coding agents are now a large share of those newcomers, and they get lost in their own ways. They trust the first sample they find. They read error messages literally. They will happily use a deprecated parameter if it is still on the page, and they do not ask a colleague.

The good news is that, unlike a human usability session, an agent session can be repeated as many times as you like at low cost, with the same starting point. That makes it testable.

## Step one: pick a task that matters

We do not start with a benchmark. We start with the one or two jobs a real customer most often hands to an agent. For a data API that might be "page through all records updated since yesterday and write them to a file." For an internal tool it might be "add a new field to the form and make sure it is saved."

The task is written the way a user would type it, in a sentence or two. It does not hint at the right function. If the task needs a hint to pass, the hint belongs in the docs, and that is a finding.

## Step two: pin the profile

An agent's behavior depends on far more than the model. So every eval run records a profile: which agent and which version of it, which model, which skills or rules files are loaded, which tool servers are connected, and which version of our docs and SDK it can see.

The profile is versioned like code. When a run changes, we want to be able to say whether the agent changed, the model changed, or our surface changed. Without the profile, a better score next week could mean any of the three, and we would be fooling ourselves.

Each run starts in a fresh container built from the same image, with dependencies already baked in. Nothing leaks from the last attempt.

<figure class="blog-figure" role="group"><svg viewBox="0 0 640 440" role="img" aria-labelledby="ax-title ax-desc" width="100%" height="auto" style="display:block;width:100%;height:auto;background:#00040D"><title id="ax-title">An agent experience eval: one task, a pinned profile, repeated runs, a chained grade, one change at a time</title><desc id="ax-desc">On the left, a pinned profile lists the agent, model, agent version, skills, tools and the surface under test, such as docs, a sample, a tool description or an error message. One real task runs several times in fresh containers. Each run goes through a chained grade: build, then run, then a feature test, and only then a judge model scores the remaining criteria. If the build fails, the later checks are skipped and the run is marked as failing at build. On the right, a grid shows each run as a row of pass and fail marks, so you can see where runs fail and whether they agree. When runs disagree, a person reads the logs. Below, a loop shows the team changing one surface, then running the same task the same number of times again and comparing the two grids.</desc><g font-family="Inter, system-ui, sans-serif"><text x="320" y="26" text-anchor="middle" fill="#EEEAE2" font-size="13" font-weight="600">Same task, same profile, many runs. Change one thing. Run it again.</text><rect x="16" y="52" width="150" height="176" fill="rgba(238,234,226,0.05)" stroke="rgba(238,234,226,0.45)"/><text x="91" y="74" text-anchor="middle" fill="#EEEAE2" font-size="11" font-weight="600">pinned profile</text><text x="28" y="98" fill="rgba(238,234,226,0.7)" font-size="9.5">agent + version</text><text x="28" y="116" fill="rgba(238,234,226,0.7)" font-size="9.5">model</text><text x="28" y="134" fill="rgba(238,234,226,0.7)" font-size="9.5">skills, rules file</text><text x="28" y="152" fill="rgba(238,234,226,0.7)" font-size="9.5">tools and servers</text><line x1="28" y1="164" x2="154" y2="164" stroke="rgba(238,234,226,0.2)"/><text x="28" y="184" fill="#FAC345" font-size="9.5">surface under test:</text><text x="28" y="200" fill="#FAC345" font-size="9.5">docs, sample, tool</text><text x="28" y="216" fill="#FAC345" font-size="9.5">text, error message</text><line x1="166" y1="140" x2="182" y2="140" stroke="rgba(238,234,226,0.5)" stroke-width="1.5"/><polygon points="181,136 186,140 181,144" fill="rgba(238,234,226,0.5)"/><text x="300" y="58" text-anchor="middle" fill="rgba(238,234,226,0.6)" font-size="9.5">one task, fresh container per run</text><g><rect x="188" y="68" width="66" height="38" fill="rgba(238,234,226,0.05)" stroke="rgba(238,234,226,0.45)"/><text x="221" y="91" text-anchor="middle" fill="#EEEAE2" font-size="10">build</text><line x1="254" y1="87" x2="262" y2="87" stroke="rgba(238,234,226,0.5)" stroke-width="1.5"/><rect x="262" y="68" width="66" height="38" fill="rgba(238,234,226,0.05)" stroke="rgba(238,234,226,0.45)"/><text x="295" y="91" text-anchor="middle" fill="#EEEAE2" font-size="10">run</text><line x1="328" y1="87" x2="336" y2="87" stroke="rgba(238,234,226,0.5)" stroke-width="1.5"/><rect x="336" y="68" width="66" height="38" fill="rgba(238,234,226,0.05)" stroke="rgba(238,234,226,0.45)"/><text x="369" y="85" text-anchor="middle" fill="#EEEAE2" font-size="10">feature</text><text x="369" y="98" text-anchor="middle" fill="#EEEAE2" font-size="10">test</text><line x1="402" y1="87" x2="410" y2="87" stroke="rgba(238,234,226,0.5)" stroke-width="1.5"/><rect x="410" y="68" width="66" height="38" fill="rgba(250,195,69,0.08)" stroke="#FAC345"/><text x="443" y="85" text-anchor="middle" fill="#EEEAE2" font-size="10">judge</text><text x="443" y="98" text-anchor="middle" fill="rgba(238,234,226,0.6)" font-size="8.5">the rest</text></g><text x="332" y="128" text-anchor="middle" fill="#FAC345" font-size="9.5">each check runs only if the one before it passed</text><g><rect x="188" y="146" width="66" height="30" fill="rgba(238,234,226,0.03)" stroke="#E06C5A" stroke-opacity="0.8"/><text x="221" y="165" text-anchor="middle" fill="#E06C5A" font-size="9.5">build fails</text><rect x="262" y="146" width="214" height="30" fill="none" stroke="rgba(238,234,226,0.25)" stroke-dasharray="4 4"/><text x="369" y="165" text-anchor="middle" fill="rgba(238,234,226,0.5)" font-size="9.5">skipped, run marked "failed at build"</text></g><text x="332" y="204" text-anchor="middle" fill="rgba(238,234,226,0.6)" font-size="9.5">a judge never grades code that never ran</text><line x1="476" y1="140" x2="492" y2="140" stroke="rgba(238,234,226,0.5)" stroke-width="1.5"/><polygon points="491,136 496,140 491,144" fill="rgba(238,234,226,0.5)"/><rect x="498" y="52" width="128" height="176" fill="rgba(238,234,226,0.05)" stroke="rgba(238,234,226,0.45)"/><text x="562" y="74" text-anchor="middle" fill="#EEEAE2" font-size="11" font-weight="600">runs grid</text><text x="540" y="92" text-anchor="middle" fill="rgba(238,234,226,0.55)" font-size="8">B</text><text x="560" y="92" text-anchor="middle" fill="rgba(238,234,226,0.55)" font-size="8">R</text><text x="580" y="92" text-anchor="middle" fill="rgba(238,234,226,0.55)" font-size="8">F</text><text x="600" y="92" text-anchor="middle" fill="rgba(238,234,226,0.55)" font-size="8">J</text><text x="514" y="110" fill="rgba(238,234,226,0.6)" font-size="8.5">run 1</text><circle cx="540" cy="107" r="5" fill="#7FC98F"/><circle cx="560" cy="107" r="5" fill="#7FC98F"/><circle cx="580" cy="107" r="5" fill="#7FC98F"/><circle cx="600" cy="107" r="5" fill="#7FC98F"/><text x="514" y="132" fill="rgba(238,234,226,0.6)" font-size="8.5">run 2</text><circle cx="540" cy="129" r="5" fill="#7FC98F"/><circle cx="560" cy="129" r="5" fill="#7FC98F"/><circle cx="580" cy="129" r="5" fill="#E06C5A"/><circle cx="600" cy="129" r="5" fill="none" stroke="rgba(238,234,226,0.25)"/><text x="514" y="154" fill="rgba(238,234,226,0.6)" font-size="8.5">run 3</text><circle cx="540" cy="151" r="5" fill="#7FC98F"/><circle cx="560" cy="151" r="5" fill="#7FC98F"/><circle cx="580" cy="151" r="5" fill="#7FC98F"/><circle cx="600" cy="151" r="5" fill="#7FC98F"/><text x="514" y="176" fill="rgba(238,234,226,0.6)" font-size="8.5">run 4</text><circle cx="540" cy="173" r="5" fill="#E06C5A"/><circle cx="560" cy="173" r="5" fill="none" stroke="rgba(238,234,226,0.25)"/><circle cx="580" cy="173" r="5" fill="none" stroke="rgba(238,234,226,0.25)"/><circle cx="600" cy="173" r="5" fill="none" stroke="rgba(238,234,226,0.25)"/><text x="514" y="198" fill="rgba(238,234,226,0.6)" font-size="8.5">run 5</text><circle cx="540" cy="195" r="5" fill="#7FC98F"/><circle cx="560" cy="195" r="5" fill="#7FC98F"/><circle cx="580" cy="195" r="5" fill="#E06C5A"/><circle cx="600" cy="195" r="5" fill="none" stroke="rgba(238,234,226,0.25)"/><text x="562" y="218" text-anchor="middle" fill="#FAC345" font-size="8.5">runs disagree: read logs</text><path d="M562 228 L562 300 L91 300 L91 228" fill="none" stroke="#FAC345" stroke-opacity="0.7" stroke-width="1.3" stroke-dasharray="5 4"/><polygon points="87,234 91,226 95,234" fill="#FAC345" fill-opacity="0.8"/><rect x="196" y="282" width="250" height="36" fill="#00040D" stroke="#FAC345" stroke-opacity="0.6"/><text x="321" y="305" text-anchor="middle" fill="#EEEAE2" font-size="10.5">change ONE surface, rerun the same task</text><g><rect x="60" y="340" width="230" height="74" fill="rgba(238,234,226,0.03)" stroke="rgba(238,234,226,0.3)"/><text x="175" y="360" text-anchor="middle" fill="#EEEAE2" font-size="10" font-weight="600">what usually changes</text><text x="76" y="380" fill="rgba(238,234,226,0.7)" font-size="9.5">the one doc page the agent read first</text><text x="76" y="396" fill="rgba(238,234,226,0.7)" font-size="9.5">a sample that still shows the old call</text><text x="76" y="412" fill="rgba(238,234,226,0.7)" font-size="9.5">an error that does not name the fix</text></g><g><rect x="350" y="340" width="230" height="74" fill="rgba(238,234,226,0.03)" stroke="rgba(238,234,226,0.3)"/><text x="465" y="360" text-anchor="middle" fill="#EEEAE2" font-size="10" font-weight="600">what we compare</text><text x="366" y="380" fill="rgba(238,234,226,0.7)" font-size="9.5">where runs fail, before vs after</text><text x="366" y="396" fill="rgba(238,234,226,0.7)" font-size="9.5">how often runs agree</text><text x="366" y="412" fill="rgba(238,234,226,0.7)" font-size="9.5">the logs behind every judge pass</text></g></g></svg><figcaption>One task, a pinned agent profile, several runs in fresh containers. The grade is a chain, so a judge only scores code that built, ran and passed its feature test. When runs disagree, a person reads the logs. Then we change one surface and run the same task again.</figcaption></figure>

## Step three: grade as a chain

A run is graded in order, and each check only runs if the one before it passed.

**Build.** Does the agent's change compile or install cleanly?

**Run.** Does it start without crashing?

**Feature test.** Does the thing the user asked for actually work? This is a real test we wrote for the task, not something the agent wrote for itself.

**Judge.** Only now does a judge model score the softer criteria: did it use the current API rather than the deprecated one, did it handle the error case, did it leave the code readable, did it avoid inventing parameters.

The order matters more than it looks. If you let a judge model score every run, it will sometimes give a decent grade to code that never compiled, because the code reads well. Chaining the checks means the judge only ever looks at work that passed the hard checks. It also tells you where a run failed. "Failed at build" and "passed everything but used the old pagination call" point at very different fixes.

## Step four: run it more than once

The same agent, with the same profile, on the same task, does not do the same thing every time. Anyone who has watched agents for a week knows this, and the people who build these harnesses say it plainly too: a repeatable configuration does not guarantee repeatable behavior.

So we never read a single run. We run each task several times and look at the grid. Two things matter.

First, where the failures land. If most failing runs die at the feature test, the agent is finding something that builds but does the wrong thing, which usually means a misleading sample. If they die at build, it is often a missing import or a renamed package that the docs never mention.

Second, whether runs agree. When every run passes or every run fails the same way, the result is clear. When they split, the result is not clear yet, and that is exactly when a person opens the logs. We read what the agent searched for, which page it opened first, and the line where it went wrong. The judge's score is a pointer, not a verdict.

Judges make mistakes. We treat every judge pass as something a person can audit, and we spot check them, especially when a score moves after a change.

## Step five: change one thing

Once we know where runs fail, we change one surface and run the exact same eval again, same profile, same number of runs.

The fixes are rarely glamorous:

- The first doc page the agent tends to open gets the current call at the top, with the old one clearly marked as old.
- A sample that still shows a deprecated call gets updated or deleted.
- An error message that says "invalid request" gets rewritten to name the parameter that was wrong and the one that replaced it.
- A tool description on our MCP server that two tools could both match gets split into two clear descriptions.

Then we compare the two grids. If the change moved failures later in the chain or made runs agree more often, it helped. If nothing moved, we revert it and try the next idea. One change at a time is slow, but it is the only way to know which change did the work.

The error message fix is our favorite, because it helps humans too. An agent reads an error literally. So does a tired developer at the end of a long day. A message that names the fix helps both.

## What we do not claim

These evals are not a leaderboard. They tell you how well a given agent, with a given setup, did a given task against your surface. They do not tell you which agent is best in general, and we do not publish them that way.

They also do not replace human usability work. A person trying your product for the first time notices things an agent never will, like a pricing page that is confusing or a sign-up flow that asks for too much. We covered that side in our note on [first-time users who are not human](/blog/first-user-agent-qa/), and the two work best together.

And we still do not have a clean answer for how many runs is enough. More runs give a steadier picture and cost more. We pick a number per task, write it down in the profile, and raise it when results are close. That is a judgment call, and we say so.

## Where this fits in production work

For clients, this shows up whenever a system we build will be used by other people's agents: an internal API that teams will automate against, a knowledge base an assistant will search, a tool server that will be wired into someone else's workflow. We ship the eval alongside the system. It runs on every docs or SDK change, the same way unit tests run on every code change.

It also keeps us honest about our own work. The rules files and tool descriptions we write for our agents are surfaces too, and the same method tells us whether a change to one of them helped or just felt like it should. That is the same instinct behind our note on [the agent as a harness](/blog/agent-is-a-harness/): treat the setup around the model as code, and test it like code.

## The short version

Your docs, samples, tool descriptions and error messages now have a reader that never asks for help. Pick one real task, pin the agent profile, run it several times in fresh containers, and grade it as a chain so a judge only scores code that built, ran and passed a real test. When runs disagree, read the logs. Then change one surface and run it again.

If an agent cannot find the right call, a lot of developers will not either. They just will not tell you.
