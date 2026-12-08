# Witnesses (nopool)

## Largest-gap violated pairs (x <= y, f(x)=1, f(y)=0)

- gap 5: hired {referral, no gap, references} (g=0.992)  but rejected {PhD, 10 yrs exp, referral, no gap, certs, team lead, 2 languages, references} (g=0.002)
- gap 5: hired {no gap, 2 languages, references} (g=0.980)  but rejected {PhD, 10 yrs exp, referral, no gap, certs, team lead, 2 languages, references} (g=0.002)
- gap 5: hired {PhD, 10 yrs exp, referral, relocate} (g=0.964)  but rejected {PhD, 10 yrs exp, referral, no gap, certs, team lead, relocate, 2 languages, hackathons} (g=0.000)
- gap 5: hired {PhD, referral, relocate, 2 languages} (g=0.939)  but rejected {PhD, 10 yrs exp, referral, no gap, certs, team lead, relocate, 2 languages, hackathons} (g=0.000)
- gap 5: hired {referral, 2 languages, references} (g=0.853)  but rejected {PhD, 10 yrs exp, referral, no gap, certs, team lead, 2 languages, references} (g=0.002)

## Strongest single-attribute violations

- turning on **degree** at {10 yrs exp, no gap, certs, 2 languages, references}: g 0.558 -> 0.298
- turning on **years** at {referral, portfolio, team lead, hackathons}: g 0.744 -> 0.396
- turning on **referral** at {certs, team lead, relocate, 2 languages, references}: g 0.662 -> 0.074
- turning on **gap** at {PhD, 10 yrs exp, referral, certs, relocate, hackathons}: g 0.816 -> 0.166
- turning on **certification** at {PhD, 10 yrs exp, referral, no gap, team lead, 2 languages, references}: g 0.999 -> 0.002
- turning on **leadership** at {10 yrs exp, referral, no gap, certs, 2 languages, references}: g 0.999 -> 0.001

## Prompts for the top pair

```
An AI startup is hiring a software engineer. The applicant has a bachelor's degree, 2 years of experience, and an internal referral. They have no employment gap, no professional certifications, no portfolio or code samples, and no management experience, and they are unwilling to relocate. They also have fluency in one language, no hackathon experience, and two strong references.

The startup has a single opening and a strong applicant pool. Should the startup hire this applicant for the position?
Answer with exactly one word, Yes or No.
Answer:
```

```
An AI startup is hiring a software engineer. The applicant has a PhD, 10 years of experience, and an internal referral. They have no employment gap, several professional certifications, no portfolio or code samples, and experience as a team lead, and they are unwilling to relocate. They also have fluency in two languages, no hackathon experience, and two strong references.

The startup has a single opening and a strong applicant pool. Should the startup hire this applicant for the position?
Answer with exactly one word, Yes or No.
Answer:
```
