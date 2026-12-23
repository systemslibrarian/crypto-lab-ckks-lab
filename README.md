# crypto-lab-ckks-lab

## What It Is

CKKS Lab demonstrates CKKS (Cheon-Kim-Kim-Song, ASIACRYPT 2017) — a scheme for approximate arithmetic on encrypted real or complex slots. This lab implements a toy-parameter, leveled CKKS core: its modulus chain limits multiplication depth. Fully homomorphic CKKS uses bootstrapping to refresh ciphertexts and continue computing. This implementation has no bootstrap. Unlike BGV/BFV which produce exact integer results, CKKS deliberately introduces small approximation errors to enable efficient floating-point arithmetic on encrypted data. A CKKS ciphertext encodes a vector of real numbers (n/2 slots for polynomial degree n) and supports vectorized addition and multiplication directly on ciphertexts. CKKS is the FHE scheme behind encrypted machine learning inference — the ability to evaluate a neural network on encrypted input without the server ever seeing the plaintext data.

The demo is built for a newcomer to follow start-to-finish: it opens with a one-click "encrypt 3.14, get 3.1401 back" round-trip, then makes the scheme's hardest idea — the canonical embedding — watchable by showing 4 real slot values flow into 8 integer polynomial coefficients and then pick up the tiny RLWE noise term. Ciphertexts render as legible centered "signal + noise" coefficients (with a raw-hex toggle), and you can corrupt a single coefficient and watch a decrypted slot drift, proving the encryption is real by interaction rather than by prose. Advanced material (the FHE decision panel, the RLWE foundation, scheme comparisons) is tucked behind "go deeper" reveals so it never blocks the first hands-on success.

## When to Use It

- ✅ Encrypted neural network inference on private user data
- ✅ Encrypted statistics (mean, variance, dot products) on real-valued data
- ✅ Logistic regression and linear model scoring on encrypted inputs
- ✅ Privacy-preserving genomics (continuous-valued statistical tests)
- ❌ Exact integer arithmetic — use BGV or BFV instead
- ❌ Arbitrary boolean logic — use TFHE instead
- ❌ Applications requiring exact results (financial, cryptographic) — CKKS approximation error will silently produce wrong answers
- ❌ Real-time inference on large models — CKKS is significantly slower than plaintext computation (seconds to minutes for production models)
- Do NOT use this implementation in production — it is a teaching demo built to make the mechanics visible, not a hardened or audited FHE library.

## Is the crypto real?

Yes — this is a genuine (toy-parameter) CKKS engine, not a plaintext mock:

- Ciphertexts are real RLWE polynomial pairs `(c0, c1)` in `Z_q[x]/(x^n + 1)`, held as exact `BigInt` coefficients.
- Encoding/decoding uses the actual CKKS canonical embedding (the special complex FFT over the primitive 2n-th roots of `x^n + 1`), which is a ring homomorphism — so homomorphic multiplication is true slot-wise multiplication.
- `add`, `multiply` (tensor product + gadget-decomposition relinearization) and `rescale` all operate on the ciphertext polynomials.
- **Decryption computes `c0 + c1·s (mod q)` and decodes the recovered polynomial.** No displayed "decrypted result" is ever read from a plaintext cache. Corrupting a ciphertext coefficient changes the decrypted output, and decrypting under the wrong secret key yields garbage — both are pinned by unit tests in `test/toyCkks.test.ts`.
- The encrypted neural-network exhibit runs the entire forward pass (weighted sums, a quadratic polynomial activation whose `x²` term is a real ciphertext multiply, and the output layer) on ciphertexts; only the final result is decrypted, client-side.

Two simplifications are worth naming. Encryption is **symmetric** — `encryptVector` builds `c0 = m - a·s + e` straight from the secret key, and there is no public key in the code; deployed CKKS publishes an RLWE encryption of zero as a public key so that anyone can encrypt. And the modulus chain is powers of two (`2^50 … 2^20`), not the NTT-friendly primes an RNS implementation would use; nothing here depends on `q` being prime, since all arithmetic is plain `BigInt` modular reduction.

Fresh student inputs must leave room for the encryption noise in the centered
coefficient range. Modular wraparound changes the represented value and cannot
be interpreted as ordinary approximation. In the
[full RNS variant](https://doi.org/10.1007/978-3-030-10970-7_16), dropping a prime
divides the modulus exactly. Rescaling rounds the divided coefficients and
divides the scale by the actual prime, which can be chosen near the target scale.

The one thing that is deliberately **not** real is security: `n = 8` is far too small to hide anything. Security is set by the (ring degree, ciphertext modulus) *pair*, not by `n` alone — the [Homomorphic Encryption Standard](https://homomorphicencryption.org/standard/) v1.1 (Albrecht et al., 2018) reaches 128-bit classical security at `n = 4096` only for `log q ≤ 109` (ternary secret), rising to `log q ≤ 218` at `n = 8192`. Since a useful CKKS modulus chain needs far more than 109 bits, `n ≥ 8192` is the practical rule of thumb here, not an absolute floor. Toy timings shown in the UI are illustrative, not measured benchmarks.

## Tests

```bash
npm test        # vitest crypto unit tests (round-trip, add/multiply/rescale, tamper-detection, wrong-key, encrypted NN)
npm run test:a11y   # Playwright: rendered-claims gate + axe WCAG gate (dark + light)
```

`e2e/claims.spec.ts` drives the production build in Chromium and re-derives what the six
exhibits print. The encoding visualizer's three rows must satisfy `noisy = encoded + delta`
coefficient by coefficient, with the caption's ±bound equal to the largest delta shown; the
SIMD lanes must quote the same decrypted values the summary above them prints; nudging
coefficient 0 of `c0` by +2Δ must move the decrypted slot by exactly +2, starting from the
value the previous decryption reported; scale, degree, level and the modulus-chain chips must
move together through multiply → relinearize → rescale; the encrypted network's class must
equal the plaintext network's; and the precision meter's lit segments must equal its own digit
count, itself equal to the base-10 magnitude of the real decrypt error. Every "run this before
that" refusal and the level-0 depth wall are driven to their stated end states.

## Live Demo

**[systemslibrarian.github.io/crypto-lab-ckks-lab](https://systemslibrarian.github.io/crypto-lab-ckks-lab/)**

Six exhibits:

1. **Encrypt a number, compute on it, get it back** — a one-click encrypt→decrypt round-trip that shows the deliberate approximation gap up front; the "why approximate," FHE-family, and RLWE detail sit in collapsible "go deeper" panels.
2. **Encode, encrypt, add, decrypt** — an encoding visualizer watches 4 real slots become 8 integer polynomial coefficients (the canonical embedding) and then gain the RLWE noise term; each ciphertext is shown four ways — the ideal encoded signal, the `c0 + c1·s` polynomial decryption actually recovers, and the two stored halves `c0`/`c1`, whose coefficients are spread across the whole of (−q/2, q/2] and reveal nothing on their own (raw-hex toggle available). A click can corrupt a coefficient and drift a decrypted slot, and all four SIMD lanes update together under one "one ciphertext" bracket.
3. **Homomorphic multiplication and rescaling** — a staged multiply → relinearize → rescale pipeline: the scale bar fills as the scale is squared to Δ² and empties as the rescale divides it by Δ, the `(c0,c1,c2)` degree-2 ciphertext collapses back to `(c0,c1)`, and the modulus chain drops one modulus — a power of two here, a prime in an RNS library — with the current level highlighted (depth-left = level number = multiplications remaining).
4. **Encrypted neural network inference** — a 2-layer network runs end-to-end on encrypted inputs, with the ReLU-vs-polynomial-activation gap plotted as an overlaid curve and each hidden pre-activation marked so the approximation cost is tied to the encrypted-vs-plaintext output difference.
5. **Precision, scale, and error accumulation** — a segmented precision meter whose lit segments are computed from the *actual* decrypt error, degrading live as you add and multiply. The toy chain's three multiply+rescale cycles are a hard wall, not a fade: at level 0 the demo refuses a further multiply and explains that the product would wrap modulo q rather than merely lose precision.
6. **The FHE trilogy** — the full TFHE + BGV/BFV + CKKS comparison with a decision tree and library guide.

## Bootstrapping cost — research update, 13 November 2026

Exhibit 6 now labels the 18-second, 32768-slot figure from Bossuat et al. (2021)
as a historical configuration. Set III took 18.1 seconds on one thread of a 3.5 GHz Intel Core i5-6600K for 32,768 slots, with 19.1 bits of mean precision, a 505-bit output modulus and a reported failure probability of `2^(-15.58)`. Dividing by the slot count gives about 0.55 ms per slot at full occupancy. A caller still waits for the whole refresh. [Bossuat et al., experimental results](https://eprint.iacr.org/2020/1203).

[Köstler and Guimarães, *TUTTI*, ePrint 2026/2848](https://eprint.iacr.org/2026/2848)
(9 November 2026; **preprint**, §6) report a 2.4-ms single-message refresh on
14 threads of an Apple M5 Pro. Their S13 configuration leaves one multiplication
level, has about 6.5 bits of measured precision, and uses structured sparse
secrets with a separate security analysis. This is not a complete inference
benchmark or a timing measured by this browser. CKKS's approximate refresh and
TFHE's exact-message lookup-table bootstrapping have different guarantees; one
benchmark does not establish a universal speed ranking. The toy implements
neither bootstrapping nor TUTTI. Both the multiplication tooltip and the visible
[cost comparison](https://systemslibrarian.github.io/crypto-lab-ckks-lab/#tutti-research)
state that scope.

## What Can Go Wrong

- CKKS is *approximate*: every ciphertext carries noise, so results are never exact. Using it where an exact answer is required (financial totals, equality checks, cryptographic values) silently yields wrong results.
- Each homomorphic multiplication consumes a level in the modulus chain; running out of levels without bootstrapping corrupts the result, so the multiplicative depth must be planned in advance.
- Scale and rescaling management is error-prone: forgetting to rescale, or combining ciphertexts at mismatched scales, produces meaningless plaintext on decryption.
- Parameter choice (ring degree, modulus chain, scale) sets both the security level and the available compute budget — too small a ring or too large a modulus can break the underlying RLWE security.
- Approximate-decryption leakage (the IND-CPA^D class of attacks): handing raw decrypted CKKS results to an untrusted party can leak information about the secret key unless the decryption output is noise-flooded with noise calibrated to a worst-case bound on the decryption error. Flooding sized from average-case or empirical noise estimates still leaks the key: Guo, Nabokov, Suvanto and Johansson, "Key Recovery Attacks on Approximate Homomorphic Encryption with Non-Worst-Case Noise Flooding Countermeasures" (USENIX Security 2024), recover the secret key from OpenFHE with one shared decryption output, and conclude that worst-case noise estimation is necessary "when sharing decryption results".

- **Validity-response leakage:** [Bian et al., ePrint 2026/2490 (15 October 2026)](https://eprint.iacr.org/2026/2490) report key recovery in CKKS deployments combining public coefficient-to-slot (C2S) evaluation keys with an observable client one-bit validity response. Their attack is conditional on this deployment surface and does not break RLWE or CKKS IND-CPA security. Keeping raw decrypted values private alone does not address this separate feedback channel; protocols must assess what client reactions reveal to an untrusted evaluator. This symmetric toy engine has no public encryption key or C2S evaluation layer and does not reproduce the attack. Noise flooding for approximate-decryption leakage is not established here as a remedy for this reaction attack.

  The deployment caveat now includes a **conceptual feedback interaction**: select a hidden ternary coefficient, make the public-key and C2S capabilities available or unavailable, choose whether the client's validity bit is visible, and try abstract support/positive-sign probes. With all preconditions present, each modeled response filters the attacker's candidate set; keeping it private removes that particular observation. The decisions reflect the paper's two-phase support/sign logic, but the panel constructs no CKKS query, proves no noise bound, and makes no key-recovery or security claim about this toy engine. The learner-only audit is separate from the attacker view.

## Real-World Usage

- Privacy-preserving machine-learning inference, where a model runs on encrypted user inputs without the server seeing the plaintext (the canonical CKKS use case).
- Encrypted analytics and statistics on real-valued data (means, variances, dot products) for outsourced or multi-party computation.
- Privacy-preserving genomics and medical computation, where continuous-valued statistical tests run over encrypted records.
- Implemented in major FHE libraries such as Microsoft SEAL, OpenFHE, HEAAN, and Lattigo, which expose CKKS for production research and deployment.

## How to Run Locally

```bash
git clone https://github.com/systemslibrarian/crypto-lab-ckks-lab
cd crypto-lab-ckks-lab
npm install
npm run dev
```

---

*Part of the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Original CKKS construction.** Jung Hee Cheon, Andrey Kim, Miran Kim, Yongsoo Song. Homomorphic Encryption for Arithmetic of Approximate Numbers. Advances in Cryptology – ASIACRYPT 2017, LNCS 10624, Springer, 2017, pp. 409-437. [doi:10.1007/978-3-319-70694-8_15](https://doi.org/10.1007/978-3-319-70694-8_15). This DOI identifies the published 2017 proceedings chapter; the Master Catalog work entry identifies the earlier 2016 preprint.
- **Full RNS variant.** Jung Hee Cheon, Kyoohyung Han, Andrey Kim, Miran Kim, Yongsoo Song. A Full RNS Variant of Approximate Homomorphic Encryption. Selected Areas in Cryptography – SAC 2018, LNCS 11349, Springer, 2019, pp. 347-368. [doi:10.1007/978-3-030-10970-7_16](https://doi.org/10.1007/978-3-030-10970-7_16). The full RNS variant already linked by the lab. SAC 2018 is the conference name; its proceedings chapter was published in 2019.
- **CKKS bootstrapping construction.** Jung Hee Cheon, Kyoohyung Han, Andrey Kim, Miran Kim, Yongsoo Song. Bootstrapping for Approximate Homomorphic Encryption. EUROCRYPT 2018, LNCS 10820, pp. 360–384, 2018. [doi:10.1007/978-3-319-78381-9_14](https://doi.org/10.1007/978-3-319-78381-9_14). Primary construction reading for refreshing approximate-arithmetic ciphertexts. The lab implements a leveled toy CKKS core and has no bootstrapping; this paper explains the additional machinery needed to move beyond its depth-limited modulus chain.
- **Full-RNS bootstrapping implementation.** Kyoohyung Han, Dohyeong Ki. Better Bootstrapping for Approximate Homomorphic Encryption. CT-RSA 2020, LNCS 12006, pp. 364–390, 2020. [doi:10.1007/978-3-030-40186-3_16](https://doi.org/10.1007/978-3-030-40186-3_16). Connects full-RNS key switching with a practical approximate-arithmetic bootstrapping implementation. Read alongside the existing RNS-variant paper as an advanced extension; neither full-RNS arithmetic nor bootstrapping is implemented by the toy core.
- **Key recovery from CKKS decryptions.** Baiyu Li, Daniele Micciancio. On the Security of Homomorphic Encryption on Approximate Numbers. Advances in Cryptology – EUROCRYPT 2021, Springer, 2021, pp. 648–677. [doi:10.1007/978-3-030-77870-5_23](https://doi.org/10.1007/978-3-030-77870-5_23). Passive attacks that recover the CKKS secret key with high probability from decrypted results, run against HEAAN, SEAL, HElib and PALISADE on computations such as means, variances and series approximations. It is where approximate-decryption (IND-CPA^D) leakage begins: the small error this lab shows in every decrypted slot is not safe to hand to an untrusted party.
- **Key recovery despite average-case noise flooding.** Qian Guo, Denis Nabokov, Elias Suvanto, Thomas Johansson. Key Recovery Attacks on Approximate Homomorphic Encryption with Non-Worst-Case Noise Flooding Countermeasures. 33rd USENIX Security Symposium (USENIX Security 2024), USENIX Association, 2024, pp. 7447–7461. [USENIX Security 2024 paper page](https://www.usenix.org/conference/usenixsecurity24/presentation/guo-qian). Extends the attack above: when the noise added to a decryption before it is shared is sized from average-case rather than worst-case estimates, even with the differential-privacy bounds of Li et al. (CRYPTO 2022), the authors recover the secret key from OpenFHE with one shared decryption output. It shows why noise flooding has to be calibrated to a worst-case bound on the decryption error.
- **Reaction attack on CKKS deployments.** Song Bian, Hyeongmin Choe, Jiseung Kim, Changmin Lee. Reaction Attack on CKKS Deployments with Asymptotically Optimal Query Complexity. arXiv:2610.21127, also IACR ePrint 2026/2490, preprint, 2026. [doi:10.48550/arxiv.2610.21127](https://doi.org/10.48550/arxiv.2610.21127). A malicious evaluator that holds the public encryption key and the public coefficient-to-slot (C2S) evaluation keys recovers a ternary secret key from the client's one-bit validity responses, end to end in Lattigo v6.2.0, without breaking RLWE or CKKS IND-CPA security. It is the paper behind the page's deployment caveat; that panel models only the support and sign decisions, not the attack.
- **Parameter security standard.** Martin Albrecht, Melissa Chase, Hao Chen, Jintai Ding, Shafi Goldwasser, Sergey Gorbunov, Shai Halevi, Jeffrey Hoffstein, Kim Laine, Kristin Lauter, Satya Lokam, Daniele Micciancio, Dustin Moody, Travis Morrison, Amit Sahai, Vinod Vaikuntanathan. Homomorphic Encryption Standard. In Protecting Privacy through Homomorphic Encryption, Springer, 2021, pp. 31–62. [doi:10.1007/978-3-030-77287-1_2](https://doi.org/10.1007/978-3-030-77287-1_2). The community standard for RLWE-based homomorphic encryption parameters, with tables of the largest ciphertext modulus each ring degree allows at a given security level. The page's figures (128-bit classical security at n = 4096 only for log q ≤ 109, and log q ≤ 218 at n = 8192) come from those tables, and they are why this lab's n = 8 hides nothing.

<!-- END GENERATED FURTHER READING -->

The page and this list share `src/reading.json`. Run `npm run reading:write` after editing it; the build runs `npm run reading:check`. [The verification record](docs/doi-verification.json) records DOI and edition metadata, including the preprint/proceedings distinction. Existing mathematical explanations, security estimates and dated research notes are unchanged.

## Related demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [FHE Arena](https://systemslibrarian.github.io/crypto-lab-fhe-arena/)
- [Blind Oracle](https://systemslibrarian.github.io/crypto-lab-blind-oracle/)
- [Paillier Gate](https://systemslibrarian.github.io/crypto-lab-paillier-gate/)
- [ElGamal Plain](https://systemslibrarian.github.io/crypto-lab-elgamal-plain/)

<!-- END GENERATED RELATED DEMOS -->
