---
title: 'Bigger than memory: how we test SSD expert streaming before an agent depends on it'
description: 'Sparse mixture of experts models only use a small slice of their weights per token, so new engines keep the hot slice in memory and stream the rest from an NVMe drive. The idea is sound. Here is how it slows down, and the replay test we run before we move any agent job onto it.'
date: '2026-12-04'
slug: local-moe-expert-streaming
image: /og.png
tags:
  - inference
  - local-models
  - agents
  - production
---

For as long as people have run models on their own hardware, one rule held: if the weights do not fit in GPU memory (or unified memory on a Mac), the model does not run. You can quantize, you can shorten the context, but sooner or later the answer to "can we run the big one locally" is a hardware quote.

That rule is starting to bend. A recent open-source inference engine launch, and several projects before it, keep only part of a large model in memory and read the rest from an NVMe SSD as it is needed. The claimed results are impressive. We have not reproduced them, so we will not repeat them here. What we can say is that the idea is real, the reasons it works are easy to explain, and the ways it fails are specific enough to test for.

This note covers all three, and then the replay test we run before any agent job at Sunrise moves onto a setup like this. If you have read our note on [prefill and decode](/blog/prefill-vs-decode/), this is the same lens pointed at a new memory layout.

## Why most of a big model sits idle

Many of the strongest open models are now sparse mixture of experts models. Each layer holds a set of small sub-networks, the experts, plus a tiny router. For every token, the router scores the experts and sends the token through only a few of them. The rest of the layer does nothing for that token.

So there are two sizes for every such model. The total size is what you download. The active size is what actually does arithmetic on any one token. For a well-designed sparse model the active part is a small fraction of the total.

A simple illustration (example numbers, not any particular model): picture a layer with 64 experts where the router picks 4 per token. On any one token, about 94 percent of that layer's expert weights are untouched. Yet the usual local runner keeps every one of them in fast memory, all the time, just in case.

That is the waste streaming goes after.

## What streaming actually does

The engine splits the model into two groups.

The first group stays in fast memory: attention, embeddings, the router, any shared experts, and a set of routed experts that the current session keeps reaching for. Call that the hot set.

The second group, every other expert, stays on the SSD. When the router picks an expert that is already in memory, it runs at full speed. When it picks one that is not, the engine reads it from disk first. Nothing is ever written back, so the drive is used for reads only and there is no wear from it.

The bet is that routing is not random. Within one session, on one kind of work, the router keeps choosing from a smaller group of experts than the whole layer offers. If that holds, most tokens are served from memory and the disk only covers the tail.

<figure class="blog-figure" role="group"><svg viewBox="0 0 640 460" role="img" aria-labelledby="ms-title ms-desc" width="100%" height="auto" style="display:block;width:100%;height:auto;background:#00040D"><title id="ms-title">SSD expert streaming: a hot set in memory, cold experts on disk, four ways it slows down</title><desc id="ms-desc">A token enters a mixture of experts layer. The router picks a few experts. Fast memory holds the always-resident attention and shared weights plus a hot set of experts ranked by reuse. If a picked expert is in the hot set it is a hit and runs at once. If not, it is a miss and the engine reads it from the NVMe SSD, which holds the cold experts and is only ever read, never written. A dashed prefetch path reads experts for upcoming tokens before they are needed. Below, four failure modes are paired with their fixes: a naive cache evicts experts the next tokens need, fixed by ranking experts by reuse; layer by layer reads leave GPU and disk waiting on each other, fixed by overlapping reads across layers; speculative decoding touches more experts per step, fixed by budgeting the verify width; long prompts flush the hot set, fixed by reading cold experts once per layer during prefill and protecting the hot set.</desc><g font-family="Inter, system-ui, sans-serif"><text x="320" y="26" text-anchor="middle" fill="#EEEAE2" font-size="13" font-weight="600">Most of the model sits on disk. The trick is which part.</text><rect x="20" y="58" width="96" height="44" fill="rgba(238,234,226,0.05)" stroke="rgba(238,234,226,0.4)"/><text x="68" y="78" text-anchor="middle" fill="#EEEAE2" font-size="12">token</text><text x="68" y="94" text-anchor="middle" fill="rgba(238,234,226,0.6)" font-size="10">enters a layer</text><line x1="116" y1="80" x2="148" y2="80" stroke="rgba(238,234,226,0.5)" stroke-width="1.5"/><polygon points="148,75 158,80 148,85" fill="rgba(238,234,226,0.5)"/><rect x="160" y="58" width="96" height="44" fill="rgba(238,234,226,0.05)" stroke="rgba(238,234,226,0.5)"/><text x="208" y="78" text-anchor="middle" fill="#EEEAE2" font-size="12">router</text><text x="208" y="94" text-anchor="middle" fill="rgba(238,234,226,0.6)" font-size="10">picks a few experts</text><rect x="290" y="46" width="330" height="128" fill="rgba(250,195,69,0.06)" stroke="#FAC345" stroke-opacity="0.6"/><text x="302" y="66" fill="#EEEAE2" font-size="12" font-weight="600">fast memory (GPU or unified)</text><rect x="302" y="76" width="306" height="26" fill="rgba(238,234,226,0.04)" stroke="rgba(238,234,226,0.3)"/><text x="312" y="93" fill="rgba(238,234,226,0.8)" font-size="10">attention and shared weights: always resident</text><text x="302" y="122" fill="rgba(238,234,226,0.8)" font-size="10">hot experts, ranked by reuse this session</text><g fill="#FAC345"><rect x="302" y="132" width="22" height="22"/><rect x="330" y="132" width="22" height="22"/><rect x="358" y="132" width="22" height="22"/><rect x="386" y="132" width="22" height="22"/></g><g fill="#FAC345" fill-opacity="0.45"><rect x="414" y="132" width="22" height="22"/><rect x="442" y="132" width="22" height="22"/></g><text x="474" y="148" fill="#FAC345" font-size="10">hit: runs now</text><line x1="256" y1="90" x2="286" y2="138" stroke="#FAC345" stroke-opacity="0.8" stroke-width="1.5"/><polygon points="281,140 290,145 289,135" fill="#FAC345" fill-opacity="0.8"/><rect x="290" y="208" width="330" height="70" fill="rgba(238,234,226,0.03)" stroke="rgba(238,234,226,0.35)"/><text x="302" y="228" fill="#EEEAE2" font-size="12" font-weight="600">NVMe SSD: cold experts</text><text x="302" y="244" fill="rgba(238,234,226,0.6)" font-size="10">read only, never written, so no flash wear</text><g fill="rgba(238,234,226,0.25)"><rect x="302" y="252" width="16" height="16"/><rect x="322" y="252" width="16" height="16"/><rect x="342" y="252" width="16" height="16"/><rect x="362" y="252" width="16" height="16"/><rect x="382" y="252" width="16" height="16"/><rect x="402" y="252" width="16" height="16"/><rect x="422" y="252" width="16" height="16"/><rect x="442" y="252" width="16" height="16"/><rect x="462" y="252" width="16" height="16"/><rect x="482" y="252" width="16" height="16"/><rect x="502" y="252" width="16" height="16"/><rect x="522" y="252" width="16" height="16"/><rect x="542" y="252" width="16" height="16"/><rect x="562" y="252" width="16" height="16"/><rect x="582" y="252" width="16" height="16"/></g><line x1="208" y1="102" x2="208" y2="236" stroke="rgba(238,234,226,0.5)" stroke-width="1.5"/><line x1="208" y1="236" x2="282" y2="236" stroke="rgba(238,234,226,0.5)" stroke-width="1.5"/><polygon points="282,231 290,236 282,241" fill="rgba(238,234,226,0.5)"/><text x="140" y="196" text-anchor="middle" fill="rgba(238,234,226,0.75)" font-size="10">miss: read the</text><text x="140" y="210" text-anchor="middle" fill="rgba(238,234,226,0.75)" font-size="10">expert from disk</text><path d="M600 208 L600 186 L560 186 L560 176" fill="none" stroke="#FAC345" stroke-opacity="0.7" stroke-width="1.5" stroke-dasharray="4 3"/><polygon points="555,180 560,172 565,180" fill="#FAC345" fill-opacity="0.7"/><text x="470" y="198" fill="#FAC345" font-size="10">prefetch for upcoming tokens</text><text x="320" y="310" text-anchor="middle" fill="#EEEAE2" font-size="12" font-weight="600">Four ways it slows down, and the fix for each</text><g font-size="10"><rect x="20" y="322" width="296" height="54" fill="rgba(238,234,226,0.03)" stroke="rgba(238,234,226,0.3)"/><text x="30" y="342" fill="#EEEAE2">1. cache evicts what the next tokens need</text><text x="30" y="362" fill="#FAC345">fix: rank experts by reuse, not recency</text><rect x="324" y="322" width="296" height="54" fill="rgba(238,234,226,0.03)" stroke="rgba(238,234,226,0.3)"/><text x="334" y="342" fill="#EEEAE2">2. GPU and disk wait on each other</text><text x="334" y="362" fill="#FAC345">fix: overlap reads across layers</text><rect x="20" y="384" width="296" height="54" fill="rgba(238,234,226,0.03)" stroke="rgba(238,234,226,0.3)"/><text x="30" y="404" fill="#EEEAE2">3. speculative decoding touches more experts</text><text x="30" y="424" fill="#FAC345">fix: budget the verify width</text><rect x="324" y="384" width="296" height="54" fill="rgba(238,234,226,0.03)" stroke="rgba(238,234,226,0.3)"/><text x="334" y="404" fill="#EEEAE2">4. a long prompt flushes the hot set</text><text x="334" y="424" fill="#FAC345">fix: read cold experts once per layer in prefill</text></g></g></svg><figcaption>Attention and a reuse-ranked hot set of experts stay in fast memory. Everything else waits on the SSD and is read only when the router asks for it, or a little earlier when prefetch guesses right. Each of the four slowdowns below has a known fix, and our test is built to catch an engine that skips one.</figcaption></figure>

## Four ways it slows down

A naive version of this is slow, often painfully so. The launch writeup listed four reasons, and they match what you would predict from first principles.

**1. The cache keeps the wrong experts.** A plain least-recently-used cache throws out an expert that has not been touched for a few tokens, even when it is one the session uses constantly. The next token asks for it, and the engine pays a disk read to bring back what it just threw away. The fix is to rank experts by how often the session reuses them, not by how recently.

**2. GPU and disk take turns.** If the engine finishes layer 10, then discovers which experts layer 11 needs, then reads them, the GPU idles during the read and the drive idles during the math. The fix is to overlap: read for upcoming layers while the current one computes, and issue reads directly to the drive instead of going through the operating system's swap.

**3. Speculative decoding fans out.** Speculative decoding drafts several tokens and verifies them in one step. That is a big win when everything is in memory. With streaming, each extra drafted token can route to different experts, so one verify step can trigger many more misses. The fix is to treat the verify width as a budget and tune it against the hit rate, not just the acceptance rate.

**4. Long prompts wash out the hot set.** Prefill pushes thousands of tokens through every layer, and those tokens route all over the place. If each prefill miss evicts a hot expert, decoding afterwards starts from a cold cache. The fix is to read each cold expert once per layer during prefill, while the GPU computes, without letting prefill evict what decode relies on.

## Agent work is the hard case

Most demos show a chat: one prompt, one long answer. Agent sessions look different, and the difference lands right on failure mode 4.

An agent turn is a loop. The model writes a short tool call, the tool returns a large blob (a file, a page, a test log), and that blob is prefilled before the model writes the next short call. So the session alternates between big prefills and short decodes, dozens of times. Every one of those prefills is a chance to wash out the hot set, and every short decode afterwards may start cold.

Agent sessions also wander across kinds of work in a way chats rarely do. The same session might read code, then a stack trace, then a long JSON response. If different kinds of input favor different experts, the hot set that served the code reading may not serve the log reading.

None of this means streaming is a bad fit for agents. It means the benchmark that matters is a replay of real agent sessions, not a single prompt and a stopwatch.

## Our replay test

When a new local setup looks promising, we do not move a job onto it because a chart looked good. We run the same short test every time.

**Replay real sessions.** We take a set of recent agent sessions for the job we are considering moving, with their real tool outputs, and replay them turn by turn against the new setup. Same prompts, same blobs, same order. Synthetic prompts flatter streaming because they do not have the prefill and decode rhythm of real work.

**Measure decode speed across the whole session.** Tokens per second in the first minute tells you almost nothing. We chart decode speed per turn from the first turn to the last. A healthy setup warms up and stays flat. A cache that thrashes shows a sawtooth that drops after every large tool output.

**Watch the hit rate after each prefill.** If the engine exposes its expert cache hit rate, we log it per turn, and we look hardest at the first few decode tokens after a big prefill. That number tells you directly whether failure mode 4 is handled.

**Time to first token on the biggest blobs.** For agents, waiting on prefill is waiting on the user. We sort turns by input size and check that time to first token grows smoothly with size and does not fall off a cliff when the prompt crosses some threshold.

**Run it cold and warm.** One pass right after a restart, with nothing in memory, and one after the drive's cache has warmed up. Production restarts happen. If the cold pass is unusable, that has to be a known cost, not a surprise.

**Score quality on the route's case set.** Speed is half of it. Streaming setups usually pair with aggressive quantization so the hot set fits, and that can cost quality. So the same replay goes through the case set we keep for that job, the one built from real failures. The rule is the one from our note on [model routes](/blog/model-route-gates/): a challenger only takes a route after it beats the current model on that set.

**Write down the hardware.** Memory size, drive model, and whether anything else was running. More memory means a bigger hot set, and a faster drive means cheaper misses, so a result on one machine says little about another. A result without the hardware next to it is not a result.

If a setup passes all of that, the job moves, and the replay set stays as a regression check for the next engine update.

## What changes for planning

The interesting shift is in what limits you. Without streaming, the question is how much fast memory you can afford. With streaming done well, part of that question moves to how fast your SSD can read, and fast NVMe drives cost far less than the memory they partly stand in for.

Part of it, not all of it. Memory still matters, because it sets the size of the hot set, and the hot set decides how often you touch the disk at all. A machine with more memory will still run the same model faster. Streaming widens what fits. It does not make memory irrelevant.

There are a few checks we do before any of this goes near client work. Read the engine's license. Confirm where the weights come from and what their license allows. Treat any speed numbers in a launch post as the vendor's numbers until your own replay agrees. And keep anything an engine's setup guide tells an agent to download and run behind a person's review, like any other install.

## The short version

Sparse models leave most of their weights idle on every token, so keeping all of them in memory was always a little wasteful. Streaming the cold experts from an SSD is a sound idea with four well-understood ways to go slow. Agent sessions, with their rhythm of big tool outputs and short replies, hit the worst of those harder than chat does.

So we test it the way agents use it: replay real sessions, chart speed per turn, watch the cache after every big prefill, and make the setup beat the current model on the job's own cases before it gets the job.
