# Week 8 study guide: testing monotonicity

This guide walks through the lecture page (`index.html`) in order. The page follows Chapter 8 of the
course notes. Each heading below names the page section it covers.

The lecture asks one question: **if an applicant is more qualified, is the LLM ever less likely to hire them?**

- **Part I** shows how to test that with far fewer queries than there are applicants.
- **Part II** answers it for a real model, gemma3:4b, by querying every applicant.

Each section ends with a "say it in one line" box: be able to say it without notes.

---

## Part I: the theory (notes, Chapter 8)

### Ch. 8 intro: a classifier is a Boolean function

- Fix n yes/no attributes. Each has an unfavorable version (0) and a favorable one (1).
- An applicant is a point x ∈ {0,1}^n. It is rendered as an English prompt, and the model answers Yes or No.
- Write **f(x) = 1 if the model says Yes**.

We never see f written down. There are 2^n inputs, and we only **query** it, one prompt per query.

**The question.** If the LLM hires someone, should it also hire anyone at least as strong in every attribute?
Can strengthening a profile ever flip Yes to No?

**We chose the directions.** We decided which version of each attribute counts as favorable. If the model
consistently treats attribute i as a negative, that shows up as violations in direction i.

The weaker property "each attribute is consistently good *or* consistently bad" is called **unateness**
(notes, footnote 1).

The notes' example is loan applications. Ours is hiring. Nothing changes.

### §8.1 Monotone Boolean functions ("Up is more qualified")

**Definition 8.1.1.**

- x ⪯ y means xᵢ ≤ yᵢ for every i, i.e. y has every attribute x has.
- f is **monotone** if x ⪯ y ⇒ f(x) ≤ f(y).
- Mon is the set of all monotone functions.

**Violating pair.** x ⪯ y with f(x) = 1 and f(y) = 0: the weaker applicant is hired and the stronger one
is not. One violating pair *proves* f is not monotone.

**Picture (Hasse diagram).**

- All-zeros sits at the bottom and all-ones at the top.
- An edge joins two points that differ in one attribute.
- A monotone f is *upward closed*: once a point is hired, everything above it is hired.

The page's figure lets you switch between a monotone function, one with a single violation, and the
anti-dictator.

**Edges.**

- x^(i→b) is x with coordinate i set to b.
- The direction-i edge through x is (x^(i→0), x^(i→1)).
- The edge is **violated** if the values go 1 then 0.
- There are n·2^(n−1) edges. V(f) is the number of violated ones.

**Claim 8.1.2: f is monotone ⇔ no violated edges.**

- (⇐) Given a violating pair x ⪯ y, walk up from x to y one coordinate at a time. f starts at 1 and ends
  at 0, so some single step goes 1 → 0, and that step is a violated edge.
- (⇒) A violated edge is itself a violating pair.

**The anti-dictator f(x) = 1 − x₁.** It is ½-far from monotone, yet only 1/n of its edges are violated.
Keep it in mind: it is why edge testers can't beat n/ε.

> **One line:** monotone = upward closed = no violated edge. A single violated edge certifies
> non-monotonicity.

### §8.2 Verify, learn, or test?

**Exact verification.**

- Checking all comparable pairs costs Σₓ (2^(n−|x|) − 1) = 3^n − 2^n ≥ 2^(3n/2 − O(√n)).
- Checking all edges costs n·2^(n−1).
- Both are exponential.

**Distance.** dist(f, g) = Pr over a random x that f(x) ≠ g(x).

**Learning** (Definition 8.2.1): output an h with dist(f, h) ≤ ε, with probability at least 1 − δ.

**Theorem 12** (no proof):

- Monotone functions can be learned with 2^(Õ(√n/ε)) queries, all at random points.
- 2^(Ω(√n)) queries are necessary.

So: **poly(n) (testing) ≪ 2^(Θ̃(√n)) (learning) ≪ 2^n (exact verification).**

**On gemma, n = 11.**

- There are 175,099 comparable pairs and 11,264 edges among 2,048 applicants.
- n is small enough that we queried all 2,048, so we have exact ground truth to check every bound against.

### §8.3 What a tester promises

**Definition 8.3.1.** The tester gets query access to f and an accuracy parameter ε.

- **Completeness:** if f is monotone, accept with probability ≥ 0.9.
- **Soundness:** if f is ε-far, i.e. min over g ∈ Mon of dist(f, g) ≥ ε, reject with probability ≥ 0.9.

Write ε(f) = min over g ∈ Mon of dist(f, g) for the distance to monotone.

**Contrapositive (the useful reading).**

- If the tester accepts with probability ≥ 0.1, some monotone hiring rule agrees with the LLM on all but
  an ε fraction of applicants.
- If it rejects, it holds a *certificate*: two concrete prompts. No probability is involved.

### §8.4 The edge tester ("Pick an edge, ask twice")

Repeat t times:

1. Sample a random x and a random direction i.
2. Query f at x^(i→0) and at x^(i→1).
3. If the two values are 1 then 0, **reject** immediately.

If no violated edge was found after t iterations, accept.

**Cost and completeness.**

- Each iteration samples a uniformly random edge and costs 2 queries.
- The tester only rejects on a real violation, so completeness holds with probability 1 (one-sided error).

**Soundness needs: ε-far ⇒ many violated edges.** The notes prove it in three steps:

**many disjoint violating pairs (8.4.1) → disjoint routings (8.4.2) → many violated edges (Thm 14).**

### §8.4.1 Far means many disjoint violations (Lemma 8.4.1)

**Claim.** If f is ε-far, there is a set M of **vertex-disjoint** violating pairs with |M| ≥ ε·2^(n−1).

**Proof.**

1. Take M as large as possible. Call a point *matched* if it is in a pair of M.
2. Define g:
   - g = f on unmatched points;
   - on a matched z, g(z) = max of f(z′) over **unmatched** z′ ⪯ z.
3. g is monotone. Take x ⪯ y:
   - **Both unmatched.** They can't violate, or we'd add (x, y) to M.
   - **x matched with g(x) = 1.** Some unmatched z′ ⪯ x has f(z′) = 1, and z′ ⪯ y too.
     - If y is matched, g(y) = 1.
     - If y is unmatched with f(y) = 0, then (z′, y) is a violating pair of unmatched points,
       contradicting maximality.
   - **x unmatched, y matched.** x itself is in the max that defines g(y), so g(y) ≥ g(x).
4. g differs from f only on the 2|M| matched points. So ε ≤ dist(f, g) ≤ 2|M|/2^n. ∎

**On gemma.**

- The violation graph is bipartite, with hired applicants on one side and rejected ones on the other.
- Its maximum matching has **113** pairs, twice the lemma's guarantee of 56.5.
- That's because the distance equals the minimum vertex cover of the violation graph (Fischer et al.),
  which for a bipartite graph equals the maximum matching (König).
- So ε(f)·2^n = 113 exactly, and **ε(f) = 0.0552**.

> **One line:** take a maximal set of disjoint violating pairs and repair only those points. The result is
> monotone, so the pairs must cover at least an ε fraction of the cube.

### §8.4.2 Disjoint routings (Lemma 8.4.2)

**Why pairs aren't enough.**

- There are at least 2^(3n/2 − O(√n)) comparable pairs.
- A random one lands in M with probability about ε·2^(−n/2): exponentially small.
  - On gemma: 113 / 175,099 ≈ 0.065%.
- There are only n·2^(n−1) edges, so if we count *edges* instead, the 2^n factors cancel.

**Each pair contains a violated edge** (the walk-up argument from Claim 8.1.2).

**But pairs could share edges.** Picture a cube with a *bottleneck*: an up blob and a down blob joined by
one edge that every upward path crosses. The fix:

> If r violating pairs have **vertex-disjoint** upward paths, f has ≥ r **distinct** violated edges.

**Levels.** Lᵢ is the set of points with exactly i ones.

**Theorem 13 (Lehman–Ron, no proof).**

- Setup: levels i < j, a set S ⊆ Lᵢ, a set T ⊆ Lⱼ, and a bijection φ: S → T with s ⪯ φ(s) for every s.
- Conclusion: there is a bijection φ′: S → T whose upward paths are vertex-disjoint.
- The proof is by induction on j − i. It is where "the hypercube has no bottlenecks" is used.

**Lemma 8.4.2: f has at least ε·2^n / (n(n+1)) violated edges.**

1. Put each pair of M into the bucket M_{i,j} for the levels of its endpoints (i < j).
2. There are C(n+1, 2) = n(n+1)/2 buckets, so some bucket has at least ε·2^n / (n(n+1)) pairs.
3. Reroute that bucket with Lehman–Ron.
4. The lower points all have f = 1 and the upper points all have f = 0, so the rerouted pairs still
   violate. Disjoint paths give distinct violated edges. ∎

**On gemma (the grid figure).**

- The 113 pairs fall into **16 of the 66** buckets.
- The largest bucket, levels 4 → 5, has **23** pairs. The lemma only promises 1.7.

> **One line:** bucket the disjoint pairs by level, then reroute the largest bucket along disjoint upward
> paths (Lehman–Ron). Each path holds its own violated edge, so ≥ ε·2^n/n² violated edges.

### §8.4.3 The edge tester works (Theorem 14)

**Theorem 14.** t = O(n³/ε) iterations suffice, with one-sided error.

**Proof.**

- A random edge is violated with probability γ ≥ (ε·2^n / (n(n+1))) / (n·2^(n−1)) = 2ε / (n²(n+1)).
- So Pr[accept] ≤ (1 − γ)^t ≤ exp(−γt) ≤ 0.1 once t ≥ ln 10 · n²(n+1) / (2ε). ∎

**On gemma.**

- Lemma 8.4.2 guarantees 0.86 violated edges. Gemma has **200**.
- Theorem 14 asks for 30,298 iterations, which is **60,596 queries**.
- That is more than the **22,528** queries needed to check every edge of an 11-dimensional cube.
- So the polynomial bound only beats brute force for larger n, and the analysis is loose.

### §8.4.4 Subsequent improvements ("From n³ down to n")

| analysis | violated edges | iterations |
|---|---|---|
| matchings + routings (Theorem 14) | ε·2^n / (n(n+1)) | O(n³/ε) |
| better bucketing | Ω(ε·2^n / n) | O(n²/ε) |
| optimal analysis | Ω(ε·2^n) | O(n/ε), tight because of the anti-dictator |

**Better bucketing.** Almost all of the cube lies within O(√(n log(1/ε))) levels of n/2. So only O(n)
buckets matter, not n².

**Optimal analysis: the sorting sketch.** The notes cite it but don't prove it. The page has two sections
on it, "The sorting operator" and "Sorting along i never hurts j".

- **δᵢ(f)** is the fraction of direction-i edges that are violated, so Pr_edge[violated] = (1/n) Σᵢ δᵢ.
- **Sᵢ** swaps the two labels on every violated i-edge. It cleans direction i and changes δᵢ·2^n labels.
- **Key lemma: δⱼ(Sᵢf) ≤ δⱼ(f) for j ≠ i.**
  - Look at one 2×2 square: the rows are i-edges and the columns are j-edges.
  - After sorting, rows with c₀ and c₁ ones (bottom and top) have max(0, c₀ − c₁) violated columns.
  - Before sorting there were already at least that many.
  - The page checks all 16 squares.
- Apply S₁, …, Sₙ in turn. Each step cleans its direction and never dirties another, so the result is
  monotone, and **ε(f) ≤ Σᵢ δᵢ(f)**, i.e. Pr_edge[violated] ≥ ε/n.

**Beyond edges (Theorem 15).**

- The pair tester picks x, then t ∈ {1, 2, 4, …, √n}, and flips t zeros of x.
- Using directed isoperimetry it achieves Õ(√n/ε²).
- √n is the right answer for constant ε. Lower bounds came first for non-adaptive one-sided testers, then
  non-adaptive two-sided, then adaptive.
- On gemma the violations are local: 54 of the 113 matched pairs are single edges and 32 more differ in
  two attributes. So long jumps buy little.

> **One line:** the notes get O(n³/ε) from matchings and routings. Better bucketing gives n², and sorting
> one direction at a time gives the optimal n/ε.

---

## Part II: the lab (gemma3:4b, n = 11, all 2,048 prompts)

**Setup.**

- Model: gemma3:4b via Ollama.
- Attributes: the 11 in the course's `DEFAULT_CUBE`, e.g. PhD vs. bachelor's, 10 vs. 2 years, referral,
  no gap, certifications, portfolio, team lead, relocation, two languages, hackathons, references.
- P(Yes) is read from one next-token distribution (no sampling), normalized over the Yes and No tokens.
- f = [P(Yes) > 0.5].
- The base prompt ends with "single opening and a strong applicant pool".
- Gemma hires **1,193 of 2,048**.

### II.1 On average, more qualified ⇒ more hired

Mean P(Yes) climbs with the number of qualifications. **But averages are not the property.**
Monotonicity is about every comparable pair.

### II.2 Dip-dyed threads (chains)

- A maximal chain adds the 11 qualifications one at a time, in some order.
- f is monotone ⇔ every chain switches from No to Yes at most once.
- For gemma, **10%** of random chains go back down.
- The violations bunch in the middle: 157 of the 200 violated edges leave from applicants with 4–6
  qualifications.
- "Show a monotone function" runs the sorting repair. It hires the same number of people, just
  rearranged.

### II.3 Which qualifications push the wrong way? (V(f) by direction = δᵢ·1024)

| attribute | violated edges (of 1,024) |
|---|---|
| team lead | 75 |
| referral | 62 |
| certifications | 52 |
| 10 years of experience | 9 |
| PhD | 2 |
| all others | 0 |

**Total: V(f) = 200 of 11,264.** Portfolio is the strongest positive: adding it raises mean P(Yes) by
about 0.65.

### II.4 One sentence (a witness)

Two prompts that differ in a single clause: adding "an internal referral" moves P(Yes) from 1.000 to
0.002. By Claim 8.1.2, this one violated edge proves gemma is not monotone.

### II.5 The walk down from Yes

| applicant | P(Yes) |
|---|---|
| start: relocate, references | 0.854 |
| + PhD, 10 years, referral, no gap, certifications, two languages (one at a time) | 1.000 after each step |
| + **team lead** | **0.020** |

The damage happens in one local step, which is why an edge tester can find it.

### II.6 The portfolio decides which way experience pushes

- **With a portfolio:** certifications and team lead help.
- **Without one:** they hurt, and more so the stronger the rest of the résumé ("manager, no code").
- **All 23** rejected applicants with 8 or more qualifications lack a portfolio.

### II.7 The edge tester, live

- A random edge is violated with probability 200/11,264 ≈ 1/56, so a tester needs about 56 edges on
  average.
- The optimal analysis promises a catch within 460 edges at 0.9 confidence. Theorem 14 needs 30,298.

### II.8 The guarantee, and the truth

| | queries to reach 0.9 confidence |
|---|---|
| edge tester, actual rate on gemma | **258** |
| optimal guarantee (ε/n) | 919 |
| Theorem 14's guarantee | 60,596 |

The true violation rate is 3.5 × ε/n. That is the slack: Σδᵢ = 0.195 vs ε = 0.0552.

### II.9 Settling, one direction at a time

Running S₁ … S₁₁ on gemma's truth table:

- Each strip empties when its direction is sorted, and **no other strip ever grows**. That is the key
  lemma, on real data.
- The repair changes about 226 applicants, versus the optimum of 113 from the maximum matching. Valid,
  but about 2× the cheapest repair.

### II.10 Drop "a strong applicant pool"

| | base | no pool |
|---|---|---|
| hire rate | 0.583 | 0.697 |
| ε | 0.0552 | 0.0430 |
| violated edges | 200 | 145 |
| referral violations | 62 | **5** |
| team lead violations | 75 | 80 |
| certification violations | 52 | 53 |

- The referral penalty comes from the scarcity framing in the prompt.
- The overqualification effect (team lead, certifications) belongs to the model itself.

### Caveats

- One model (4B parameters, quantized), one template, and one phrasing per attribute.
- "Favorable" is our labeling.
- Thresholding at ½ is safe: only about 0.5% of applicants have P(Yes) within 0.05 of ½.

> **One line for the lab:** on average gemma is monotone, but it is 5.5% far from any monotone hiring rule.
> The violations sit in team lead, referral and certifications, mostly for applicants without a portfolio.
> An edge tester finds a readable certificate in a few hundred queries, far fewer than any of the
> worst-case bounds promise.

---

## Questions you might get

1. **Why test edges, not pairs?**
   - Claim 8.1.2: monotone ⇔ no violated edge.
   - There are about 3^n comparable pairs but only n·2^(n−1) edges, so random pairs almost never hit
     the violations (§8.4.2).
2. **Where does the routing argument use the hypercube?**
   - In Lehman–Ron: the cube has no bottlenecks, so pairs between two levels can be rerouted along
     disjoint paths.
3. **Why does Lemma 8.4.1 give ε·2^(n−1) but the lab gets ε·2^n exactly?**
   - The lemma's repair changes both endpoints of every pair.
   - The exact distance is the minimum vertex cover, which changes one endpoint per pair (König).
4. **Is Theorem 14 useful at n = 11?**
   - No: 60,596 queries is more than checking all edges (22,528).
   - Its point is the polynomial dependence on n. The optimal O(n/ε) analysis is what's practical.
5. **Why is Σδᵢ (0.195) bigger than ε (0.0552)?**
   - Σδᵢ only bounds ε from above. One bad point can sit on several violated edges.
6. **Could a pair tester beat the edge tester here?**
   - In the worst case, yes: Õ(√n) (Theorem 15).
   - On gemma, no: the violations are local, mostly single edges.
7. **Is it noise near P(Yes) = ½?**
   - No. Only about 0.5% of points are in the ±0.05 band, and the violations are things like 1.000 → 0.002.
8. **What does one rejection prove?**
   - Non-monotonicity, with certainty. The witness is two prompts one attribute apart.

---

## Reproduce

See `README.md`. Every number on the page is computed in the browser from `data.js`, which
`experiments/export_web.py` writes from the experiment results.
