# Decision log: Second Look

| Decision | Rejected option | Why | What would change it |
|---|---|---|---|
| One recommendation at the top | A list of statistics | The user needs a next step first and the reasons second | Users want to weigh the checks themselves |
| A broken split overrides everything | Show it as one warning among several | The other numbers mean nothing if the groups are not comparable | None expected |
| Use the planned lift for test size | Use the observed lift | Using the observed lift only repeats the p-value in another form | None expected |
| Show false alarms for several success rates | One number | The user's success rate is a guess, and critics of the method rightly say so | Users have reliable records of past tests |
| Ask to rerun above 20% false alarm risk | 5% or 50% | A judgement: tolerates some risk without treating a coin toss as a win | Expensive or irreversible launches need a stricter limit |
| Pocock limits for repeated checks | Continuous monitoring methods | They work from one number the user can recall | Users check more than 10 times |
| Say wins are overstated on average, without a "corrected" lift | Show a single adjusted lift | The adjustment depends on the unknown true lift | A better-supported estimate |
