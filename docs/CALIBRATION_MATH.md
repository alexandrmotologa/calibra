# Calibration math and merit allocation

## 1. Verbatim evidence grounding and specificity density

Every competency claim must include a verbatim quote (`>= 12` characters and `>= 3` words) that matches a normalized substring of the uploaded source text. Normalization applies NFKC decomposition, strips combining diacritics, converts curly quotes to ASCII quotes, and collapses repeated whitespace.

Specificity density measures the share of claims backed by both a verified quote and an explicit date anchor (`YYYY-MM-DD`, `Q1-Q4 YYYY`, or `MMM YYYY`):

```text
SpecificityDensity = (ClaimsWithVerifiedQuoteAndDate / max(1, TotalClaims)) * 100
```

A packet requires `SpecificityDensity >= 70`, zero `UNVERIFIED_CLAIM` entries, and zero unresolved bias flags before a manager can submit it to calibration.

## 2. Manager calibration Z-score

Ratings use a four-point ordinal scale: `1 = Below`, `2 = Meets`, `3 = Exceeds`, `4 = Redefines`.

Given target distribution `[p1, p2, p3, p4]` (default `[0.05, 0.65, 0.22, 0.08]`, summing to `1.0`):

```text
mu_target = 1*p1 + 2*p2 + 3*p3 + 4*p4 = 2.33
sigma_target = sqrt(sum((k - mu_target)^2 * pk)) = 0.69
```

For each manager `m` with `n_m >= 3` direct reports and team mean `r_bar_m`:

```text
z_m = (r_bar_m - mu_org) / (max(sigma_org, sigma_target) / sqrt(n_m))
```

Using `max(sigma_org, sigma_target)` in the denominator prevents division by zero when active ratings have zero variance. Teams with `z_m > +1.25` trigger `LENIENCY_SKEW`, teams with `z_m < -1.25` trigger `SEVERITY_SKEW`, and teams with `n_m < 3` report `INSUFFICIENT_SAMPLE`.

## 3. Budget-capped merit solver and payroll eligibility

Given total payroll base `P`, pool budget percentage `p_pool` (`M = (p_pool / 100) * P`), tier multipliers `[0.0, 1.0, 1.65, 2.4]`, and promotion floor `minPromoRaisePct`:

1. Employees rated `1 (Below)` receive `0%` and are ineligible for promotion raises.
2. Promoted employees receive at least `minPromoRaisePct` of their base salary first.
3. If total promotion floor spend exceeds `M`, the solver marks `budgetStatus = "OVER_BUDGET"`, reports the exact deficit, and sets non-floor merit raises to `0%`.
4. Otherwise, remaining budget `R = M - promoFloorSpend` is distributed proportionally to `base_i * multiplier(rating_i)` and rounded to cents so total allocated spend never exceeds `M`.
5. Every allocation carries `payrollEligibility`: `ELIGIBLE_LOCKED` (`LOCKED`), `HOLD_PENDING_LOCK` (`READY_FOR_CALIBRATION`), or `HOLD_BLOCKED_PACKET` (`NEEDS_EVIDENCE_REWRITE`), exported in the RFC-4180 CSV alongside provisional blocked spend totals.
