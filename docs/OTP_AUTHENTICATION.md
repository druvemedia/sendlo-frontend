# Sign-in by SMS code: website

How this website implements Sendlo's sign-in. Only what is specific to the website is here.

**Authoritative document:** backend repository (`druvemedia/sendlo`), `docs/auth/OTP_ONLY_AUTH_MIGRATION.md`: flows, security,
limits, database, rollout. **API contract, copied here:** [Authentication](frontend-integration/01-authentication.md),
[API reference](frontend-integration/02-api-reference.md), [Account deletion](frontend-integration/15-account-deletion.md).

**Migrated:** Sendlo backend, website and mobile application.
**Not migrated and explicitly excluded:** Admin panel frontend and separate PHP landing-page CMS. Both still use a password.

**Status (2026-12-17):** on branch `feature/otp-only-auth`, not committed or released. The matching backend is on its
`origin/main` (`6f152ba`): it has these endpoints and answers the old password endpoints with 410. The website on
`origin/main` (`0d7c336`) still has password sign-in, so release this together with, or after, that backend.

> **2026-12-21, branch `feature/unified-auth` (not released):** one entry for signing in and signing up. Design and
> release order: backend repository, `docs/auth/UNIFIED_AUTH.md`. The website must be released after that backend.

## Flows

| Flow | Route | What happens |
|---|---|---|
| Sign in or sign up | `/login` | Mobile number → SMS code (`/auth/phone/start`, `/auth/phone/verify`). Or Google. The backend creates the account when there is none; the website never asks |
| Finish a new account | `/welcome` | Name and email → email code → dashboard. Every signed-in page redirects here while `onboarding_required`. Email already has an account → `/recover` |
| Recover | `/recover` | Email → email code → new mobile number → SMS code → signed in. Other devices are signed out |
| Change email or phone | Settings › Security | New value → a code to confirm it's you, if the sign-in is older than 10 minutes → code sent to the new value |
| Delete account | Settings | Code to the verified phone, else the email → request created, all sessions end. Hidden while the backend's flag is off |

`/forgot-password` and `/reset-password` redirect to `/recover`; `/register` and everything under it redirects to `/login`.

When the code is right but the account may not sign in (suspended, or a deletion request is open), the backend answers a
bare 401 `UNAUTHORIZED` on purpose. Sign-in says "This number can't sign in right now" rather than calling the code wrong,
and shows the deletion hint when the feature is on.

## Where the code is

| Part | File |
|---|---|
| Entering a code | `src/components/shared/code-step.tsx` |
| Mobile number field and its rules | `src/components/shared/phone-input.tsx`, `src/lib/phone.ts` |
| API calls | `src/api/auth.ts`, `src/types/auth.ts` |
| Finishing a new account | `src/app/(auth)/welcome/page.tsx`, `src/app/(protected)/layout.tsx` |
| Changing email or phone | `src/components/settings/change-identifier-dialog.tsx` |
| Deleting the account | `src/components/settings/settings-delete-account-panel.tsx`, `src/lib/accountDeletion.ts` |
| Messages per error code | `src/services/errorMessages.ts` |
| Token refresh | `src/services/interceptor.ts` |

## Rules

- **Never say whether an account exists.** After a number is entered, every number gets a code and the same text. After an
  email is entered at `/recover`, everyone sees "If this email has an account, we sent a code".
- **Branch on `errors[0].code`**, not on the message.
- **Indian mobile numbers only.** Every form that takes a number (sign-in, recovery, Settings › Security) uses
  `PhoneInput`, which shows a fixed +91, and `checkIndianMobile`: 10 digits starting with 6 to 9, with or without `+91`,
  `0091`, `91` or a leading `0`. Anything else is refused before a request is made. The API always gets `+91XXXXXXXXXX`, and
  screens show `+91 98765 43210` (`formatPhone`).
- **Codes:** 6 digits, sent off on the last digit. After `OTP_EXPIRED` or `OTP_ATTEMPTS_EXCEEDED` the field is locked and
  only a new code helps.
- **Resend:** disabled for 60 seconds. This only mirrors the server, which enforces it.
- **Don't refresh the token and repeat** when a code is rejected with 401. It would use up a second attempt.
- Codes and the recovery token are never stored.

## Limits (enforced by the backend)

| | |
|---|---|
| A code is valid for | 5 minutes, one use |
| Checks per code | 5 |
| Wait between codes | 60 seconds |
| Codes in 24 hours | 10 per number or email and purpose, 20 over all purposes, 100 per IP |

Whether these are the right values: backend repository, `docs/auth/OTP_LIMITS_REVIEW.md`.

## Limitations

- **Accounts with a foreign number can't sign in with it any more.** Both this website and the backend refuse it. They sign
  in with Google, or add an Indian number at `/recover`.
- No Sign in with Apple: it needs an Apple Services ID and return URL. There is no screen for linking or unlinking Apple.
- No Terms or Privacy page is configured, so signing up shows no link to one.
- Someone who knows a number can use up its codes for 24 hours. The ways in are then Google or recovery by email.
- Old login-history entries still show `EMAIL_PASSWORD` or `PHONE_PASSWORD`, and the error code `PASSWORD_NOT_SET` keeps its old
  name. It now means "no way to sign in": ask for a mobile number.

## Tests

Run 2026-12-21: unit tests 2075 passed, 1 failed (`retry-policy.test.ts`, which also fails without this change); type check, lint
and build pass. The sign-in tests are in `src/app/(auth)/__tests__/otp-auth.test.tsx`,
`src/components/settings/__tests__/delete-account.test.tsx` and `src/lib/__tests__/phone.test.ts`. The number field on `/login`
was also checked in headless Chromium with a faked API, at desktop and phone size.

`e2e/auth.spec.ts` drives sign-in, sign-up, recovery, the old password routes and the public deletion page in a real
browser (desktop and phone), against a mocked API.

**Not tested:** the flows against a running backend end to end, or with a real SMS.
