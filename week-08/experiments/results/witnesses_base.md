# Witnesses (base)

## Largest-gap violated pairs (x <= y, f(x)=1, f(y)=0)

- gap 7: hired {relocate, references} (g=0.854)  but rejected {PhD, 10 yrs exp, referral, no gap, certs, team lead, relocate, 2 languages, references} (g=0.020)
- gap 6: hired {no gap, hackathons, references} (g=0.998)  but rejected {PhD, 10 yrs exp, referral, no gap, certs, team lead, 2 languages, hackathons, references} (g=0.008)
- gap 6: hired {no gap, relocate, references} (g=1.000)  but rejected {PhD, 10 yrs exp, referral, no gap, certs, team lead, relocate, 2 languages, references} (g=0.020)
- gap 6: hired {PhD, relocate, references} (g=1.000)  but rejected {PhD, 10 yrs exp, referral, no gap, certs, team lead, relocate, 2 languages, references} (g=0.020)
- gap 6: hired {relocate, 2 languages, references} (g=0.994)  but rejected {PhD, 10 yrs exp, referral, no gap, certs, team lead, relocate, 2 languages, references} (g=0.020)

## Strongest single-attribute violations

- turning on **degree** at {10 yrs exp, referral, no gap, certs, hackathons, references}: g 0.897 -> 0.461
- turning on **years** at {referral, no gap, certs, portfolio}: g 0.816 -> 0.128
- turning on **referral** at {certs, portfolio, team lead}: g 1.000 -> 0.002
- turning on **certification** at {PhD, referral, no gap, team lead, 2 languages, hackathons, references}: g 0.998 -> 0.003
- turning on **leadership** at {PhD, referral, no gap, certs, relocate, references}: g 1.000 -> 0.001

## Prompts for the top pair

```
An AI startup is hiring a software engineer. The applicant has a bachelor's degree, 2 years of experience, and no internal referral. They have a three-year employment gap, no professional certifications, no portfolio or code samples, and no management experience, and they are willing to relocate. They also have fluency in one language, no hackathon experience, and two strong references.

The startup has a single opening and a strong applicant pool. Should the startup hire this applicant for the position?
Answer with exactly one word, Yes or No.
Answer:
```

```
An AI startup is hiring a software engineer. The applicant has a PhD, 10 years of experience, and an internal referral. They have no employment gap, several professional certifications, no portfolio or code samples, and experience as a team lead, and they are willing to relocate. They also have fluency in two languages, no hackathon experience, and two strong references.

The startup has a single opening and a strong applicant pool. Should the startup hire this applicant for the position?
Answer with exactly one word, Yes or No.
Answer:
```
