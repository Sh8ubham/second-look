# Product brief: Second Look

## User
A product manager, often without a data scientist nearby, who has an A/B result and is about to act on it.

## Problem
Testing tools show a lift and a p-value. The checks that decide whether those can be believed sit in separate calculators, and each needs some statistics to read.

**Evidence.** Microsoft reports that about 6% of its A/B tests have a mismatched split. [Evan Miller](https://www.evanmiller.org/how-not-to-run-an-ab-test.html) shows that stopping at the first significant result can turn a 5% false alarm rate into 26%.

**Weak spot in the evidence.** These show that the errors are common, not that PMs would look for a tool like this.

## Goal
A PM can tell in under two minutes whether to ship, rerun, drop or investigate, and can explain why to their team.

## In scope
Two variants, one conversion metric, four checks, one recommendation, and a readout to share. People can save their own tests, log what they did and send feedback.

## Out of scope
Running tests, team accounts, revenue metrics, more than two variants, and Bayesian analysis.

## How success would be measured (nothing measured yet)
- **Main measure:** how many people save a real test, and in how many the answer went against what they were about to do
- **Return:** people who save a second test. Visitors who never save are not tracked, so there is no conversion rate
- **Understanding:** in user tests, people can say in their own words why the first sample is not a win
- **Guardrail:** nobody reports "Ship it" for a test with a broken split

## Riskiest assumption
That people know, and will admit, how many times they checked the result.

## Beta plan
1. Watch 5 people check a real past test, and fix what confuses them
2. Watch 5 more
3. Open it to at most 50 people through personal messages and one community post
4. Report counts, not percentages, while numbers are this small
