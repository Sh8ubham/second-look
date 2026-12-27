# Second Look

**Can you trust this A/B test result?** Second Look checks a result for the common ways tests mislead, then says what to do next.

Live: https://second-look-five-orpin.vercel.app

![Second Look explaining why a result is not a win yet](docs/screenshot.jpg)

## The problem

A dashboard that says "B won, p = 0.035" leaves out what matters. Were users split correctly? How often did someone check for a winner? Was the test big enough? How often do ideas like this work at all?

- About 6% of Microsoft's A/B tests have a user split that does not match the plan ([Microsoft](https://www.microsoft.com/en-us/research/articles/diagnosing-sample-ratio-mismatch-in-a-b-testing/))
- Where only 10% of ideas work, about 22% of winning results are false ([Kohavi](https://docs.google.com/presentation/d/18U3rlRmNMUaRvM4JlsuXidpiI8AylWBf/htmlpresent))

## What it does

Checks the split, repeated checking, test size and false alarm risk, then gives one of seven answers, from "Ship it, but expect less" to "Don't use this result". It also shows where the real lift could be, and copies a readout to share.

## Try it

Open the live link and click through the five sample tests. "Tiny test, big win" shows why a 27% lift can still be more likely false than true.

## Method

| Check | Method |
|---|---|
| Split | Chi-square test, stopping at p < 0.0005 as Microsoft does |
| Repeated checking | Pocock limits for 1 to 10 evenly spaced checks |
| Test size | Power for the planned lift, never the observed one |
| False alarms | False positive risk with alpha / 2, shown for several success rates |

The tests reproduce five false positive risk values published by Kohavi. They also simulate repeated checking to confirm the false alarm rate stays near 5%.

## Status

| | |
|---|---|
| Working | Everything described above |
| Simulated | The five sample tests are invented |
| Not done | No user testing yet. One yes-or-no metric and two variants only |

## Documents

- [Product brief](docs/product-brief.md)
- [Decision log](docs/decision-log.md)

## Run it

It is a static page with no dependencies. `npm test` runs the tests (Node 20 or later). To open it locally, run `python -m http.server` and go to http://localhost:8000.

## How it was built

Kumar Shubham built this with Claude Code, which helped with research, code, tests and first drafts of these documents.
