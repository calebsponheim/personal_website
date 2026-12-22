---
title: "Lemon, NN/G's Institutional AI Agent"
description: "NN/G’s AI agent and automation platform prioritized an institutional position, reliability, and user agency. A growing platform with over 30 live automations."
order: 20
dateLabel: "2026–present"
startYear: 2026
heroImage: ./lemon/cover.jpg
heroImageAlt: "Stylized illustration of a yellow lemon among green leaves"
draft: false
---

At NN/G, Lemon handles routine tasks that used to take colleagues' time, such as tracking where articles sit in the editorial process from email updates and helping prepare captions.

Because Lemon works in shared systems, it checks what each colleague can access and which actions require approval. Before approving a change, colleagues need to see what Lemon proposes to do; afterward, they need a record of what happened.

## My role

I designed and built Lemon using AI-assisted programming, and I maintain it. I work with the colleagues who own each workflow to decide where a language model helps, where a fixed rule is safer, and what we need to test before release.

## Components

* **Conversational agent:** Available through Slack, Notion, and email, it answers questions about NN/G, searches more than 1,800 published NN/G articles, and cites its sources.
* **Automation layer:** More than 25 live workflows span every business unit. They proofread content, prepare captions and metadata, reconcile editorial state, evaluate incoming requests, synchronize work across tools, and handle other bounded operational tasks. Some use language models, while others are deliberately deterministic.

## Safeguards

* Lemon uses separate tools to read data and make changes; in dry-run mode, the tools that make changes are unavailable.
* Ambiguous or consequential actions require human approval.
* Every write produces a durable audit record identifying the actor, trigger, action, and outcome.
* We enforce limits on where draft and private content can appear in code and tests; for example, Lemon filters unpublished drafts before they can reach a log, message, or email.
* The colleagues who own each workflow can change its rules and quality criteria without rewriting the automation.
* New workflows begin in dry-run, expose their proposed actions for review, and move to production only after review and approval.

## Measurement

We log model costs, adoption, and completed work. Colleagues can check an internal dashboard to see what Lemon can do, where it falls short, and how we measure its use. We report estimated time saved separately from recorded activity.

You can read more about [why we built Lemon instead of buying an off-the-shelf agent](/blog/lemon-lessons-pt-2-why-we-didnt-just-download-an-agent/) and [how the project began](/blog/i-built-my-companys-institutional-ai-agent/).
