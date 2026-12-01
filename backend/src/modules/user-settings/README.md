# User availability contract

`GET` and `PATCH /api/v1/users/me/availability` use the authenticated JWT subject; callers cannot provide a user ID.

Registration supplies a default of **240** minutes at the application level. Registration and availability updates accept integers from **1 to 1440**. The integration branch's Prisma `User` default remains 480; Baya's database branch specifies 240 and must be integrated separately. The current shared route prefix is `/api/v1`, although the approved contract specifies `/api`; Sara must reconcile the shared routing.
