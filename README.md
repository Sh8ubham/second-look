# Second Look

**Can you trust this A/B test result?** Second Look checks a result for the common ways tests mislead, then says what to do next.

Live: https://second-look-five-orpin.vercel.app

![Second Look explaining why a result is not a win yet](docs/screenshot.jpg)

## The problem

A dashboard that says "B won, p = 0.035" leaves out what matters. Were users split correctly? How often did someone check for a winner? Was the test big enough? How often do ideas like this work at all?

- About 6% of Microsoft's A/B tests have a user split that does not match the plan ([Microsoft](https://www.microsoft.com/en-us/research/articles/diagnosing-sample-ratio-mismatch-in-a-b-testing/))
- Where only 10% of ideas work, about 22% of winning results are false ([Kohavi](https://docs.google.com/presentation/d/18U3rlRmNMUaRvM4JlsuXidpiI8AylWBf/htmlpresent))

## What it does

Checks the split, repeated checking, test size and false alarm risk, then gives one of seven answers, from "Ship it, but expect less" to "Don't use this result". Everything recalculates as you type or drag.

- **Check your own test:** paste numbers from a dashboard, say what you planned, then say what you were about to do before you see the answer
- **Save and come back:** optional. You get a private link instead of a password, and can log what you did, download your data or delete it
- **Try a bigger test:** drag to see what more users could settle
- **Share:** copy a readout or a link

## Try it

Open the live link and click through the five sample tests, or choose "Check my own test". "Tiny test, big win" shows why a 27% lift can still be more likely false than true.

## Method

| Check | Method |
|---|---|
| Split | Chi-square test, stopping at p < 0.0005 as Microsoft does |
| Repeated checking | Pocock limits for 1 to 10 evenly spaced checks |
| Test size | Power for the planned lift, never the observed one |
| False alarms | False positive risk with alpha / 2, for a success rate you set |

The tests reproduce five false positive risk values published by Kohavi. They also simulate repeated checking to confirm the false alarm rate stays near 5%.

## Data and privacy

Checking a test sends nothing to a server. Saving one stores it in a private Vercel Blob store, only after the person agrees.

- The private link holds a random 256-bit secret. The server keeps only its hash
- Reading saved tests for research, and contacting someone, each need separate permission
- The server recalculates every saved answer, so results can't be faked by the page
- Files are set to expire 90 days after the last change
- See the [privacy page](https://second-look-five-orpin.vercel.app/privacy)

`/owner` shows the beta results. It needs an `OWNER_KEY` environment variable of at least 16 characters.

## Status

| | |
|---|---|
| Working | Everything described above |
| Simulated | The five sample tests are invented |
| Not done | Open for its first real users, with no results to report yet. One yes-or-no metric and two variants only |

## Documents

- [Product brief](docs/product-brief.md)
- [Decision log](docs/decision-log.md)

## Run it

Needs Node 20.11 or later. Run `npm install`, then `npm run dev` and open http://localhost:8124. Local data is kept in memory only. `npm test` runs the tests.

The page is plain HTML, CSS and JavaScript. The only dependency is Vercel's storage library.

## How it was built

Kumar Shubham built this with Claude Code, which helped with research, code, tests and first drafts of these documents.
