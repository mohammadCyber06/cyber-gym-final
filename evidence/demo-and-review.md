# Ten-minute demo and review template

Live site: https://app.cyber-gym-moh.workers.dev · logins: the ignored `credentials.local.md`.
The app uses the real Amman date. Renewing Rana on any day through 15 January 2027 moves their last
valid day from 15 January to 14 February.

## Demo outline

| Minute | Screen | Show |
|---|---|---|
| 0–1 | Reception sign in, dashboard | Expiring members first, KPI cards, outstanding debt, real receipts chart |
| 1–3 | Renewal for Rana | Both new dates live, receive 20 JOD, debt 15, confirm; then settle the debt from the profile |
| 3–4 | Members | Search by name and number, filter, profile history; Add Member form (account plus first payment) |
| 4–6 | Weekly workouts, then member phone | Set Tuesday and Wednesday, save all seven; member sees the same days |
| 6–8 | Equipment and QR | Bilingual search, machine page, scan two printed codes with a phone |
| 8–9 | Privacy and fit | Member cannot open `/admin`; Arabic RTL, light theme, 390px width |
| 9–10 | Evidence | `REPORT.md`, comparison page, pending physical and coach checks |

## Review template

One row per failure found by the trainee or reviewer. Do not fill in a failure that was not observed.

| Check ID | Expected | Observed | Category | Prompt line (if "clear Claude error") | Screenshot | Sentence that would have prevented it |
|---|---|---|---|---|---|---|
|  |  |  |  |  |  |  |

Categories: **not written** (omitted), **written but unclear** (ambiguous), **clear and Claude got it wrong**
(cite the line), **account or network** (attach the error screenshot).

## Physical checks still to do

- Open the live link on a phone using mobile data with Wi-Fi off (A01).
- Scan two printed QR codes with a phone camera (A08).
- Add to Home Screen on Android and iOS (C10).
- Play one machine video on a phone.
- Qualified gym coach review of all six machine texts and videos before real customer use.
