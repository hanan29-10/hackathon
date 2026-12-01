# User availability contract

`GET` and `PATCH /api/users/me/availability` use the authenticated JWT subject; callers cannot provide a user ID.

Registration supplies a default of **240** minutes at the application level. Registration and availability updates accept integers from **1 to 1440**. The Prisma `User` default is also **240**.
