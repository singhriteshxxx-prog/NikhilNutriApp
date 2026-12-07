# NutriSnap Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict User Isolation (PII & Nutrition Records):** No authenticated user may read, list, create, update, or delete any document under `/users/{otherUserId}` or its subcollections (`user_goals`, `meal_logs`, `daily_summaries`).
2. **Master Gate Relational Integrity:** Documents in `/users/{userId}/user_goals`, `/users/{userId}/meal_logs`, and `/users/{userId}/daily_summaries` may only be created or updated when the parent `/users/{userId}` document exists and `incoming().user_id == request.auth.uid == userId`.
3. **Verified Identity Mandate:** All write operations require `request.auth != null && request.auth.token.email_verified == true`.
4. **Immutable Ownership & Creation Timestamps:** `user_id` and `created_at` are immutable across updates. `created_at` on create and `updated_at` on create/update must strictly equal `request.time`.
5. **Bounded Payloads & Anti-Update-Gap:** Every string field enforces explicit `.size()` bounds; arrays (`meal_items`, `highlights`, `gaps_to_close`, `next_meal_suggestions`) enforce strict upper bounds and element type checks; updates use action-based `affectedKeys().hasOnly(...)` combined with full `isValid[Entity](incoming())` validation.
6. **Path ID Hardening:** Every single-document operation validates path IDs (`userId`, `goalId`, `mealId`, `summaryDate`) against strict regex and length limits (`<= 128`).

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)

1. **Cross-User Profile Read (PII Leak):** User B (`uid: "userB"`) attempts `get /users/userA`.
2. **Unauthenticated Meal List:** Unauthenticated request (`auth: null`) attempts `list /users/userA/meal_logs`.
3. **Identity Spoofing on Meal Create:** User A (`uid: "userA"`) attempts `create /users/userA/meal_logs/m1` with `user_id: "userB"`.
4. **Shadow Field Injection on Goals Create:** User A attempts `create /users/userA/user_goals/active` with an extra ghost key `isAdmin: true`.
5. **Shadow Update on Meal Log:** User A attempts `update /users/userA/meal_logs/m1` adding an unexpected field `bypassed_limit: true`.
6. **Unverified Email Write:** Authenticated user with `email_verified: false` attempts `create /users/userA/meal_logs/m1`.
7. **Orphaned Subcollection Write (Master Gate Bypass):** User A attempts `create /users/userA/meal_logs/m1` when `/users/userA` does not exist.
8. **Client-Forged Timestamp:** User A attempts `create /users/userA/user_goals/active` with client-supplied `created_at` != `request.time`.
9. **Immutable Field Mutation:** User A attempts `update /users/userA/meal_logs/m1` modifying `created_at` or `user_id`.
10. **Path ID Poisoning:** User A attempts `create /users/userA/daily_summaries/not-a-valid-date-or-150-chars` (violates `YYYY-MM-DD`).
11. **Array Exhaustion (Denial of Wallet):** User A attempts `create /users/userA/meal_logs/m1` with 26 items in `meal_items` (exceeds max 25).
12. **Value Poisoning on Whitelisted Update Key:** User A attempts `update /users/userA/user_goals/active` setting `calories: 999999` or `goal_type: "InvalidGoal"` or a 5KB string in `timezone`.
